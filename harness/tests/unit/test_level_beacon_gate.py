"""STANDARD.md §3.2: a level with no stored beacon record fails `level check`, and `validate`
checks a stored record against the level."""

import json
import shutil
from pathlib import Path

import pytest

from iproofs import level as level_module
from iproofs.level import check_level, load_level
from iproofs.validate.tree import g2_beacon

ROOT = Path(__file__).resolve().parents[3]


def test_level_without_its_beacon_fails(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    level = load_level(ROOT)
    monkeypatch.setattr(level_module, "beacon_file", lambda root, lid="L1": tmp_path / "none.json")
    assert check_level(ROOT, level) == ["no none.json: fetch the round with `iproofs level beacon`"]


def test_tampered_beacon_record_fails_validate(tmp_path: Path) -> None:
    shutil.copytree(ROOT / "schema", tmp_path / "schema")
    (tmp_path / "levels").mkdir()
    shutil.copy(ROOT / "levels/L1.yaml", tmp_path / "levels/L1.yaml")
    record = json.loads((ROOT / "levels/L1-beacon.json").read_text())
    (tmp_path / "levels/L1-beacon.json").write_text(json.dumps(record))
    assert g2_beacon(tmp_path, ["levels/L1-beacon.json"]) == []
    record["randomness"] = "0" * 64  # not sha256(signature)
    (tmp_path / "levels/L1-beacon.json").write_text(json.dumps(record))
    assert [f.rule for f in g2_beacon(tmp_path, ["levels/L1-beacon.json"])] == ["BEACON"]
