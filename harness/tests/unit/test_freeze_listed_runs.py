"""RFC-0009 §Freeze algorithm, steps 1 and 2: each listed run is read once under its own
directory name, and the gates read the reference file the release prices from."""

import shutil
from pathlib import Path

import pytest
import yaml

from fixtures.release_tree import build, commit
from iproofs.cli import GATES_G2_G7
from iproofs.errors import IProofsError
from iproofs.release import freeze
from iproofs.schema import SchemaRegistry
from iproofs.validate.tree import validate_tree


def run(root: Path) -> dict[str, object]:
    def gates(paths: list[str]) -> list[str]:
        # the listed runs' own gates are covered by test_freeze; these tests are about the rest
        rest = [p for p in paths if not p.startswith("results/")]
        return [f.line() for f in validate_tree(root, only=rest)
                if f.gate in GATES_G2_G7 and not f.warning]  # fmt: skip

    return freeze("v0.1", root, SchemaRegistry.from_tree(root / "schema"), gates)


def edit_release(root: Path, edit: object) -> None:
    path = root / "releases/v0.1/release.yaml"
    doc = yaml.safe_load(path.read_text())
    edit(doc)  # type: ignore[operator]
    path.write_text(yaml.safe_dump(doc, sort_keys=False))
    commit(root, "edit the release")


def list_copy(root: Path, folder: str) -> None:
    """Copy the first listed run to `folder` (a path under results/v0.1/) and list the copy."""
    doc = yaml.safe_load((root / "releases/v0.1/release.yaml").read_text())
    copy = root / "results/v0.1" / folder
    copy.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(root / doc["runs"][0], copy)
    listed = copy.relative_to(root).as_posix()
    edit_release(root, lambda d: d["runs"].append(listed))


def test_one_run_id_in_two_listed_directories_stops_the_freeze(tmp_path: Path) -> None:
    """Two listed directories holding one run_id would otherwise keep only the last one read."""
    build(tmp_path)
    doc = yaml.safe_load((tmp_path / "releases/v0.1/release.yaml").read_text())
    list_copy(tmp_path, "fake2/" + Path(doc["runs"][0]).name)
    with pytest.raises(IProofsError, match="listed twice"):
        run(tmp_path)


def test_a_run_under_another_directory_name_stops_the_freeze(tmp_path: Path) -> None:
    build(tmp_path)
    list_copy(tmp_path, "fake/2026-11-09-fake-fake-tiny-ci-ci-cpu-9")
    with pytest.raises(IProofsError, match="is not its directory name"):
        run(tmp_path)


def test_the_reference_file_goes_through_the_gates(tmp_path: Path) -> None:
    """A driver given as a range in the reference file (G7 PIN-4) stops the freeze."""
    build(tmp_path)
    path = tmp_path / "reference/v0.1.yaml"
    doc = yaml.safe_load(path.read_text())
    profile = next(p for p in doc["profiles"].values() if p.get("kind") == "prover")
    profile["driver"] = ">=570"
    path.write_text(yaml.safe_dump(doc, sort_keys=False))
    commit(tmp_path, "a driver range")
    with pytest.raises(IProofsError, match="gates failed: G7"):
        run(tmp_path)
