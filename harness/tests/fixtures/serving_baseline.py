"""A serving run fit to be a rung's baseline (STANDARD.md §4.5): `run.json` and `manifest.json`
holding the fields `iproofs.board` reads to pick one, and the serving record it is checked
against, copied from the repository. Not results."""

import json
import shutil
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[3]


def serving_baseline_run(
    root: Path, run_dir: Path, serving: str, level: Mapping[str, object], **manifest: Any
) -> Path:
    """Write `run_dir` as an eligible, non-control serving run of the record `serving` under
    the `level` block (`levelRef`); `manifest` adds or replaces manifest fields."""
    rel = f"workloads/serving/{serving}.yaml"
    if not (root / rel).is_file():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / rel, root / rel)
    digest = yaml.safe_load((root / rel).read_text())["model"]["digest"]
    run_dir.mkdir(parents=True, exist_ok=True)
    run = {"run_id": run_dir.name, "system": "ref-serve", "control": False}
    (run_dir / "run.json").write_text(json.dumps(run))
    doc: dict[str, Any] = {
        "serving_model": {"id": serving, "digest": digest},
        "level": dict(level),
        "self_test": {"passed": True},
        "harness": {"git_dirty": False},
        "system": {"adapter_dirty": False},
        **manifest,
    }
    (run_dir / "manifest.json").write_text(json.dumps(doc))
    return run_dir
