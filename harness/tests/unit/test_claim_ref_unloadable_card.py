"""CLAIM-REF: a manifest that names a card which does not load gets a G2 finding; validation
does not stop with an uncaught error."""

from pathlib import Path

from iproofs.model import ClaimRef
from iproofs.schema import SchemaRegistry
from iproofs.validate import check_run_claim

ROOT = Path(__file__).resolve().parents[3]
REGISTRY = SchemaRegistry.from_tree(ROOT / "schema")


def test_a_card_that_does_not_load_is_a_finding(tmp_path: Path) -> None:
    card = tmp_path / "systems/fake/claims/default.yaml"
    card.parent.mkdir(parents=True)
    card.write_text("# a comment, no card\n")
    ref = ClaimRef(system="fake", configuration="default", card_version=1)
    found = check_run_claim(ref, tmp_path, REGISTRY, "results/v0.1/fake/r/manifest.json")
    assert [(f.gate, f.rule) for f in found] == [("G2", "CLAIM-REF")]
