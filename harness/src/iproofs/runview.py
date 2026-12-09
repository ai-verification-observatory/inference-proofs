"""One stored run directory and its eligibility for a release (STANDARD.md §5.1, §13)."""

import json
from dataclasses import dataclass
from pathlib import Path

from iproofs.errors import ErrorKind, IProofsError
from iproofs.identity import base_of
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

# Stable reason strings, shown by the site. A dirty tree, a failed self-test and a claim card
# edited after the run exclude nothing after the fact: the launcher refuses the first two before
# any job, and the third leaves the proof unchanged (§5.1, §11.2).
REASONS = {
    "other_release": "the run belongs to another release",
    "manifest_invalid": "the manifest fails manifest/1 (a pin is not in full form)",
    "base_not_public": "the prover base image is a local build, not a public digest",
}
# the words of codes a stored board made before STANDARD.md lists (§11.4); no run is kept out
# for them now
STORED_REASONS = {
    **REASONS,
    "self_test_failed": "the host's calibration self-test did not pass",
    "claim_card_not_listed": "the run's claim card is not the one the release lists",
    "harness_dirty": "the harness tree was dirty",
    "adapter_dirty": "the adapter tree was dirty or unknown",
}


def ineligible(run: RunView, release: str, registry: SchemaRegistry) -> list[str]:
    """The eligibility reason codes of one run for `release`, in REASONS order (§5.1, §11.1:
    a session counts only when its base digest is public)."""
    base = base_of(run.manifest) or ""
    failed = {
        "other_release": run.manifest.get("release") != release,
        "manifest_invalid": bool(registry.errors("manifest/1", run.manifest)),
        "base_not_public": base.startswith("local/"),
    }
    return [code for code in REASONS if failed[code]]
