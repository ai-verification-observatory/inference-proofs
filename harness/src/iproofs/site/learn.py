"""The cards' `learn.json`: what Learn prints of the rules behind a row (web/app/src/data/learn.ts).

Three passages (what passed means, what is not tested, the binding-only gap), each check's plain
sentence and its passes and fails rules, the lead and causes of a check not decided, how three
figures are taken, and each criterion's lead and the rule of each grade it can take. The words are
`web/content/checks.yaml`'s with the level file's constants filled in (`content.fill`).
"""

from collections.abc import Callable, Mapping
from pathlib import Path
from typing import Any

from iproofs.site.content import checks, fill
from iproofs.site.names import Names

Json = dict[str, Any]


def _grade(key: str, n: Names) -> str:
    """A step key of checks.yaml ("green", "red stated", "none") as its grade word."""
    step, _, cause = key.partition(" ")
    return n.step(None if step == "none" else step, cause or None)


def _rule(rule: str | list[str]) -> str:
    """A grade's rule: a sentence, or its sentences as one."""
    return rule if isinstance(rule, str) else " ".join(rule)


def _grades(steps: list[list[Any]], f: Callable[[str], str], n: Names) -> dict[str, str]:
    """Each grade a criterion can take and its rule, in the scale's order."""
    rules = {_grade(step, n): f(_rule(rule)) for step, rule in steps}
    return {g: rules[g] for g in n.grades if g in rules}


def learn_words(root: Path, view: Mapping[str, Any], n: Names) -> Json:
    """`learn.json` (module docstring)."""
    C = checks(root)

    def f(text: str) -> str:
        return fill(text, view, n)

    return {
        "passages": {k: f(v) for k, v in C["passages"].items()},
        "checks": {
            k: {"says": f(c["says"]), "passes": f(c["passes"]), "fails": f(c["fails"])}
            for k, c in C["checks"].items()
        },
        "undecided": {
            "lead": f(C["undecided"]["lead"]),
            "causes": {k: f"{v[:1].upper()}{v[1:]}." for k, v in C["undecided"]["causes"].items()},
        },
        "figures": {k: f(v) for k, v in C["figures"].items()},
        "criteria": {
            k: {"lead": f(c["lead"]), "grades": _grades(c["steps"], f, n)}
            for k, c in C["criteria"].items()
        },
    }
