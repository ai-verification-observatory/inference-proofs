"""`iproofs results import SRC_RUN_DIR [--release R]`: a run a hosted job wrote, into results/.

A hosted job starts from an empty results root, so every session it writes is
`<date>-<system>-<workload>-<profile>-1` (INV-RUN-6 sees no earlier run). Importing a second or
third session of the same day under that id would overwrite the first. This command copies the
run directory into `results/<release>/<system>/` under the next free n, as the runner allocates
it, and:

- leaves out the proof bytes and scratch the job kept beside the records (`io/`, `verify/`,
  `commitment/`, `controls-io/`, `logprobs-io/`, `.archive/`), as the earlier imports did;
- writes the new id wherever the old one appears in the copied text files (run.json,
  manifest.json, verify-trace/, verifier/, logs/), so the records name the directory they are in;
- then rewrites the digests the controls and reverify records hold of the files that changed
  (`run_manifest_digest` of manifest.json, `seed_record_digest` of controls-seed.json), so a
  record made against the job's manifest names the imported one;
- writes the new id in the publication record's `run_id` field only: its `path` is a folder of
  the public dataset, named when it was published, and stays as it is (RFC-0018 SE-3c);
- moves run.json's metric and adapter-phase citations (`source.ref`, `source.inputs`) from the
  job's results root (`/tmp/iproofs/out/dev-results/`) to `results/`. Values are unchanged; gate
  G4 recomputes each derived one from them. Command lines and verify traces keep the job's paths.

digests.txt is copied as written: it names no run id, and its log digests are of the streams
before redaction, not of the files.

A prover's level session that holds proofs is imported with its publication record
(`published.json`, RFC-0018 SE-3c), which lists any proof whose bytes were not kept; without one
it is refused.
"""

import argparse
import json
import re
import shutil
from pathlib import Path

from iproofs.commands import Command
from iproofs.errors import ErrorKind, IProofsError

LEFT_OUT = ("io", "verify", "commitment", "controls-io", "logprobs-io", ".archive")
JOB_ROOT = "/tmp/iproofs/out/dev-results/"
TEXT = (".json", ".jsonl", ".txt", ".log", ".stderr", ".stdout")
PUBLISHED = "published.json"  # iproofs.published.PUBLISHED, without importing the harness here


def register(sub: "argparse._SubParsersAction[argparse.ArgumentParser]", command: Command) -> None:
    parent = sub.add_parser("results", help="run directories in results/ (INV-RUN-6)")
    rsub = parent.add_subparsers(dest="results_command", required=True, metavar="ACTION")
    p = command(
        "import",
        "copy a hosted job's run into results/ under the next free run id",
        rsub,
        "results import",
    )
    p.add_argument("source", type=Path, help="the run directory the job wrote")
    p.add_argument("--release", default="v1.0")
    p.add_argument("--results", type=Path, help="default: the repository's results/")
    p.add_argument(
        "--add-to",
        type=Path,
        metavar="RUN_DIR",
        help="add the source's later records (controls, reverify/) to this imported run, the "
        "source's run id rewritten to its own, once each",
    )
    p.set_defaults(handler=results_import)


def next_run_id(parent: Path, run_id: str) -> str:
    """The id `run_id` takes under `parent`: its stem with the smallest unused n."""
    stem, sep, n = run_id.rpartition("-")
    if not sep or not n.isdigit():
        raise IProofsError(ErrorKind.CONFIG, f"run id {run_id!r} does not end in -<n>")
    k = 1
    while (parent / f"{stem}-{k}").exists() or (parent / f".staging-{stem}-{k}").exists():
        k += 1
    return f"{stem}-{k}"


def relocate(doc: dict[str, object]) -> int:
    """Move run.json's metric and adapter-phase citations from the job's results root to
    results/."""
    moved = 0
    metrics = doc.get("metrics")
    entries: list[object] = (
        list(metrics.values()) if isinstance(metrics, dict)
        else list(metrics) if isinstance(metrics, list) else []
    )  # fmt: skip
    phases = doc.get("adapter_phases")
    for step in phases.values() if isinstance(phases, dict) else ():
        entries += list(step.values()) if isinstance(step, dict) else []
    for m in entries:
        src = m.get("source") if isinstance(m, dict) else None
        if not isinstance(src, dict):
            continue
        ref = src.get("ref")
        if isinstance(ref, str) and ref.startswith(JOB_ROOT):
            src["ref"], moved = "results/" + ref[len(JOB_ROOT) :], moved + 1
        inputs = src.get("inputs")
        if isinstance(inputs, list):
            for i, x in enumerate(inputs):
                if isinstance(x, str) and x.startswith(JOB_ROOT):
                    inputs[i], moved = "results/" + x[len(JOB_ROOT) :], moved + 1
    return moved


def rewrite_id(paths: list[Path], old: str, new: str) -> None:
    """Write `new` for the run id `old` in every text file of `paths`, as bytes, so a log that
    is not UTF-8 is rewritten without loss."""
    same = re.compile(re.escape(old.encode()) + rb"(?!\d)")
    for path in paths:
        if path.is_file() and path.suffix in TEXT and old.encode() in (data := path.read_bytes()):
            path.write_bytes(same.sub(new.encode(), data))


SEED_RECORD = "controls-seed.json"
DIGESTS = (("run_manifest_digest", "manifest.json"), ("seed_record_digest", SEED_RECORD))


def resync_digests(source: Path, target: Path, paths: list[Path]) -> None:
    """In the JSON records of `paths`, a digest of the source's manifest.json or
    controls-seed.json becomes the digest of the target's file, which the id rewrite changed.
    The manifest goes first: the seed record holds its digest. A digest that did not match
    the source's file is left as it was."""
    from iproofs.provenance import file_digest  # noqa: PLC0415
    from iproofs.serialize import write_json  # noqa: PLC0415

    for key, name in DIGESTS:
        old, new = source / name, target / name
        if not (old.is_file() and new.is_file()):
            continue
        swap = {file_digest(old): file_digest(new)}
        for path in paths:
            if not (path.is_file() and path.suffix == ".json" and path != new):
                continue
            data = path.read_bytes()
            if key.encode() not in data:
                continue
            try:
                doc = json.loads(data)
            except ValueError:
                continue
            if isinstance(doc, dict) and doc.get(key) in swap:
                doc[key] = swap[doc[key]]
                write_json(path, doc)


def import_run(source: Path, results: Path, release: str) -> Path:
    """Copy `source` into results/<release>/<system>/ under the next free id; returns it."""
    require_published(source)
    run = json.loads((source / "run.json").read_text())
    old, system = str(run["run_id"]), str(run["system"])
    parent = results / release / system
    new = next_run_id(parent, old)
    target = parent / new
    shutil.copytree(source, target, ignore=lambda d, names: [n for n in names if
                    Path(d) == source and n in LEFT_OUT])  # fmt: skip
    files = sorted(p for p in target.rglob("*") if p.is_file())
    retarget(files, old, new)
    resync_digests(source, target, files)
    from iproofs.serialize import write_json  # noqa: PLC0415

    run_path = target / "run.json"
    doc = json.loads(run_path.read_text())
    relocate(doc)
    write_json(run_path, doc)
    return target


ADDED_LATER = ("controls.json", "controls-seed.json", "controls-parts", "reverify", PUBLISHED)


def add_records(source: Path, target: Path) -> list[Path]:
    """The records a merged run may gain once (RFC-0008 controls, RFC-0018 CH-4a reverify/),
    copied from the job's copy of the run into the imported one, the job's run id rewritten to
    the imported id as `import_run` does. Refused when the target already has one of them."""
    old = str(json.loads((source / "run.json").read_text())["run_id"])
    new = str(json.loads((target / "run.json").read_text())["run_id"])
    added: list[Path] = []
    for name in ADDED_LATER:
        src = source / name
        if not src.exists():
            continue
        dst = target / name
        if dst.exists():
            raise IProofsError(ErrorKind.CONFIG, f"{dst} exists; it is added once")
        if src.is_dir():
            shutil.copytree(src, dst)
        else:
            shutil.copyfile(src, dst)
        added.append(dst)
    files = [p for dst in added for p in ([dst] if dst.is_file() else sorted(dst.rglob("*")))]
    retarget(files, old, new)
    resync_digests(source, target, files)
    return added


def retarget(files: list[Path], old: str, new: str) -> None:
    """The id rewrite of an import: every text file but the publication record, whose
    `run_id` field alone names the imported run (its dataset `path` keeps the job's id)."""
    rewrite_id([p for p in files if p.name != PUBLISHED], old, new)
    from iproofs.serialize import write_json  # noqa: PLC0415

    for path in files:
        if path.name == PUBLISHED and path.is_file():
            doc = json.loads(path.read_text())
            if doc.get("run_id") == old:
                doc["run_id"] = new
                write_json(path, doc)


def require_published(source: Path) -> None:
    """RFC-0018 SE-3c: a prover's level session that holds proofs has its publication record
    (a serving baseline's outputs are not proofs)."""
    manifest = source / "manifest.json"
    doc = json.loads(manifest.read_text()) if manifest.is_file() else {}
    run = json.loads((source / "run.json").read_text())
    prover = run.get("system_kind") == "prover"
    if prover and doc.get("level") and doc.get("proofs") and not (source / PUBLISHED).is_file():
        raise IProofsError(ErrorKind.CONFIG, f"{source} is a level session with no {PUBLISHED}: "
                           "publish its proofs first (docs/runbooks/publish-proofs.py, "
                           "RFC-0018 SE-3c)")  # fmt: skip


def results_import(args: argparse.Namespace) -> int:
    from iproofs.validate import repo_root  # noqa: PLC0415

    if not (args.source / "run.json").is_file():
        raise IProofsError(ErrorKind.CONFIG, f"no run.json in {args.source}")
    if args.add_to is not None:
        for path in add_records(args.source, args.add_to):
            print(path)
        return 0
    results = args.results or repo_root(Path.cwd()) / "results"
    print(import_run(args.source, results, args.release))
    return 0
