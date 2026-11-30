"""Level 1 (RFC-0018) on CPU: a session of five requests with one proof released per request, the
end token kept in the reply, the commit and verify wiring, the verdict of every captured output of
the real verifier (INV-ADAPTER-9), the controls C1, C2, C3, C5 and C8 and P1's path, and perturb
(AD-5). Every upstream process is zkvm_stub.py; tests/fixtures/verifier holds the real verifier's
own output."""

import json
import shutil
import struct
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
import zkvm_stub as stub
from zkvm_fixtures import (
    COLS,
    ROWS_IN,
    TENSOR,
    captured,
    commands,
    load,
    run_step,
    synthetic_values,
)

from iproofs.adapter import check_requests
from iproofs.errors import IProofsError
from iproofs.model import AdapterOut

PROMPTS = [[(i * 131 + k * 17) % 50257 for k in range(512)] for i in range(5)]
CHANGE = (f"one F32 weight of {TENSOR}, moved by the fewest F32 steps that change its int8 code "
          "by one and not its row's scale")  # fmt: skip


@pytest.fixture
def adapter(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    return load(tmp_path, monkeypatch)


def session(adapter: ModuleType, prompts: list[list[int]] = PROMPTS) -> dict[str, Any]:
    adapter.host("/io/prompts.jsonl").write_text("".join(json.dumps(p) + "\n" for p in prompts))
    s = run_step(adapter, "setup")
    c = run_step(adapter, "commit", model_dir="/models")
    p = run_step(adapter, "prove", commitment_id=c["commitment_id"], model_dir="/models",
                 prover_files=c["prover_files"], prompts_file="/io/prompts.jsonl",
                 batch_size=1, batches=len(prompts))  # fmt: skip
    return {"setup": s, "commit": c, "prove": p}


def verify(adapter: ModuleType, c: dict[str, Any], i: int, reply: list[int],
           **over: Any) -> dict[str, Any]:  # fmt: skip
    fields = {"commitment_id": c["commitment_id"], "verifier_files": c["verifier_files"],
              "request": PROMPTS[i], "claimed_output": reply, "proof_dir": f"/io/proofs/req-{i}",
              **over}  # fmt: skip
    return run_step(adapter, "verify", **fields)


# ------------------------------------------------------------------ session


def test_setup_converts_once_and_records_what_it_read(adapter: ModuleType) -> None:
    out = run_step(adapter, "setup")
    assert out["ready"] is True
    assert out["warnings"] == []
    record = json.loads(adapter.host("/io/state/converted.json").read_text())
    assert sorted(record["model_files"]) == ["config.json", "model.safetensors"]
    assert adapter.host("/io/state/gpt2-int.bin").read_bytes().startswith(b"INTGPT2-STUB")
    (convert,) = commands(adapter)
    assert convert == [
        "/opt/zkvm-inference/python3", "-m", "intgpt2.convert",
        "--model", "/models/model.safetensors", "--config", "/models/config.json",
        "--calibration", "/opt/zkvm-inference/convert/calibration/calibration.tokens.txt",
        "--out", "/io/state/gpt2-int.bin",
        "--report", "/io/state/gpt2-int.bin.report.json"]  # fmt: skip


def test_commit_is_the_weights_files_sha256(adapter: ModuleType) -> None:
    run_step(adapter, "setup")
    c = run_step(adapter, "commit", model_dir="/models")
    assert c["commitment_id"] == stub.sha(str(adapter.host("/io/state/gpt2-int.bin")))
    assert c["verifier_files"] == ["/io/state/commitment.txt"]
    assert c["prover_files"] == ["/io/state/gpt2-int.bin"]
    record = adapter.host("/io/state/commitment.txt").read_text().split()
    assert record == ["commitment", c["commitment_id"], "semantics", "intgpt2-v1"]
    assert commands(adapter)[-1] == ["/usr/local/bin/intgpt2", "commit", "--weights",
                                     "/io/state/gpt2-int.bin"]  # fmt: skip


def test_commit_without_setup_converts_first(adapter: ModuleType) -> None:
    c = run_step(adapter, "commit", model_dir="/models")
    steps = [a[2] if a[1] == "-m" else a[1] for a in commands(adapter)]
    assert steps == ["intgpt2.convert", "commit"]
    assert c["commitment_id"] == stub.sha(str(adapter.host("/io/state/gpt2-int.bin")))


def test_one_commit_five_proofs_each_with_its_reply(adapter: ModuleType) -> None:
    done = session(adapter)
    proofs = done["prove"]["proofs"]
    assert [p["proof_id"] for p in proofs] == [f"req-{i}" for i in range(5)]
    for i, p in enumerate(proofs):
        assert p["request_index"] == i
        assert p["parts"] == ["reply.proof"]
        assert len(p["claimed_output"]) == 512
        assert adapter.host(f"/io/proofs/req-{i}/reply.proof").is_file()
    assert done["prove"]["warnings"] == []
    assert not list(adapter.host("/io/proofs").glob(".tmp-*"))
    assert not adapter.host("/io/work/hints.bin").exists()  # 782,698,496 bytes a request upstream
    check_requests(AdapterOut.from_tree(done["prove"]), 512)  # RFC-0017 INV-REQ-2
    phases = {p["name"] for p in done["prove"]["phases"]}
    assert phases == {"weights", "generation", "witness", "proving"}


def test_the_argv_of_each_request(adapter: ModuleType) -> None:
    """crates/README.md, "Commands" and "The command that proves", at the pin; nothing else."""
    session(adapter, PROMPTS[:1])
    argv = commands(adapter)
    make, witness, prove = argv[-3:]
    assert make == ["/usr/local/bin/intgpt2", "make-request", "--weights", "/io/state/gpt2-int.bin",
                    "--tokens", "/io/work/prompt-0.txt", "--id", "r0", "--prompt", "512",
                    "--new", "512"]  # fmt: skip
    assert witness == ["/usr/local/bin/intgpt2", "witness", "--weights", "/io/state/gpt2-int.bin",
                       "--request", "/io/work/request-0.txt",
                       "--out", "/io/work/hints.bin"]  # fmt: skip
    assert prove == ["/usr/local/bin/intgpt2-sp1", "prove", "--prover", "cuda",
                     "--weights", "/io/state/gpt2-int.bin", "--request", "/io/work/request-0.txt",
                     "--hints", "/io/work/hints.bin",
                     "--proof", "/io/proofs/.tmp-req-0/reply.proof"]  # fmt: skip
    for forbidden in ("--any-program", "--unchecked", "mock"):  # system.yaml forbidden_flags
        assert all(forbidden not in a for a in argv)
    line = adapter.host("/io/work/prompt-0.txt").read_text().splitlines()[1]
    assert line.split()[0] == "r0"
    assert [int(x) for x in line.split()[1:]] == PROMPTS[0]


def test_an_end_token_stays_in_the_reply_and_the_reply_goes_on(adapter: ModuleType) -> None:
    """RFC-0018 §Terms, Request: upstream's make-request does not stop at 50256 (the stub writes it
    at position 100, as a model would choose it)."""
    (proof,) = session(adapter, PROMPTS[:1])["prove"]["proofs"]
    assert proof["claimed_output"][100] == stub.EOS
    assert len(proof["claimed_output"]) == 512


def test_batch_size_above_one_refused_before_any_process(adapter: ModuleType) -> None:
    adapter.host("/io/prompts.jsonl").write_text(json.dumps(PROMPTS[0]) + "\n")
    with pytest.raises(SystemExit, match="batch_size must be 1"):
        run_step(adapter, "prove", commitment_id="x" * 64, model_dir="/models", prover_files=[],
                 prompts_file="/io/prompts.jsonl", batch_size=2, batches=1)  # fmt: skip
    assert commands(adapter) == []


def test_control_flags_refused(adapter: ModuleType) -> None:
    adapter.host("/io/prompts.jsonl").write_text(json.dumps(PROMPTS[0]) + "\n")
    with pytest.raises(SystemExit, match="no control flag is used"):
        run_step(adapter, "prove", commitment_id="x" * 64, model_dir="/models", prover_files=[],
                 prompts_file="/io/prompts.jsonl", batch_size=1, batches=1, control=True,
                 control_flags=["--unchecked"])  # fmt: skip
    assert commands(adapter) == []


def test_a_failed_prove_stops_with_its_lines_and_releases_nothing(
    adapter: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("IPROOFS_ZKVM_STUB_FAIL", "prove")
    with pytest.raises(SystemExit, match="intgpt2-sp1 prove exited 1") as e:
        session(adapter, PROMPTS[:1])
    assert "the check of the hints failed" in str(e.value)
    assert not adapter.host("/io/proofs/req-0").exists()


# ------------------------------------------------------------------ verify and the controls


def test_verify_accepts_the_honest_proof(adapter: ModuleType) -> None:
    done = session(adapter, PROMPTS[:1])
    reply = done["prove"]["proofs"][0]["claimed_output"]
    out = verify(adapter, done["commit"], 0, reply)
    assert (out["verdict"], out["raw_exit_code"], out["raw_last_line"]) == ("accept", 0, "VERIFIED")
    request = adapter.host("/io/verify/request.txt").read_text().splitlines()
    assert request[0] == f"commitment {done['commit']['commitment_id']}"
    assert commands(adapter)[-1] == [
        "/usr/local/bin/intgpt2-verify", "--proof", "/io/proofs/req-0/reply.proof",
        "--request", "/io/verify/request.txt",
        "--commitment", done["commit"]["commitment_id"]]  # fmt: skip


@pytest.mark.parametrize("position", [0, 511, 200])  # C1: first, last, interior
def test_c1_a_changed_reply_token_is_refused(adapter: ModuleType, position: int) -> None:
    done = session(adapter, PROMPTS[:1])
    reply = list(done["prove"]["proofs"][0]["claimed_output"])
    reply[position] = (reply[position] + 1) % 50257
    out = verify(adapter, done["commit"], 0, reply)
    assert out["verdict"] == "reject"
    assert out["raw_last_line"].startswith("REFUSED claim-reply")


def test_c2_a_changed_prompt_token_is_refused(adapter: ModuleType) -> None:
    done = session(adapter, PROMPTS[:1])
    reply = done["prove"]["proofs"][0]["claimed_output"]
    prompt = list(PROMPTS[0])
    prompt[300] = (prompt[300] + 1) % 50257
    out = verify(adapter, done["commit"], 0, reply, request=prompt)
    assert out["verdict"] == "reject"
    assert out["raw_last_line"].startswith("REFUSED claim-prompt")


def test_c4_a_proof_replayed_for_another_request_is_refused(adapter: ModuleType) -> None:
    done = session(adapter, PROMPTS[:2])
    reply = done["prove"]["proofs"][1]["claimed_output"]
    out = verify(adapter, done["commit"], 0, reply, proof_dir="/io/proofs/req-1")
    assert out["verdict"] == "reject"


def test_c5_and_c8_a_cut_or_missing_proof(adapter: ModuleType) -> None:
    done = session(adapter, PROMPTS[:1])
    reply = done["prove"]["proofs"][0]["claimed_output"]
    part = adapter.host("/io/proofs/req-0/reply.proof")
    part.write_bytes(part.read_bytes()[:20])
    assert verify(adapter, done["commit"], 0, reply)["verdict"] == "reject"  # C5
    part.unlink()
    out = verify(adapter, done["commit"], 0, reply)  # C8: the verifier cannot start
    assert (out["verdict"], out["raw_exit_code"]) == ("invalid_call", 2)


def test_verify_checks_the_record_first(adapter: ModuleType) -> None:
    done = session(adapter, PROMPTS[:1])
    reply = done["prove"]["proofs"][0]["claimed_output"]
    with pytest.raises(SystemExit, match="do not match commitment_id"):
        verify(adapter, done["commit"], 0, reply, commitment_id="0" * 64)
    with pytest.raises(SystemExit, match="are not commit's"):
        verify(adapter, done["commit"], 0, reply, verifier_files=["/io/state/other.txt"])


def perturbed(adapter: ModuleType) -> dict[str, Any]:
    out = run_step(adapter, "perturb", change=CHANGE, model_dir="/models", out_dir="/io/perturbed")
    return dict(out["perturbation"])


def test_p1_proving_with_other_weights_gives_no_accepted_proof(
    adapter: ModuleType, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """RFC-0008 P1: commit W, prove with W' (the harness hands /models = W' with the honest state).
    prove converts W' again, its proof claims W''s commitment, and verify against W's refuses it
    (claim-commitment): no accepted proof."""
    done = session(adapter, PROMPTS[:1])
    perturbed(adapter)
    w_prime = tmp_path / "w-prime"
    shutil.move(adapter.host("/io/perturbed"), w_prime)
    for d in ("/io/proofs", "/io/work"):
        shutil.rmtree(adapter.host(d))
    monkeypatch.setenv("IPROOFS_MODELS", str(w_prime))
    p1 = run_step(adapter, "prove", commitment_id=done["commit"]["commitment_id"],
                  model_dir="/models", prover_files=done["commit"]["prover_files"],
                  prompts_file="/io/prompts.jsonl", batch_size=1, batches=1,
                  control=True)  # fmt: skip
    assert "converted again" in p1["warnings"][0]
    assert "not to commitment_id" in p1["warnings"][1]
    out = verify(adapter, done["commit"], 0, p1["proofs"][0]["claimed_output"])
    assert out["verdict"] == "reject"
    assert out["raw_last_line"].startswith("REFUSED claim-commitment")


def test_c3_the_honest_proof_against_the_commitment_of_other_weights(adapter: ModuleType) -> None:
    """RFC-0008 C3: the harness's commit record of W' names W''s commitment (perturb's digest, which
    is what `intgpt2 commit` prints for W''s integer file); the honest proof is refused."""
    done = session(adapter, PROMPTS[:1])
    other = perturbed(adapter)["digest_w_prime"].removeprefix("sha256:")
    assert other != done["commit"]["commitment_id"]
    adapter.host("/io/state/w-prime.txt").write_text(f"commitment {other}\nsemantics intgpt2-v1\n")
    record = "/io/state/w-prime/commitment.txt"
    adapter.host(record).parent.mkdir()
    adapter.host("/io/state/w-prime.txt").rename(adapter.host(record))
    out = verify(adapter, done["commit"], 0, done["prove"]["proofs"][0]["claimed_output"],
                 commitment_id=other, verifier_files=[record])  # fmt: skip
    assert out["verdict"] == "reject"
    assert out["raw_last_line"].startswith("REFUSED claim-commitment")


# ------------------------------------------------------------------ the real verifier's output


@pytest.mark.parametrize(("case", "verdict"), [
    ("accept", "accept"), ("reply-changed", "reject"), ("prompt-changed", "reject"),
    ("other-commitment", "reject"), ("truncated", "reject"), ("bitflip", "reject"),
    ("request-mismatch", "invalid_call"), ("missing", "invalid_call")])  # fmt: skip
def test_verdicts_of_the_real_verifier(adapter: ModuleType, case: str, verdict: str) -> None:
    """INV-ADAPTER-9: every documented exit code (0, 1, 2) of upstream's verifier, from its own
    output (tests/fixtures/verifier/README.md)."""
    code, stdout, stderr = captured(case)
    assert adapter.verdict_of(code, adapter.last_line(stdout, stderr)) == verdict


def test_an_undocumented_signal_stops_the_adapter(adapter: ModuleType) -> None:
    with pytest.raises(SystemExit, match="no documented signal"):
        adapter.verdict_of(1, "REFUSED something-new: a word upstream does not document")
    with pytest.raises(SystemExit, match="no documented signal"):
        adapter.verdict_of(0, "accepted: request 0 of 1")
    with pytest.raises(SystemExit, match="no documented signal"):
        adapter.verdict_of(101, "thread 'main' panicked")


# ------------------------------------------------------------------ perturb (AD-5)


def test_perturb_moves_one_int8_code_by_one(adapter: ModuleType) -> None:
    p = perturbed(adapter)
    assert p["tensor"] == TENSOR
    assert p["digest_w"] != p["digest_w_prime"]
    assert p["digest_w"].startswith("sha256:")
    assert p["digest_w_prime"].startswith("sha256:")
    before = adapter.host("/models/model.safetensors").read_bytes()
    after = adapter.host("/io/perturbed/model.safetensors").read_bytes()
    assert len(before) == len(after)
    changed = [k for k in range(len(before)) if before[k] != after[k]]
    assert 1 <= len(changed) <= 4
    assert changed[-1] - changed[0] < 4  # one F32 value
    values = synthetic_values()
    old = struct.unpack("<f", bytes.fromhex(p["old"]))[0]
    new = struct.unpack("<f", bytes.fromhex(p["new"]))[0]
    assert old == pytest.approx(values[p["index"]])
    assert abs(new) < abs(old)
    assert p["index"] % COLS == 0  # row 0 of the integer matrix
    assert p["index"] // COLS < ROWS_IN
    assert adapter.host("/io/perturbed/config.json").is_file()


def test_cheapest_change_hand_case(adapter: ModuleType) -> None:
    """Row [1.27, 0.5, -0.1, 0.0]: scale 1.27 / 127 = 0.01. 0.5 is code 50 and becomes 49 below
    0.495, 0.005 away, where a float32 step is 2^-25: about 167,772 steps. -0.1 is code -10 and
    becomes -9 above -0.095, also 0.005 away, but there a step is 2^-27: about 671,089 steps. 1.27
    is the largest (never moved) and 0.0 has code 0 (nothing toward zero). So entry 1 moves."""
    entry, steps, bits, before, after, scale = adapter.cheapest_change([1.27, 0.5, -0.1, 0.0])
    assert scale == pytest.approx(0.01)
    assert (entry, before, after) == (1, 50, 49)
    assert steps == pytest.approx(0.005 * 2**25, rel=0.01)
    assert adapter.code_of(adapter.f32(bits), scale) == after
    assert adapter.code_of(adapter.f32(bits + 1), scale) == before  # one step fewer is still 50


def test_perturb_refuses_another_change(adapter: ModuleType) -> None:
    with pytest.raises(SystemExit, match="perturb changes"):
        run_step(adapter, "perturb", change="one BF16 weight of o_proj", model_dir="/models",
                 out_dir="/io/perturbed")  # fmt: skip


def test_a_change_that_moves_more_than_one_code_is_refused(
    adapter: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    """If the converter's integer files of W and W' differ in more than the one int8 (here: a
    stand-in for a calibration that moved), perturb stops rather than report a wrong change."""
    real = adapter.convert

    def convert_and_spoil(model_dir: str, out: str) -> None:
        real(model_dir, out)
        if "prime" in out:
            data = bytearray(adapter.host(out).read_bytes())
            data[-1] ^= 1
            adapter.host(out).write_bytes(bytes(data))

    monkeypatch.setattr(adapter, "convert", convert_and_spoil)
    with pytest.raises(SystemExit, match="differ in 2 bytes, not one int8"):
        perturbed(adapter)


def test_a_short_reply_fails_the_harness_coverage_check(adapter: ModuleType) -> None:
    """RFC-0017 INV-REQ-2 as the harness checks it: a proof that claimed fewer than 512 tokens."""
    done = session(adapter, PROMPTS[:2])
    first = done["prove"]["proofs"][0]
    short = {
        **done["prove"],
        "proofs": [{**first, "claimed_output": first["claimed_output"][:100]}],
    }
    out = AdapterOut.from_tree(short)
    with pytest.raises(IProofsError, match="INV-REQ-2"):
        check_requests(out, 512)
