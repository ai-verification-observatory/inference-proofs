"""Inputs the harness must refuse or read right: NaN log-probabilities, a KL base with no scored
token, inverted generation marks, an empty provider, shards that do not tile the prompts, GGUF
headers, Lean's zero-axiom line, `--repetitions` and the release a run's prover CPUs come from."""

import json
import math
import struct
from pathlib import Path

import pytest

from iproofs import cli, derive
from iproofs.board import _baseline_ok
from iproofs.commands.teacher_forced import _pass_of
from iproofs.derive import MARKS_OUT_OF_ORDER, generation_seconds, provider_spread
from iproofs.errors import IProofsError
from iproofs.fidelity import KL_BASE_MAGIC, _log_softmax_f16, read_kl_base
from iproofs.gguf import read_header
from iproofs.proof_build import axioms_of
from iproofs.quantity import Scope
from iproofs.release import RunView
from iproofs.schema import SchemaRegistry
from iproofs.teacher_forced import position_kl

ROOT = Path(__file__).resolve().parents[3]
REGISTRY = SchemaRegistry.from_tree(ROOT / "schema")


# ---------------------------------------------------------------- fidelity and teacher-forced KL


def test_a_nan_after_the_first_value_is_refused() -> None:
    blob = struct.pack("<3e", 0.0, math.nan, -1.0)
    with pytest.raises(ValueError, match="NaN"):
        _log_softmax_f16(blob, 3)


def test_a_kl_base_with_no_scored_token_is_refused(tmp_path: Path) -> None:
    path = tmp_path / "base.kld"
    path.write_bytes(KL_BASE_MAGIC + struct.pack("<Iii", 2, 4, 1) + struct.pack("<2i", 1, 2))
    with pytest.raises(ValueError, match="n_ctx 2"):
        read_kl_base(path)


def test_position_kl_refuses_nan_and_positive_infinity() -> None:
    with pytest.raises(ValueError, match="log-probability"):
        position_kl([1, 2], [math.log(0.5), math.nan], [1, 2], [math.log(0.5), math.log(0.5)])
    with pytest.raises(ValueError, match="log-probability"):
        position_kl([1], [math.log(0.5)], [1], [math.inf])
    kl, rest = position_kl([1], [math.log(0.5)], [1], [math.log(0.5)])
    assert (kl, rest) == (0.0, 0.5)


# ---------------------------------------------------------------- derived figures


def mark(name: str, ns: object) -> dict[str, object]:
    return {"name": name, "mono_ns": ns}


def test_generation_marks_out_of_order_give_no_seconds() -> None:
    marks = [mark("generation.start", 3_000_000_000), mark("generation.end", 1_000_000_000)]
    assert generation_seconds(marks) == (None, MARKS_OUT_OF_ORDER)
    assert generation_seconds([mark("generation.start", True), mark("generation.end", 5)]) == (
        None,
        derive.MISSING_MARK,
    )
    assert generation_seconds([mark("generation.start", 0), mark("generation.end", 2 * 10**9)]) == (
        2.0,
        None,
    )


def rate(value: float) -> tuple[str, dict[str, object]]:
    q = {"value": value, "unit": "req/s", "scope": "prove_steady", "grade": "measured",
         "tier": "reported", "source": {"kind": "harness", "ref": "run.json#/x"},
         "null_reason": None}  # fmt: skip
    return "run.json#/metrics/rate", q


def test_provider_spread_leaves_out_a_provider_with_no_input() -> None:
    out = provider_spread({"a": [rate(2.0)], "b": [rate(1.0), rate(1.0)], "c": []},
                          Scope.PROVE_STEADY, "0")  # fmt: skip
    assert out["value"] == 2.0
    alone = provider_spread({"a": [rate(2.0)], "c": []}, Scope.PROVE_STEADY, "0")
    assert (alone["value"], alone["null_reason"]) == (None, "not_applicable")


# ---------------------------------------------------------------- teacher-forced shards


def test_shards_past_the_last_prompt_are_not_a_pass(tmp_path: Path) -> None:
    def shard(name: str, lo: int, count: int) -> tuple[str, dict[str, object]]:
        return name, {"name": name, "ids": ["q8"], "offset": lo, "prompts": count,
                      "level": {"digest": "L"}, "prompts_digest": "P",
                      "reference": {"digest": "R"}}  # fmt: skip

    (tf := tmp_path / "tf").mkdir()
    (tf / "top").mkdir()
    runs = [shard("run-0", 0, 2), shard("run-2", 2, 2), shard("run-9", 9, 1)]
    found, read = _pass_of("q8", tf, runs, "ref", 4, "L", "P", "R")
    assert (found.tops, read) == (None, ())
    assert "not run on every prompt" in str(found.cause)
    for lo, tops in ((0, [[1], [2]]), (2, [[3], [4]])):
        (tf / "top" / f"q8@{lo}.jsonl").write_text("".join(json.dumps(t) + "\n" for t in tops))
    found, read = _pass_of("q8", tf, runs[:2], "ref", 4, "L", "P", "R")
    assert found.tops == ((1,), (2,), (3,), (4,))


# ---------------------------------------------------------------- GGUF headers


def _s(text: str) -> bytes:
    raw = text.encode()
    return struct.pack("<Q", len(raw)) + raw


def gguf(kvs: list[tuple[str, int]], tensors: list[tuple[str, tuple[int, ...]]],
         pad: bool = True) -> bytes:  # fmt: skip
    """A GGUF v3 file of UINT32 metadata and F32 tensors at offset 0, with no tensor data."""
    head = b"GGUF" + struct.pack("<IQQ", 3, len(tensors), len(kvs))
    head += b"".join(_s(k) + struct.pack("<II", 4, v) for k, v in kvs)
    for name, dims in tensors:
        head += _s(name) + struct.pack("<I", len(dims)) + struct.pack(f"<{len(dims)}Q", *dims)
        head += struct.pack("<IQ", 0, 0)
    return head + b"\0" * (-len(head) % 32 if pad else 0)


def header_of(data: bytes) -> object:
    return read_header(lambda at, n: data[at : at + n], len(data))


def test_gguf_refuses_a_zero_dimension() -> None:
    with pytest.raises(IProofsError, match="dimensions"):
        header_of(gguf([], [("t", (0, 4))]))


def test_gguf_refuses_a_duplicate_metadata_key() -> None:
    header_of(gguf([("a", 1)], []))
    with pytest.raises(IProofsError, match="twice"):
        header_of(gguf([("a", 1), ("a", 2)], []))


def test_gguf_refuses_data_past_the_end_without_tensors() -> None:
    with pytest.raises(IProofsError, match="past"):
        header_of(gguf([("a", 1)], [], pad=False))


# ---------------------------------------------------------------- proof builds and the CLI


def test_lean_zero_axiom_line_is_an_empty_list() -> None:
    log = "info: 'Foo.bar' does not depend on any axioms\n"
    assert axioms_of(log, "Foo.bar") == []
    assert axioms_of(log, "Foo.baz") is None
    assert axioms_of("'Foo.bar' depends on axioms: [propext,\n Quot.sound]", "Foo.bar") == [
        "propext",
        "Quot.sound",
    ]


@pytest.mark.parametrize("n", ["0", "-1"])
def test_run_refuses_repetitions_below_one(n: str, capsys: pytest.CaptureFixture[str]) -> None:
    argv = ["run", "--system", "s", "--workload", "w", "--profile", "p", "--repetitions", n]
    with pytest.raises(SystemExit) as e:
        cli.main(argv)
    assert e.value.code == 2
    assert "at least 1" in capsys.readouterr().err
    assert cli.at_least_one("3") == 3


def test_prover_cpus_come_from_the_runs_release() -> None:
    assert cli._prover_cpus(ROOT, "fidelity-h200x8-hosted", REGISTRY, "v1.0") == 15


# ---------------------------------------------------------------- the rung's baseline run


def test_a_control_or_other_weights_serving_run_is_no_baseline() -> None:
    path = next((ROOT / "results/v1.0/ref-serve").glob("*-l31-8b-*"))
    published = RunView.read(path)
    serving = str(published.get("manifest", "serving_model", "id"))
    assert _baseline_ok(ROOT, published, serving)
    control = RunView(path, {**published.run, "control": True}, published.manifest, None)
    assert not _baseline_ok(ROOT, control, serving)
    model = dict(published.manifest["serving_model"])  # type: ignore[call-overload]
    other = {**published.manifest, "serving_model": {**model, "digest": "sha256:" + "0" * 64}}
    assert not _baseline_ok(ROOT, RunView(path, published.run, other, None), serving)
    dirty = {**published.manifest, "harness": {"git_dirty": True}}
    assert not _baseline_ok(ROOT, RunView(path, published.run, dirty, None), serving)
