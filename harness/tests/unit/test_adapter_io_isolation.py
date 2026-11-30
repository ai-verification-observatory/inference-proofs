"""Adapter-written paths the harness reads, moves or mounts: a link, fifo or oversized file in
/io is refused, never followed (audit C-1, C-2, C-3, H-14, M-16)."""

import dataclasses
import errno
import io as stdio
import json
import os
import threading
from pathlib import Path
from typing import Any

import pytest

from iproofs import adapter
from iproofs.adapter import (
    HostedRunner,
    InProcessRunner,
    IoDirs,
    StepResult,
    check_proofs,
    check_requests,
    check_tree,
    read_out,
    read_untrusted,
)
from iproofs.errors import ErrorKind, IProofsError
from iproofs.log import JsonlLogger
from iproofs.measure import reduce_strace
from iproofs.model import AdapterOut, ProofEntry, System, load
from iproofs.provenance import model_digest
from iproofs.runner import (
    Job,
    JobSpec,
    ModelPaths,
    Runner,
    controls_for_run,
    copy_state_after_commit,
    engine_interface,
)
from iproofs.schema import SchemaRegistry

ROOT = Path(__file__).resolve().parents[3]
REGISTRY = SchemaRegistry.from_tree(ROOT / "schema")
PROVE_OUT = json.loads((ROOT / "schema/adapter-out/examples/valid/prove.json").read_text())
FAKE = ROOT / "systems/fake"
ENV = {"IPROOFS_FAKE_UPSTREAM": "64168df9fd0706dfd955b6795fa6f535872dff78",
       "IPROOFS_FAKE_DELAY_S": "0"}  # fmt: skip
IMAGE = "local/in-process@sha256:" + "0" * 64
SPEC = JobSpec("fake", "fake-tiny-ci", 1, "ci-cpu", 1, False, "results", "v0.1")


def fake_system() -> System:
    system = load(ROOT / "schema/system/examples/valid/fake.yaml", REGISTRY)
    assert isinstance(system, System)
    return system


def runner() -> Runner:
    containers = InProcessRunner(FAKE / "entrypoint", REGISTRY, env=ENV)
    return Runner(containers, root=ROOT, registry=REGISTRY, image=IMAGE)


def blank_out(**fields: object) -> AdapterOut:
    blank: dict[str, Any] = {f.name: None for f in dataclasses.fields(AdapterOut)}
    return AdapterOut(**(blank | fields))


def outside(tmp_path: Path) -> Path:
    """A host directory an adapter must never reach, holding one regular file."""
    secret = tmp_path / "host"
    (secret / "req-0").mkdir(parents=True)
    (secret / "req-0/body.bin").write_bytes(b"secret")
    (secret / "req-0/tag.bin").write_bytes(b"secret")
    return secret


def adapter_error(fn: Any, *args: Any, **kw: Any) -> str:
    with pytest.raises(IProofsError) as e:
        fn(*args, **kw)
    assert e.value.kind is ErrorKind.ADAPTER
    return e.value.message


# ---------------------------------------------------------------- C-1


def test_linked_proofs_root_is_refused(tmp_path: Path) -> None:
    io = tmp_path / "io"
    io.mkdir()
    (io / "proofs").symlink_to(outside(tmp_path), target_is_directory=True)
    (io / "out.json").write_text(json.dumps(PROVE_OUT))
    out = read_out(IoDirs(io), REGISTRY, "prove")
    assert "not a directory" in adapter_error(check_proofs, IoDirs(io), out, fake_system())


def test_tree_with_a_linked_root_or_entry_is_refused(tmp_path: Path) -> None:
    io, host = tmp_path / "io", outside(tmp_path)
    io.mkdir()
    (io / "perturbed").symlink_to(host, target_is_directory=True)
    adapter_error(check_tree, io / "perturbed", io, "/io/perturbed", "perturb")
    (io / "mutated").mkdir()
    (io / "mutated/part.bin").symlink_to(host / "req-0/body.bin")
    adapter_error(check_tree, io / "mutated", io, "/io/mutated", "controls")
    (io / "real").mkdir()
    (io / "real/sub").mkdir()
    (io / "real/sub/w.bin").write_bytes(b"w")
    check_tree(io / "real", io, "/io/real", "perturb")


def test_perturb_refuses_a_linked_output_before_moving_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A perturb that links /io/perturbed to a host directory gives no weights: nothing moves
    into the cache, so nothing is mounted at /models later."""
    host = outside(tmp_path)
    job = Job(SPEC, "r", tmp_path / "staging", optional_subcommands=("perturb",))
    job.staging.mkdir()

    def call(job: Job, sub: str, fields: object, io: Path, **kw: object) -> tuple[object, object]:
        (io / "perturbed").symlink_to(host, target_is_directory=True)
        return blank_out(perturbation={"tensor": "x"}), None

    r = runner()
    monkeypatch.setattr(r, "_call", call)
    weights = tmp_path / "cache/perturbed/abc"
    adapter_error(r._perturb, job, "flip", weights)
    assert not weights.exists()
    assert not weights.is_symlink()
    assert (host / "req-0/body.bin").read_bytes() == b"secret"


def test_mutator_refuses_a_linked_mutated_dir(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    host = outside(tmp_path) / "req-0"
    proof = tmp_path / "proof"
    proof.mkdir()
    (proof / "a.bin").write_bytes(b"a")

    def call(job: Job, sub: str, fields: object, io: Path, **kw: object) -> tuple[object, object]:
        (io / "mutated").symlink_to(host, target_is_directory=True)
        return blank_out(mutated={"position": 0}), StepResult(sub, 0, 1, 0, None, ())

    r = runner()
    monkeypatch.setattr(r, "_call", call)
    monkeypatch.setattr(r, "_check_proof", lambda *a: None)
    mutate = r._mutator(Job(SPEC, "r", tmp_path), tmp_path / "work", None)
    target: Any = type("T", (), {"proof_id": "req-0"})()
    adapter_error(mutate, target, proof, 0, 1, 0)


def test_hashed_tree_with_a_linked_root_is_refused(tmp_path: Path) -> None:
    link = tmp_path / "w"
    link.symlink_to(outside(tmp_path), target_is_directory=True)
    with pytest.raises(IProofsError) as e:
        model_digest(link)
    assert e.value.kind is ErrorKind.INTEGRITY


# ---------------------------------------------------------------- C-2


@pytest.mark.parametrize("name", ["..", "../../etc", "/etc", "", "a/b", "x\0y"])
def test_state_after_commit_names_stay_in_io(tmp_path: Path, name: str) -> None:
    src, dst = tmp_path / "src", tmp_path / "dst"
    (src / "state").mkdir(parents=True)
    dst.mkdir()
    (src / "state-after-commit.json").write_text(json.dumps({"state": [], "dirs": [name]}))
    adapter_error(copy_state_after_commit, src, dst)
    (src / "state-after-commit.json").write_text(json.dumps({"state": [name], "dirs": []}))
    adapter_error(copy_state_after_commit, src, dst)


def test_state_after_commit_never_follows_a_linked_dir(tmp_path: Path) -> None:
    src, dst = tmp_path / "src", tmp_path / "dst"
    (src / "state").mkdir(parents=True)
    dst.mkdir()
    (src / "fit").symlink_to(outside(tmp_path), target_is_directory=True)
    (src / "state-after-commit.json").write_text(json.dumps({"state": [], "dirs": ["fit"]}))
    copy_state_after_commit(src, dst)
    assert not (dst / "fit").exists()


@pytest.fixture
def kept_run(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.chdir(ROOT)
    containers = InProcessRunner(FAKE / "entrypoint", REGISTRY, env=ENV)
    r = Runner(containers, root=ROOT, registry=REGISTRY, image=IMAGE, keep_io=True)
    spec = dataclasses.replace(SPEC, results_root=str(tmp_path))
    return r.run(spec)


def test_kept_run_controls_refuse_a_rewritten_commitment(kept_run: Path) -> None:
    path = kept_run / "io/commit.out.json"
    doc = json.loads(path.read_text())
    path.write_text(json.dumps(doc | {"commitment_id": "chosen-by-prove"}))
    with pytest.raises(IProofsError) as e:
        controls_for_run(runner(), kept_run, seed="0x0123456789abcdef")
    assert e.value.kind is ErrorKind.INTEGRITY
    assert not (kept_run / "controls.json").exists()


def test_kept_run_controls_refuse_rewritten_prompts(kept_run: Path) -> None:
    path = kept_run / "io/prompts.jsonl"
    path.write_text(path.read_text().replace("[", "[1,", 1))
    with pytest.raises(IProofsError) as e:
        controls_for_run(runner(), kept_run, seed="0x0123456789abcdef")
    assert e.value.kind is ErrorKind.INTEGRITY


# ---------------------------------------------------------------- C-3


def test_relative_opens_resolve_through_strace_y() -> None:
    """`chdir("/models"); open("w.bin")` names a model file once -y gives the directory or
    the opened descriptor's path; one with neither stays relative and is counted."""
    files = {"/models/w.bin"}
    trace = (
        '9  openat(AT_FDCWD</models>, "w.bin", O_RDONLY) = -1 EACCES (Permission denied)\n'
        '9  open("w.bin", O_RDONLY) = 3</models/w.bin>\n'
        '9  openat(4</dev>, "nvidiactl", O_RDWR) = 5</dev/nvidiactl>\n'
        '9  openat(AT_FDCWD</io>, "proof/a.bin", O_RDONLY <unfinished ...>\n'
        "9  <... openat resumed>) = 6</io/proof/a.bin>\n"
        '9  openat(7, "x.bin", O_RDONLY) = -1 ENOENT (No such file or directory)\n'
    )
    reduced = reduce_strace(trace, files, {"/models"})
    assert [(c.path, c.ok) for c in reduced.model_files] == [
        ("/models/w.bin", False),
        ("/models/w.bin", True),
    ]
    assert "/io/proof/a.bin" in reduced.opened
    assert reduced.unresolved == ("x.bin",)


@pytest.mark.parametrize(
    "node", ["/dev/nvidia0", "/dev/nvidiactl", "/dev/nvidia-uvm", "/dev/nvidia-caps/nvidia-cap1",
             "/dev/dri/renderD128"],
)  # fmt: skip
def test_every_gpu_node_counts(node: str) -> None:
    reduced = reduce_strace(f'9  openat(AT_FDCWD, "{node}", O_RDWR) = 3\n', set(), set())
    assert reduced.gpu_devices == (node,)


def trace_job(tmp_path: Path) -> Job:
    job = Job(SPEC, "2026-11-30-fake-fake-tiny-ci-ci-cpu-1", tmp_path / "staging")
    job.staging.mkdir()
    job.model_paths = ModelPaths(frozenset(), frozenset(), ())
    return job


def test_linked_trace_file_is_refused(tmp_path: Path) -> None:
    job = trace_job(tmp_path)
    trace_dir = tmp_path / "trace"
    trace_dir.mkdir()
    secret = tmp_path / "secret.txt"
    secret.write_text('1  open("/x", O_RDONLY) = 3\n')
    (trace_dir / "strace.txt").symlink_to(secret)
    result = StepResult("verify", 0, 1, 0, None, ())
    adapter_error(runner()._verify_trace, job, "req-0", trace_dir, result, tmp_path)


def test_fifo_trace_file_does_not_hang(tmp_path: Path) -> None:
    job = trace_job(tmp_path)
    trace_dir = tmp_path / "trace"
    trace_dir.mkdir()
    os.mkfifo(trace_dir / "strace.txt")
    result = StepResult("verify", 0, 1, 0, None, ())
    errors: list[str] = []

    def go() -> None:
        errors.append(adapter_error(runner()._verify_trace, job, "req-0", trace_dir, result,
                                    tmp_path))  # fmt: skip

    t = threading.Thread(target=go, daemon=True)
    t.start()
    t.join(5)
    assert errors, "the harness blocked on a fifo"


def test_hosted_trace_records_no_size_of_a_host_file(tmp_path: Path) -> None:
    job = trace_job(tmp_path)
    io, trace_dir = tmp_path / "verify/req-0", tmp_path / "trace"
    (io / "proof").mkdir(parents=True)
    trace_dir.mkdir()
    (io / "proof/a.bin").write_bytes(b"12345")
    secret = tmp_path / "host-secret"
    secret.write_bytes(b"x" * 99)
    (trace_dir / "strace.txt").write_text(
        f'1  openat(AT_FDCWD, "{io}/proof/a.bin", O_RDONLY) = 3\n'
        f'1  openat(AT_FDCWD, "{secret}", O_RDONLY) = 4\n'
    )
    r = runner()
    r.hosted = True
    r._verify_trace(job, "req-0", trace_dir, StepResult("verify", 0, 1, 0, None, ()), io)
    doc = json.loads((job.staging / "verify-trace/req-0.json").read_text())
    assert [o["bytes"] for o in doc["opened"]] == [5, None]


# ---------------------------------------------------------------- H-14


def test_untrusted_reads_refuse_links_fifos_and_oversize(tmp_path: Path) -> None:
    io = tmp_path / "io"
    io.mkdir()
    (io / "ok.json").write_bytes(b"{}")
    assert read_untrusted(io / "ok.json", io, "/io/ok.json", "prove", 2) == b"{}"
    adapter_error(read_untrusted, io / "ok.json", io, "/io/ok.json", "prove", 1)
    (io / "link").symlink_to(io / "ok.json")
    adapter_error(read_untrusted, io / "link", io, "/io/link", "prove", 100)
    os.mkfifo(io / "fifo")
    adapter_error(read_untrusted, io / "fifo", io, "/io/fifo", "prove", 100)
    adapter_error(read_untrusted, io / "missing", io, "/io/missing", "prove", 100)


def test_linked_command_log_is_the_adapters_error(tmp_path: Path) -> None:
    secret = tmp_path / "secret.jsonl"
    secret.write_text('{"argv": ["vllm", "serve"]}\n')
    io = tmp_path / "io"
    io.mkdir()
    (io / "commands.jsonl").symlink_to(secret)
    adapter_error(engine_interface, io)


def test_duplicate_proof_ids_are_refused(tmp_path: Path) -> None:
    for pid in ("req-0", "req-1"):
        (tmp_path / "proofs" / pid).mkdir(parents=True)
        (tmp_path / "proofs" / pid / "body.bin").write_bytes(b"b")
    entry = ProofEntry(proof_id="req-0", request_index=0, parts=("body.bin",), claimed_output=())
    other = dataclasses.replace(entry, proof_id="req-1", request_index=1)
    out = blank_out(proofs=(entry, other, entry))
    assert "twice" in adapter_error(check_proofs, IoDirs(tmp_path), out, fake_system())


def test_request_index_out_of_range_is_the_adapters_error() -> None:
    entry = ProofEntry(proof_id="p", request_index=6, parts=(), claimed_output=(1,))
    assert "request 6" in adapter_error(check_requests, blank_out(proofs=(entry,)), 1, 6)
    check_requests(blank_out(proofs=(dataclasses.replace(entry, request_index=5),)), 1, 6)


@pytest.mark.parametrize("err", [FileNotFoundError(errno.ENOENT, "x"), IsADirectoryError(),
                                 PermissionError(), OSError(errno.ELOOP, "loop")])  # fmt: skip
def test_other_os_errors_are_recorded_as_internal(tmp_path: Path, err: OSError) -> None:
    """INV-RUN-4: an OSError other than ENOSPC fails the job; it does not escape the run."""
    job = Job(SPEC, "r", tmp_path)

    def action(job: Job) -> None:
        raise err

    log = JsonlLogger(stdio.StringIO())
    assert runner()._attempt(job, "verify", action, log) is False
    assert job.failure is not None
    assert (job.failure.kind, job.failure.step) == (ErrorKind.INTERNAL, "verify")


# ---------------------------------------------------------------- M-16


def test_hosted_call_clears_every_scratch_dir_of_the_adapters_files(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    scratch = [tmp_path / n for n in ("tmp", "shm", "var-tmp")]
    for d in scratch:
        (d / "cache").mkdir(parents=True)
        (d / "cache/x").write_text("x")
        (d / "segment").write_text("")
    monkeypatch.setattr(adapter, "ADAPTER_UID", str(os.geteuid()))
    monkeypatch.setattr(os, "geteuid", lambda: 0)  # root, as a hosted call runs
    monkeypatch.setattr(adapter, "give_io_to_adapter", lambda _: None)
    hosted = HostedRunner(["python3", "/opt/x/entrypoint"], REGISTRY, {})
    hosted.tmps = tuple(scratch)
    (tmp_path / "io").mkdir()
    hosted._command("verify", tmp_path / "io", None, None, "0", [])
    assert all(list(d.iterdir()) == [] for d in scratch)
