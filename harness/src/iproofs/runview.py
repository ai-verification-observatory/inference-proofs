"""One stored run directory and its eligibility for a release (STANDARD.md §5.1, §13)."""

import functools
import json
import subprocess
from dataclasses import dataclass
from pathlib import Path

from iproofs.errors import ErrorKind, IProofsError
from iproofs.model import Release
from iproofs.schema import SchemaRegistry


@dataclass(frozen=True, slots=True)
class RunView:
    """One stored run directory: run.json, manifest.json and controls.json if present."""

    path: Path
    run: dict[str, object]
    manifest: dict[str, object]
    controls: dict[str, object] | None

    @classmethod
    def read(cls, path: Path) -> "RunView":
        try:
            run = json.loads((path / "run.json").read_text())
            manifest = json.loads((path / "manifest.json").read_text())
        except FileNotFoundError as e:
            raise IProofsError(ErrorKind.CONFIG, f"{path} is not a run directory") from e
        controls_file = path / "controls.json"
        controls = json.loads(controls_file.read_text()) if controls_file.is_file() else None
        return cls(path, run, manifest, controls)

    def get(self, doc: str, *keys: str) -> object:
        node: object = self.run if doc == "run" else self.manifest
        for k in keys:
            node = node.get(k) if isinstance(node, dict) else None
        return node

    @property
    def run_id(self) -> str:
        return str(self.run["run_id"])

    @property
    def ok(self) -> bool:
        return self.run.get("status") == "completed"


# ---------------------------------------------------------------- eligibility (§5.1)

# Stable reason strings, shown by the release index and the site.
REASONS = {
    "other_release": "the run belongs to another release",
    "manifest_invalid": "the manifest fails manifest/1 (a pin is not in full form)",
    "self_test_failed": "the host's calibration self-test did not pass",
    "claim_card_not_listed": "the run's claim card is not the one the release lists",
    "harness_dirty": "the harness tree was dirty",
    "adapter_dirty": "the adapter tree was dirty or unknown",
}


def eligibility(
    run_dir: Path,
    release: Release,
    root: Path,
    registry: SchemaRegistry,
) -> tuple[bool, list[str]]:
    """Eligibility of one stored run for `release`: (eligible, reason codes from REASONS, in
    that order). Reads only the run's documents, the release record and
    system.yaml at the run's adapter commit."""
    run = RunView.read(run_dir)
    reasons = ineligible(run, release.release, _required_cards(run, release, root), registry)
    return not reasons, reasons


def _required_cards(run: RunView, release: Release, root: Path) -> set[tuple[object, ...]] | None:
    system = run.get("manifest", "system")
    assert isinstance(system, dict)
    pinned = _system_at(root, str(system.get("adapter_commit")), str(system.get("name"))) or {}
    if pinned.get("kind") == "reference":  # a reference row names no card (§4.5)
        return None
    return {(c.system, c.configuration, c.card_version, c.digest) for c in release.claim_cards}


def ineligible(
    run: RunView,
    release: str,
    cards: "set[tuple[object, ...]] | None",
    registry: SchemaRegistry,
) -> list[str]:
    """The eligibility reason codes of one run, in REASONS order. `cards` holds the listed claim
    cards as (system, configuration, card_version, digest); None for a run that names no card (a
    reference row, §4.5)."""
    return _reasons(
        run, release, cards, manifest_invalid=bool(registry.errors("manifest/1", run.manifest))
    )


def _reasons(
    run: RunView, release: str, cards: set[tuple[object, ...]] | None, *, manifest_invalid: bool
) -> list[str]:
    m, system = run.manifest, run.get("manifest", "system")
    system = system if isinstance(system, dict) else {}
    claim = m.get("claim")
    failed = {
        "other_release": m.get("release") != release,
        "manifest_invalid": manifest_invalid,
        "self_test_failed": run.get("manifest", "self_test", "passed") is not True,
        "claim_card_not_listed": cards is not None
        and (
            not isinstance(claim, dict)
            or (
                claim.get("system"),
                claim.get("configuration"),
                claim.get("card_version"),
                system.get("claim_digest"),
            )
            not in cards
        ),
        "harness_dirty": run.get("manifest", "harness", "git_dirty") is not False,
        "adapter_dirty": system.get("adapter_dirty") is not False,
    }
    return [code for code in REASONS if failed[code]]


@functools.cache
def _system_at(root: Path, adapter_commit: str, name: str) -> dict[str, object] | None:
    """systems/<name>/system.yaml at the run's adapter commit, or None when git has none."""
    import yaml  # noqa: PLC0415

    shown = subprocess.run(
        ["git", "-C", str(root), "show", f"{adapter_commit}:systems/{name}/system.yaml"],
        capture_output=True,
        text=True,
        check=False,
    )
    doc = yaml.safe_load(shown.stdout) if shown.returncode == 0 else None
    return doc if isinstance(doc, dict) else None
