"""`iproofs results import`: the id rewrite changes manifest.json and controls-seed.json, so
every digest the controls and reverify records hold of them is rewritten to the imported
files (a split suite's merge and read_seed check them); a log that is not UTF-8 is imported."""

import json
from pathlib import Path

from iproofs.commands.results import add_records, import_run
from iproofs.controls import seed_document
from iproofs.provenance import file_digest
from iproofs.runner import read_seed
from iproofs.schema import SchemaRegistry
from iproofs.serialize import write_json

ROOT = Path(__file__).resolve().parents[3]
REGISTRY = SchemaRegistry.from_tree(ROOT / "schema")
OLD = "2026-11-12-sash-l1-w-prover-h200-hosted-1"
LOG = b"\xff\xfe not utf-8 " + OLD.encode() + b"\n"


def job_run(src: Path, *, later: bool) -> None:
    """A job's run: run.json, manifest.json, a log, and (if `later`) a seed, a part and a
    reverify record made against its manifest."""
    (src / "logs").mkdir(parents=True)
    write_json(src / "run.json", {"run_id": OLD, "system": "sash"})
    write_json(src / "manifest.json", {"run_id": OLD, "proofs": []})
    (src / "logs" / "adapter.stderr").write_bytes(LOG)
    if not later:
        return
    manifest = file_digest(src / "manifest.json")
    seed = seed_document(OLD, manifest, "0x" + "1" * 16, "2026-11-12T00:00:00Z")
    write_json(src / "controls-seed.json", seed)
    (src / "controls-parts" / "job-a").mkdir(parents=True)
    write_json(src / "controls-parts" / "job-a" / "controls-part-x.json",
               {"run_id": OLD, "run_manifest_digest": manifest,
                "seed_record_digest": file_digest(src / "controls-seed.json")})  # fmt: skip
    (src / "reverify").mkdir()
    write_json(src / "reverify" / "reverify.json",
               {"run_id": OLD, "run_manifest_digest": manifest})  # fmt: skip


def check_digests(run: Path) -> None:
    manifest, seed = file_digest(run / "manifest.json"), file_digest(run / "controls-seed.json")
    part = json.loads((run / "controls-parts/job-a/controls-part-x.json").read_text())
    reverify = json.loads((run / "reverify/reverify.json").read_text())
    assert (part["run_manifest_digest"], part["seed_record_digest"]) == (manifest, seed)
    assert reverify["run_manifest_digest"] == manifest
    assert read_seed(REGISTRY, run) == ("0x" + "1" * 16, seed)  # drawn for the imported run


def test_import_rewrites_every_recorded_digest(tmp_path: Path) -> None:
    src = tmp_path / "job" / OLD
    job_run(src, later=True)
    results = tmp_path / "results"
    (results / "v1.0" / "sash" / OLD).mkdir(parents=True)

    target = import_run(src, results, "v1.0")

    new = OLD[:-1] + "2"
    assert target.name == new
    check_digests(target)
    assert (target / "logs/adapter.stderr").read_bytes() == LOG.replace(OLD.encode(), new.encode())


def test_added_records_name_the_imported_manifest(tmp_path: Path) -> None:
    """`--add-to`: the job's later records, made against the job's manifest, name the imported
    run's manifest and seed once added."""
    src = tmp_path / "job" / OLD
    job_run(src, later=False)
    results = tmp_path / "results"
    (results / "v1.0" / "sash" / OLD).mkdir(parents=True)
    target = import_run(src, results, "v1.0")
    job_run(tmp_path / "later" / OLD, later=True)

    add_records(tmp_path / "later" / OLD, target)

    check_digests(target)


def test_a_digest_of_other_bytes_is_left_alone(tmp_path: Path) -> None:
    """A record that was not made against the job's manifest is not made to look as if it
    were."""
    src = tmp_path / "job" / OLD
    job_run(src, later=True)
    other = "sha256:" + "0" * 64
    write_json(src / "reverify" / "reverify.json", {"run_id": OLD, "run_manifest_digest": other})
    results = tmp_path / "results"
    (results / "v1.0" / "sash" / OLD).mkdir(parents=True)
    target = import_run(src, results, "v1.0")
    assert target.name != OLD
    assert (
        json.loads((target / "reverify/reverify.json").read_text())["run_manifest_digest"] == other
    )
