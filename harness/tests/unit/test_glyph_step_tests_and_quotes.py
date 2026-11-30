"""F5 and GL-1 (RFC-0018): a stored step test uses the method its n calls for and its p is
computed again, Monte Carlo included; every quote of a properties file is at the pin."""

from pathlib import Path

import pytest

from iproofs.errors import IProofsError
from iproofs.fidelity import sign_flip_p, step_diffs
from iproofs.glyph import _tie_step_tests, properties_problems

SCORES = [5, 6, 7, 4, 6, 7, 5, 6]
TOTALS = {"green": [8, 10, 12, 8, 10, 12, 8, 10]}
STEPS = {"green": {"value": 5.0}}
SEED = 0x1234


def tie(method: str, p: float, exact_up_to: int, seed: str | None = None) -> None:
    test = {"threshold": "T_green", "value": 5.0, "n": len(SCORES), "p": p, "method": method,
            "seed": seed}  # fmt: skip
    rule = {"exact_up_to": exact_up_to, "resamples": 50}
    _tie_step_tests(STEPS, {"green": test}, SCORES, TOTALS, "x", rule)


def test_method_follows_exact_up_to() -> None:
    exact = sign_flip_p(step_diffs(SCORES, TOTALS["green"]), exact_up_to=20, resamples=1, seed=0)
    tie("exact", exact, 20)
    with pytest.raises(IProofsError, match="exact up to n = 20"):
        tie("monte-carlo", exact, 20, f"0x{SEED:016x}")  # n = 8 is an exact test


def test_monte_carlo_p_is_computed_again() -> None:
    diffs = step_diffs(SCORES, TOTALS["green"])
    p = sign_flip_p(diffs, exact_up_to=0, resamples=50, seed=SEED)
    tie("monte-carlo", p, 4, f"0x{SEED:016x}")
    with pytest.raises(IProofsError, match="the scores give"):
        tie("monte-carlo", p / 2, 4, f"0x{SEED:016x}")


@pytest.mark.parametrize("field", ["level_statement", "verifiers", "notion"])
def test_quote_off_the_pin_fails(tmp_path: Path, field: str) -> None:
    pin = "a" * 40
    quote = {"url": f"https://github.com/o/r/blob/{'b' * 40}/README.md", "text": "t"}
    doc = {"system": tmp_path.name, "upstream": {"repo": "o/r", "commit": pin},
           field: {"quotes": [quote]}}  # fmt: skip
    problems = properties_problems(doc, tmp_path, pin)
    assert problems == [f"quote url {quote['url']} is not under https://github.com/o/r/blob/{pin}/"]
