#!/usr/bin/env python3
"""A stand-in for zkvm-inference's programs, for CPU tests only.

The adapter runs `zkvm_stub.py <argv...>` when IPROOFS_ZKVM_EXEC names this file. It answers the
argv the adapter builds, as upstream would in shape, not in substance:

- `python3 -m intgpt2.convert ...` writes an "integer file": a header and, for the tensor
  h.0.attn.c_attn.weight of the model, the int8 codes of upstream's quantise_rows over its
  transpose (one scale per row, the largest magnitude over 127, rint with ties to even);
- `intgpt2 commit` prints the SHA-256 of the file; `intgpt2 make-request` writes a request file
  whose reply is a function of the prompt and the weights (token 50256 at reply position 100, and
  the reply goes on); `intgpt2 witness` writes a small hints file; `intgpt2 greedy` prints, for
  each sequence of the token file, `greedy <name>` and `--new` tokens, each a function of the
  sequence so far and the weights (`greedy_token`), and exits 1 on a sequence that would pass
  1,024 tokens;
- `intgpt2-sp1 prove` writes a "proof": JSON of the claim it was asked to prove, the commitment
  being the weights file's own SHA-256; like SP1, it first writes its executor into TMPDIR;
- `intgpt2-verify` answers with the words of upstream's verifier (crates/README.md, "The verifier")
  on those files: VERIFIED, or REFUSED request, file, claim-commitment, claim-prompt, claim-reply;
  exit 2 when the proof file is not there.

Nothing here is a captured upstream output: tests/fixtures/verifier holds the real verifier's.
IPROOFS_ZKVM_STUB_FAIL=prove makes prove exit 1. Any other program exits 99.
"""

import hashlib
import json
import os
import struct
import sys
from pathlib import Path

EOS = 50256
TENSOR = "h.0.attn.c_attn.weight"


def arg(argv: list[str], name: str) -> str:
    return argv[argv.index(name) + 1]


def convert(argv: list[str]) -> int:
    model = Path(arg(argv, "--model"))
    with model.open("rb") as f:
        size = int.from_bytes(f.read(8), "little")
        header = json.loads(f.read(size))
        info = header[TENSOR]
        f.seek(8 + size + info["data_offsets"][0])
        rows_in, cols = info["shape"]
        values = struct.unpack(f"<{rows_in * cols}f", f.read(4 * rows_in * cols))
    codes = bytearray()
    for j in range(cols):  # the converter quantises the transpose: row j is column j
        row = [values[i * cols + j] for i in range(rows_in)]
        largest = max(abs(v) for v in row)
        scale = largest / 127.0 if largest > 0 else 1.0
        codes += bytes(max(-127, min(127, round(v / scale))) & 0xFF for v in row)
    out = Path(arg(argv, "--out"))
    out.write_bytes(b"INTGPT2-STUB\n" + bytes(codes))
    Path(arg(argv, "--report")).write_text(json.dumps({"bytes": out.stat().st_size}))
    return 0


def sha(path: str) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def make_request(argv: list[str]) -> int:
    weights, ident = arg(argv, "--weights"), arg(argv, "--id")
    p, n = int(arg(argv, "--prompt")), int(arg(argv, "--new"))
    line = next(x for x in Path(arg(argv, "--tokens")).read_text().splitlines()
                if x.split()[:1] == [ident])  # fmt: skip
    prompt = [int(t) for t in line.split()[1 : 1 + p]]
    salt = int(sha(weights)[:6], 16)
    reply = [EOS if k == 100 else (sum(prompt) * 31 + k * 7 + salt) % 50000 for k in range(n)]
    print("# A request: made by the stub of make-request")
    print(f"commitment {sha(weights)}\nsemantics intgpt2-v1")
    print("prompt " + " ".join(map(str, prompt)))
    print("reply " + " ".join(map(str, reply)))
    return 0


def greedy_token(ids: list[int], salt: int) -> int:
    return (sum(ids) * 31 + len(ids) * 7 + salt) % 50000


def greedy(argv: list[str]) -> int:
    salt, n = int(sha(arg(argv, "--weights"))[:6], 16), int(arg(argv, "--new"))
    print(f"commitment {sha(arg(argv, '--weights'))}\nsemantics intgpt2-v1")
    for line in Path(arg(argv, "--tokens")).read_text().splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        name, *words = line.split(" ")
        ids = [int(w) for w in words]
        if len(ids) + n > 1024:
            print(f"{name}: TooLong", file=sys.stderr)
            return 1
        reply = []
        for _ in range(n):
            reply.append(greedy_token(ids + reply, salt))
        print(f"greedy {name} " + " ".join(map(str, reply)))
    return 0


def read_request(path: str) -> dict[str, list[str]]:
    fields = {}
    for line in Path(path).read_text().splitlines():
        if line and not line.startswith("#"):
            word, *values = line.split()
            fields[word] = values
    return fields


def prove(argv: list[str]) -> int:
    if os.environ.get("IPROOFS_ZKVM_STUB_FAIL") == "prove":
        print("refused: the check of the hints failed", file=sys.stderr)
        return 1
    for var in ("SP1_WORKER_VERIFY_INTERMEDIATES", "SP1_WORKER_USE_FIXED_PK",
                "SP1_WORKER_NUM_CORE_WORKERS"):  # fmt: skip
        if var not in os.environ:
            print(f"stub: {var} is not set", file=sys.stderr)
            return 98
    tmp = Path(os.environ.get("TMPDIR", "/nonexistent"))
    if not tmp.is_dir():  # SP1 writes its native executor here, then runs it
        print(f"stub: TMPDIR {tmp} is not a folder", file=sys.stderr)
        return 96
    (tmp / "sp1-native-runner-bin-stub").write_bytes(b"")
    if not Path(arg(argv, "--hints")).is_file():
        print("stub: no hints file", file=sys.stderr)
        return 97
    request = read_request(arg(argv, "--request"))
    claim = {"commitment": sha(arg(argv, "--weights")), "prompt": request["prompt"],
             "reply": request["reply"]}  # fmt: skip
    Path(arg(argv, "--proof")).write_text(json.dumps({"stub-proof": claim}))
    print("RESULT prove prover=cuda kind=compressed mode=checked (stub)")
    return 0


def verify(argv: list[str]) -> int:  # noqa: PLR0911 (one return a word, as upstream prints)
    proof, commitment = Path(arg(argv, "--proof")), arg(argv, "--commitment")
    if not proof.is_file():
        print(f"{proof.name}: No such file or directory (os error 2)", file=sys.stderr)
        return 2
    request = read_request(arg(argv, "--request"))
    if request["commitment"] != [commitment]:
        print("REFUSED request: the request file names another model commitment than --commitment")
        return 1
    try:
        claim = json.loads(proof.read_text())["stub-proof"]
    except (ValueError, KeyError):
        print("REFUSED file: not a proof file: (stub)")
        return 1
    if claim["commitment"] != commitment:
        print("REFUSED claim-commitment: the proof is about another claim: another commitment")
        return 1
    for word in ("prompt", "reply"):
        for k, (a, b) in enumerate(zip(claim[word], request[word], strict=False)):
            if a != b:
                print(f"REFUSED claim-{word}: the proof is about another claim: {word} token {k} "
                      f"is {a}, expected {b}")  # fmt: skip
                return 1
        if len(claim[word]) != len(request[word]):
            print(f"REFUSED claim-{word}: the proof is about another claim: another length")
            return 1
    print("check: (stub)")
    print("VERIFIED")
    return 0


def main(argv: list[str]) -> int:  # noqa: PLR0911 (one return a program)
    if len(argv) >= 3 and argv[1:3] == ["-m", "intgpt2.convert"]:
        return convert(argv)
    name = Path(argv[0]).name
    if name == "intgpt2" and argv[1] == "commit":
        print(sha(arg(argv, "--weights")))
        return 0
    if name == "intgpt2" and argv[1] == "make-request":
        return make_request(argv)
    if name == "intgpt2" and argv[1] == "witness":
        Path(arg(argv, "--out")).write_bytes(b"hints " + sha(arg(argv, "--request")).encode())
        print("reply is the greedy reply: yes")
        return 0
    if name == "intgpt2" and argv[1] == "greedy":
        return greedy(argv)
    if name == "intgpt2-sp1" and argv[1] == "prove":
        return prove(argv)
    if name == "intgpt2-verify":
        return verify(argv)
    print(f"stub: no stand-in for {argv}", file=sys.stderr)
    return 99


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
