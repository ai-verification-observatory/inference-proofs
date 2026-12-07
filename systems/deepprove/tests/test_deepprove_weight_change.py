"""weight_change.py against a hand-computed case (STANDARD.md §6.2): a 4 x 4 F32
`h.0.attn.c_proj.weight` with n_embd 4, abs max a = 1.0.

By hand: s = fl32(2 / 4095) = 2^-11 (1 + 1/4095), and 1/4095 = 2^-12 + 2^-24 + 2^-36 + ...; the
23-bit mantissa keeps 2^-12 (0x800) and the rest, 2^-24 + 2^-36 + ..., is above half a unit, so
it rounds up to 0x801: s = 0x3A000801. A weight w has fl32(w / s) = 2048 w (1 - 2.44e-4) near:
- -1.0: -2047.4999 -> -2047, and 1.0 -> 2047. -1.0 comes first, is the abs max: skipped.
- fl32(2046 s) (0x3F7FCFFE): 2046.0 -> 2046, within two codes of the clamp: skipped.
- 0x3B500D02: w / s is 6.50000018 in f64, which rounds to 7, but fl32 of it is 6.5, a tie that
  rounds to even: 6. It is chosen: code 6 to 5, w' = fl32(5 s) = 0x3B200A01 (5 x 0x800801 =
  0x2802805, shifted right 2 drops 01, below half). Bytes 02 0d 50 3b become 01 0a 20 3b: the
  top byte is the same, so 3 bytes of the file differ, all inside the element.
- 0.5 -> 1023.75 -> 1024, 0.25 -> 511.87 -> 512, 0.125 -> 255.94 -> 256, 0.75 -> 1536,
  2^-12 -> 0.4999 -> 0, 0.0625 -> 128, 0.375 -> 768, and their negatives."""

import hashlib
import importlib.machinery
import importlib.util
import json
import shutil
import struct
from pathlib import Path
from types import ModuleType

import pytest

from iproofs.level import load_level
from iproofs.schema import SchemaRegistry

SYSTEM = Path(__file__).resolve().parents[1]
ROOT = SYSTEM.parents[1]
TENSOR = "h.0.attn.c_proj.weight"


def bits(b: int) -> float:
    return float(struct.unpack("<f", struct.pack("<I", b))[0])


W6, NEAR_CLAMP = bits(0x3B500D02), bits(0x3F7FCFFE)
VALUES = [-1.0, NEAR_CLAMP, W6, 0.5,
          0.0, -0.25, 1.0, 0.125,
          -W6, 2.0**-12, -0.5, 0.75,
          0.0625, -0.0625, 0.375, -0.375]  # fmt: skip
CODES = [-2047, 2046, 6, 1024, 0, -512, 2047, 256, -6, 0, -1024, 1536, 128, -128, 768, -768]
BIAS = 16  # the bias tensor's 16 bytes come first in the data


@pytest.fixture
def tool(monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    monkeypatch.delenv("ZKML_BIT_LEN", raising=False)
    path = SYSTEM / "weight_change.py"
    loader = importlib.machinery.SourceFileLoader("deepprove_weight_change", str(path))
    spec = importlib.util.spec_from_loader("deepprove_weight_change", loader)
    assert spec is not None
    module = importlib.util.module_from_spec(spec)
    loader.exec_module(module)
    return module


@pytest.fixture
def change() -> str:
    """The level's own words, read as `iproofs controls --prepare-perturbed --level` reads them."""
    return load_level(ROOT, "L1").systems["deepprove"].model_change


def write_model(
    d: Path, values: list[float], dtype: str = "F32", shape: tuple[int, int] = (4, 4)
) -> int:
    """A model directory as /models holds it; returns the file offset of the weight's data."""
    d.mkdir()
    header = json.dumps({
        "h.0.attn.c_proj.bias": {"dtype": "F32", "shape": [4], "data_offsets": [0, BIAS]},
        TENSOR: {"dtype": dtype, "shape": list(shape),
                 "data_offsets": [BIAS, BIAS + 4 * len(values)]},
    }).encode()  # fmt: skip
    data = struct.pack("<4f", 0.1, 0.2, 0.3, 0.4) + struct.pack(f"<{len(values)}f", *values)
    (d / "model.safetensors").write_bytes(len(header).to_bytes(8, "little") + header + data)
    (d / "config.json").write_text(json.dumps({"n_embd": 4, "n_head": 2, "n_layer": 1}))
    (d / "tokenizer.json").write_text("{}")
    return 8 + len(header) + BIAS


def test_scale_and_codes(tool: ModuleType) -> None:
    s = tool.scale_of(1.0)
    assert tool.f32_bits(s) == 0x3A000801
    assert [tool.code(w, s) for w in VALUES] == CODES


def test_ties_to_even_and_clamp(tool: ModuleType) -> None:
    assert [tool.code(w, 1.0) for w in (2.5, 3.5, -2.5, 0.5)] == [2, 4, -2, 0]
    assert [tool.code(w, 1.0) for w in (2047.5, -2047.5, -2048.5)] == [2047, -2048, -2048]


def test_perturbation(tool: ModuleType, change: str, tmp_path: Path) -> None:
    src, out = tmp_path / "models", tmp_path / "perturbed"
    data = write_model(src, VALUES)
    record = tool.perturbation(src, out, change)

    assert (record["tensor"], record["index"]) == (TENSOR, 2)
    assert (record["old"], record["new"]) == ("020d503b", "010a203b")
    w, w_prime = (src / "model.safetensors").read_bytes(), (out / "model.safetensors").read_bytes()
    at = data + 4 * 2
    assert [k for k in range(len(w)) if w[k] != w_prime[k]] == [at, at + 1, at + 2]
    assert len(w_prime) == len(w)
    assert w_prime[at : at + 4] == struct.pack("<I", 0x3B200A01)

    offset, changed = tool.read_tensor(out / "model.safetensors", 4)
    assert offset == data
    s = tool.scale_of(1.0)
    assert [tool.code(v, s) for v in changed] == [*CODES[:2], 5, *CODES[3:]]

    assert sorted(p.name for p in out.iterdir()) == sorted(p.name for p in src.iterdir())
    for name in ("config.json", "tokenizer.json"):
        assert (out / name).read_bytes() == (src / name).read_bytes()
    config = (src / "config.json").read_bytes()
    assert record["digest_w"] == "sha256:" + hashlib.sha256(w + config).hexdigest()
    assert record["digest_w_prime"] == "sha256:" + hashlib.sha256(w_prime + config).hexdigest()

    doc = {"schema": "adapter-out/1", "contract": "adapter/1", "subcommand": "perturb",
           "phases": [], "warnings": [], "perturbation": record}  # fmt: skip
    assert SchemaRegistry.from_tree(ROOT / "schema").errors("adapter-out/1", doc) == []


def test_perturbation_from_read_only_models(tool: ModuleType, change: str, tmp_path: Path) -> None:
    """/models is read-only on the host: W' must still move out of /io/perturbed, as the
    harness moves it (runner.py _perturb), across file systems (copy then delete)."""
    src, out = tmp_path / "models", tmp_path / "perturbed"
    write_model(src, VALUES)
    for q in [*src.iterdir(), src]:
        q.chmod(0o555 if q.is_dir() else 0o444)
    try:
        tool.perturbation(src, out, change)
        moved = tmp_path / "cache" / "w-prime"
        shutil.copytree(out, moved)
        shutil.rmtree(out)  # what shutil.move does across file systems
    finally:
        for q in [src, *src.iterdir()]:
            q.chmod(0o755 if q.is_dir() else 0o644)
    assert not out.exists()
    assert sorted(p.name for p in moved.iterdir()) == sorted(p.name for p in src.iterdir())


@pytest.mark.parametrize(
    ("at", "value"),
    [
        (2, bits(0x3B200A01) * 2),  # the chosen code moves by more than one
        (0, -1.5),  # a new abs max, so a new scale
        (BIAS // -4, 0.9),  # a byte outside the tensor
    ],
)
def test_check_refuses_another_change(
    tool: ModuleType, tmp_path: Path, at: int, value: float
) -> None:
    """The self-check after writing W', given a W' that is not the chosen change alone."""
    data = write_model(tmp_path / "models", VALUES)
    src = tmp_path / "models" / "model.safetensors"
    dst = tmp_path / "w-prime.safetensors"
    good = bytearray(src.read_bytes())
    good[data + 8 : data + 12] = struct.pack("<I", 0x3B200A01)
    s, made = tool.scale_of(1.0), tool.Change(2, W6, bits(0x3B200A01), 6, 5)
    dst.write_bytes(good)
    tool.check(src, dst, 4, 1.0, s, CODES, made)  # the chosen change alone passes
    bad = bytearray(good)
    bad[data + 4 * at : data + 4 * at + 4] = struct.pack("<f", value)
    dst.write_bytes(bad)
    with pytest.raises(SystemExit):
        tool.check(src, dst, 4, 1.0, s, CODES, made)


@pytest.mark.parametrize(
    ("values", "dtype", "shape"),
    [
        (VALUES, "F16", (4, 4)),  # not F32
        (VALUES, "F32", (2, 8)),  # not [n_embd, n_embd]
        ([1.0, -1.0] * 8, "F32", (4, 4)),  # every element is at the abs max
        ([0.0] * 16, "F32", (4, 4)),  # no scale
    ],
)
def test_refused_tensor(
    tool: ModuleType,
    change: str,
    tmp_path: Path,
    values: list[float],
    dtype: str,
    shape: tuple[int, int],
) -> None:
    write_model(tmp_path / "models", values, dtype, shape)
    with pytest.raises(SystemExit):
        tool.perturbation(tmp_path / "models", tmp_path / "perturbed", change)
    assert not (tmp_path / "perturbed").exists()


def test_refused_bit_len(
    tool: ModuleType, change: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    write_model(tmp_path / "models", VALUES)
    monkeypatch.setenv("ZKML_BIT_LEN", "12")
    with pytest.raises(SystemExit):
        tool.perturbation(tmp_path / "models", tmp_path / "perturbed", change)
    assert not (tmp_path / "perturbed").exists()


def test_refused_other_change(tool: ModuleType, tmp_path: Path) -> None:
    write_model(tmp_path / "models", VALUES)
    other = load_level(ROOT, "L1").systems["sash"].model_change
    with pytest.raises(SystemExit):
        tool.perturbation(tmp_path / "models", tmp_path / "perturbed", other)
    assert not (tmp_path / "perturbed").exists()
