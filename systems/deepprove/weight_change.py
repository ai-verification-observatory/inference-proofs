"""The MODEL check's weight change for DeepProve (STANDARD.md §6.2; levels/L1.yaml
systems.deepprove.model_change), on a CPU, standard library only.

DeepProve quantizes GPT-2's FP32 weights when it loads them (U is
https://github.com/Lagrange-Labs/deep-prove/blob/099797630784ee3868d5755de439c2826439f4ff):

- Tensors are read by name with no `transformer.` prefix (U/zkml/src/parser/llm/models/gpt2/
  mod.rs#L230-L236, decoder/attention.rs#L250-L262) as little-endian f32 with no conversion
  (U/zkml/src/parser/safe.rs#L460-L480). `h.0.attn.c_proj.weight` is block 0's attention output
  projection, [n_embd, n_embd], read on every token, one tensor with one scale.
- The scale is one per tensor: a = max |w| over the tensor, s = fl32(2a / 4095) for the default
  12 bits, codes -2048 to 2047, `ZKML_BIT_LEN` unset (U/zkml/src/layers/einsum/quantise.rs#L78-
  L99, U/zkml/src/quantization/mod.rs#L28-L37, #L56-L77). It depends on no calibration or seed.
- A code is clamp(round_half_even(fl32(w / s)), -2048, 2047): `div_scalar(scale).round().int()
  .clamp(min, max)` (U/zkml/src/tensor/burn_wrapper.rs#L2062-L2073); in a CPU build,
  burn-ndarray at the pinned burn revision divides in f32 and rounds the quotient ties to even
  (ops/base.rs L683-L688, ops/tensor.rs L34-L38, L574-L580), as the scalar path does
  (quantization/mod.rs#L143-L152). The image's worker is a `cuda` build: this runs on burn's
  CUDA backend, whose division and rounding were not read. The target below is chosen so that
  the code holds under any round-to-nearest rule and a quotient a few ulps off.

The change: the first element of the tensor in row-major order whose value is not the abs max,
whose code q is at most 2045 in magnitude, and for which w' = fl32((q + d) s), d one step toward
zero (+1 at zero), quantizes to q + d with fl32(w' / s) within 0.25 of it. w' is the dequantized
value of the new code, half a step from any rounding tie. |w'| < a, so a, s and every other code
of the tensor stay as they were. W' is the model directory with those 4 bytes rewritten.

Float32 without numpy: every value read from the file is an f32, held exactly in a Python float
(f64). One f64 operation on two f32 values, rounded once to f32 (`struct` packs to nearest, ties
to even), is the correctly rounded f32 result for +, -, * and / (53 >= 2 * 24 + 2), which is what
IEEE f32 hardware returns. a + a and the product of a code (12 bits) and s (24 bits) are exact in
f64. Python's round() on a float rounds ties to even, exactly as Rust's round_ties_even on the
quotient widened to f64.

The digests are DeepProve's own model digest, the one its SetupId records and C3's refusal
prints: SHA-256 over model.safetensors then config.json (U/deep-prove/src/bin/worker/
immediate.rs#L440-L467), computed here from the files.
"""

import hashlib
import json
import math
import os
import shutil
import struct
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

UPSTREAM = ("https://github.com/Lagrange-Labs/deep-prove/blob/"
            "099797630784ee3868d5755de439c2826439f4ff")  # fmt: skip
TENSOR = "h.0.attn.c_proj.weight"
MODEL, CONFIG = "model.safetensors", "config.json"
# levels/L1.yaml systems.deepprove.model_change, the words that say what changes
CHANGE = ("one quantized weight of a block-0 dense layer changed by one step in DeepProve's own "
          "quantized representation")  # fmt: skip
BIT_LEN = 12  # quantization/mod.rs L28-L33, the default when ZKML_BIT_LEN is unset
MIN, MAX = -(1 << (BIT_LEN - 1)), (1 << (BIT_LEN - 1)) - 1  # -2048, 2047
# codes this close to the clamp are skipped, so w' stays clear of the abs max that sets s
HEADROOM = 2
MARGIN = 0.25  # how far fl32(w' / s) may lie from the new code, in codes
CHUNK = 1 << 24


def f32(x: float) -> float:
    """x rounded to float32, ties to even."""
    return float(struct.unpack("<f", struct.pack("<f", x))[0])


def f32_bits(x: float) -> int:
    return int(struct.unpack("<I", struct.pack("<f", x))[0])


def scale_of(a: float) -> float:
    """ScalingFactor::from_absolute_max(a): (a - (-a)) / (MAX - MIN) in f32."""
    return f32(f32(a + a) / float(MAX - MIN))


def code(w: float, s: float) -> int:
    """clamp(round_half_even(fl32(w / s)), MIN, MAX)."""
    return max(MIN, min(MAX, round(f32(w / s))))


def abs_max(values: Sequence[float]) -> float:
    return max(abs(w) for w in values)


@dataclass(frozen=True)
class Change:
    index: int  # row-major, in the tensor
    old: float
    new: float
    code_old: int
    code_new: int


def choose(values: Sequence[float], codes: Sequence[int], a: float, s: float) -> Change:
    """The first element, row-major, whose one-step change toward zero moves its code alone."""
    for i, (w, q) in enumerate(zip(values, codes, strict=True)):
        if abs(w) == a or abs(q) > MAX - HEADROOM:
            continue
        target = q - 1 if q > 0 else q + 1
        new = f32(target * s)
        if (new != w and abs(new) < a and code(new, s) == target
                and abs(f32(new / s) - target) <= MARGIN):  # fmt: skip
            return Change(i, w, new, q, target)
    raise SystemExit(f"deepprove: no element of {TENSOR} has a one-step change toward zero that "
                     "leaves its tensor's scale as it was")  # fmt: skip


def read_tensor(path: Path, n: int) -> tuple[int, tuple[float, ...]]:
    """(file offset of element 0, the values) of TENSOR, which must be F32 [n, n]: a safetensors
    file is an 8-byte little-endian header length, the JSON header, then the data."""
    with path.open("rb") as f:
        size = int.from_bytes(f.read(8), "little")
        info = json.loads(f.read(size)).get(TENSOR)
        if info is None:
            raise SystemExit(f"deepprove: {path.name} holds no {TENSOR}")
        start, end = info["data_offsets"]
        if info["dtype"] != "F32" or info["shape"] != [n, n] or end - start != 4 * n * n:
            raise SystemExit(f"deepprove: {TENSOR} is {info['dtype']} {info['shape']}, not F32 "
                             f"[{n}, {n}] (n_embd)")  # fmt: skip
        offset = 8 + size + start
        f.seek(offset)
        data = f.read(4 * n * n)
    return offset, struct.unpack(f"<{n * n}f", data)


def model_digest(model_dir: Path) -> str:
    """DeepProve's SetupId model digest: SHA-256 over model.safetensors then config.json."""
    h = hashlib.sha256()
    for name in (MODEL, CONFIG):
        with (model_dir / name).open("rb") as f:
            for block in iter(lambda: f.read(CHUNK), b""):
                h.update(block)
    return "sha256:" + h.hexdigest()


def differs_only_in(a: Path, b: Path, start: int, end: int) -> bool:
    """Whether files a and b have one size and equal bytes outside [start, end)."""
    if a.stat().st_size != b.stat().st_size:
        return False
    with a.open("rb") as f, b.open("rb") as g:
        pos = 0
        while x := f.read(CHUNK):
            y = g.read(CHUNK)
            lo, hi = max(start - pos, 0), max(min(end - pos, len(x)), 0)
            if x[:lo] + x[hi:] != y[:lo] + y[hi:]:
                return False
            pos += len(x)
    return True


def check(src: Path, dst: Path, n: int, a: float, s: float, codes: Sequence[int],
          change: Change) -> None:  # fmt: skip
    """W' read back: the same abs max and scale bit for bit, one code moved by one, and the file
    differs from W's only in the changed element's 4 bytes."""
    offset, values = read_tensor(dst, n)
    a2 = abs_max(values)
    if (f32_bits(a2), f32_bits(scale_of(a2))) != (f32_bits(a), f32_bits(s)):
        raise SystemExit(f"deepprove: W' has abs max {a2!r}, scale {scale_of(a2)!r}; W has "
                         f"{a!r}, {s!r}")  # fmt: skip
    moved = [i for i, (q, w) in enumerate(zip(codes, values, strict=True)) if code(w, s) != q]
    if moved != [change.index] or code(values[change.index], s) != change.code_new:
        raise SystemExit(f"deepprove: W' moves the codes of elements {moved[:8]}, not "
                         f"{change.index} to {change.code_new}")  # fmt: skip
    at = offset + 4 * change.index
    if not differs_only_in(src, dst, at, at + 4) or values[change.index] != change.new:
        raise SystemExit(f"deepprove: W' differs from W outside bytes {at} to {at + 3}")


def perturbation(model_dir: Path, out_dir: Path, change: str) -> dict[str, object]:
    """§6.2: write W' (model_dir with one 12-bit code of TENSOR moved one step toward
    zero) to out_dir, file names kept, and return the change's record. Nothing is written when
    the change is refused."""
    if "ZKML_BIT_LEN" in os.environ:
        raise SystemExit("deepprove: ZKML_BIT_LEN is set; the change is made for the default "
                         f"{BIT_LEN}-bit codes, which every counted run uses")  # fmt: skip
    if CHANGE not in change:
        raise SystemExit(f"deepprove: perturb makes the level's change ({CHANGE}), not "
                         f"{change!r}")  # fmt: skip
    n = json.loads((model_dir / CONFIG).read_text())["n_embd"]
    if not isinstance(n, int) or n <= 0:
        raise SystemExit(f"deepprove: {CONFIG} n_embd is {n!r}, not a positive integer")
    offset, values = read_tensor(model_dir / MODEL, n)
    a = abs_max(values)
    if not (math.isfinite(a) and a > 0):
        raise SystemExit(f"deepprove: {TENSOR} has abs max {a!r}, not a positive finite number")
    s = scale_of(a)
    codes = [code(w, s) for w in values]
    made = choose(values, codes, a, s)
    at = offset + 4 * made.index
    shutil.copytree(model_dir, out_dir, copy_function=shutil.copyfile, dirs_exist_ok=True)
    # copytree copies a directory's mode, and /models is read-only: the harness moves W' out of
    # /io/perturbed afterwards, which needs writable directories (runner.py _perturb)
    for q in [out_dir, *out_dir.rglob("*")]:
        q.chmod(0o755 if q.is_dir() else 0o644)
    with (out_dir / MODEL).open("r+b") as f:
        f.seek(at)
        f.write(struct.pack("<f", made.new))
    check(model_dir / MODEL, out_dir / MODEL, n, a, s, codes, made)
    row, col = divmod(made.index, n)
    tool = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    return {
        "tensor": TENSOR,
        "index": made.index,
        "old": struct.pack("<f", made.old).hex(),
        "new": struct.pack("<f", made.new).hex(),
        "unit": f"one step of DeepProve's {BIT_LEN}-bit weight code toward zero: code "
                f"{made.code_old} to {made.code_new} of {TENSOR} element ({row}, {col}) (input "
                f"row, output column), at the tensor's scale {s!r} (abs max {a!r}), both "
                f"unchanged; the F32 value becomes the new code's dequantized value; bytes {at} "
                f"to {at + 3} of {MODEL}",
        "digest_w": model_digest(model_dir),
        "digest_w_prime": model_digest(out_dir),
        "digest_tool": "DeepProve's SetupId model digest, SHA-256 over model.safetensors then "
                       f"config.json ({UPSTREAM}/deep-prove/src/bin/worker/immediate.rs#L440-"
                       f"L467), computed by systems/deepprove/weight_change.py (sha256:{tool})",
    }  # fmt: skip
