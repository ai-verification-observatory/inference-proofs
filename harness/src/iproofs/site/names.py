"""The site's names for the records' ids (`web/content/names.yaml`): a check's name, a criterion's
name and plain question, a criterion's stored step in words, the grades in scale order, why a
figure is null, a reference copy's precision, and a stored figure's scope. One file, read here
for the cards' data and by the pages alike."""

from collections.abc import Mapping
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Any

from iproofs.site.inputs import config, read_yaml

NAMES = "web/content/names.yaml"


@dataclass(frozen=True)
class Names:
    check: Mapping[str, str]
    criterion: Mapping[str, str]
    ask: Mapping[str, str]
    grades: tuple[str, ...]
    null: Mapping[str, str]
    precision: Mapping[str, str]
    scope: Mapping[str, str]
    steps: Mapping[str, Any]

    def step(self, step: str | None, cause: str | None) -> str:
        """A criterion's stored (step, cause) in words: red splits by its cause."""
        if step is None:
            return str(self.steps["none"])
        if step == "red":
            return str(self.steps["red"][cause])
        return str(self.steps[step])


def _words(doc: Mapping[str, Any], key: str) -> dict[str, str]:
    table = doc.get(key)
    if not isinstance(table, dict) or not all(isinstance(v, str) for v in table.values()):
        raise config(f"{NAMES}: {key} is not a table of words")
    return {str(k): v for k, v in table.items()}


@cache
def names(root: Path) -> Names:
    """The names file of the tree at `root`, read once."""
    path = root / NAMES
    if not path.is_file():
        raise config(f"no names file at {NAMES}")
    doc = read_yaml(path)
    steps = doc.get("step")
    if not isinstance(steps, dict) or not isinstance(steps.get("red"), dict):
        raise config(f"{NAMES}: step is not a table of words with red split by cause")
    return Names(
        check=_words(doc, "check"),
        criterion=_words(doc, "criterion"),
        ask=_words(doc, "ask"),
        grades=tuple(str(g) for g in doc.get("grades") or ()),
        null=_words(doc, "null_reason"),
        precision=_words(doc, "precision"),
        scope=_words(doc, "scope"),
        steps=steps,
    )
