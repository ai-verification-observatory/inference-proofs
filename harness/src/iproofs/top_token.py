"""Top-token agreement (STANDARD.md §7.4), pure and CPU only.

The reference engine of §7.1 receives a prompt followed by a proved reply as token ids and
gives its top token (logit argmax, ties to the lowest id) at each reply position; position t
conditions on the prompt and the first t tokens of that reply. `iproofs top-token` stores the
tops under `results/<release>/top-token/<rung>/`; this module reads them.

- A reply's score is the number of positions where the reference's top token is the reply's
  own token there, 0 to the reply length (512). The figure is the mean score as a percentage
  of the positions, with a 95 % bootstrap interval over the replies (`percent_interval`).
- A score keys on the reference identity, the prompt and the reply ids (`score_key`). The
  identity is the engine, its commit, the build (the digest of the image that holds the engine
  build), the dtype, the digest of the release files and of the mask-buffer copy (§7.1); its
  digest is that of its canonical JSON. A prompt is named by its index in the rung's prompt set,
  bound by the set's digest, so a reader with the set's digest and no prompt recomputes every
  key. Identical replies to one prompt share a key: they are scored once.
- `scores-<name>.jsonl` holds one line per scored key, `{"key", "top"}`; `run-<name>.json`
  (schema `top-token-run/1`) the run that wrote it. A key stored twice with other tops stops
  the reader.
- Adoption (§7.4): the controls scored this way separate when every damaged control's mean is
  below every honest control's mean (`separates`); each honest-over-damaged pair's sign-flip
  p (§7.3) is printed beside it (`adoption`).
"""

import hashlib
import json
import random
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

from iproofs.errors import ErrorKind, IProofsError
from iproofs.fidelity import PairTest, SignFlipRule, beats, mean
from iproofs.serialize import dumps

DIR = "top-token"
RUN_SCHEMA = "top-token-run/1"
LABEL = "the original model's choice at each proved token"  # §7.4
# §7.3: the ids of top-token pairs are prefixed, so no draw is shared with §7.2's tests
SEED_PREFIX = "teacher_forced/"
INTERVAL_RESAMPLES = 10_000  # §7.4: bootstrap resamples of the replies
INTERVAL_TAIL = 250  # resample means left out below and above: 2.5 % of 10,000 on each side


def top_token_dir(results: Path, release: str, rung: str) -> Path:
    """Where `iproofs top-token` stores a rung's scores, beside `fidelity/`."""
    return results / release / DIR / rung


def identity_digest(identity: Mapping[str, object]) -> str:
    """§7.4: the digest of a reference identity, over its canonical JSON."""
    return "sha256:" + hashlib.sha256(dumps(identity)).hexdigest()


def score_key(identity: str, prompts_digest: str, index: int, reply: Sequence[int]) -> str:
    """§7.4: the key of one score, sha256 over the identity digest, the prompt set's digest,
    the prompt's index in that set and the reply ids, each part ended by a zero byte."""
    data = b"\x00".join(
        (identity.encode(), prompts_digest.encode(), str(index).encode(),
         json.dumps(list(reply), separators=(",", ":")).encode())
    )  # fmt: skip
    return "sha256:" + hashlib.sha256(data).hexdigest()


def score(top: Sequence[int], reply: Sequence[int]) -> int:
    """§7.4: the positions where the reference's top token is the reply's own token."""
    if len(top) != len(reply):
        raise ValueError(f"{len(top)} top tokens for a reply of {len(reply)}")
    return sum(1 for a, b in zip(top, reply, strict=True) if a == b)


def interval_seed(ident: str) -> int:
    """§7.4: the seed of a figure's bootstrap interval, from its id alone."""
    data = b"fidelity-interval\x00" + ident.encode()
    return int.from_bytes(hashlib.sha256(data).digest()[:8], "big")


def percent_interval(ident: str, scores: Sequence[int], positions: int) -> list[float] | None:
    """§7.4: the 95 % bootstrap interval of the percentage, [low, high]: 10,000 resamples of
    the n scores with replacement by `random.Random(seed).choices`, the 251st to the 9,750th
    sorted resample mean. None with fewer than two scores."""
    n = len(scores)
    if n < 2:
        return None
    if positions < 1:
        raise ValueError(f"{positions} positions")
    draw = random.Random(interval_seed(ident)).choices
    sums = sorted(sum(draw(scores, k=n)) for _ in range(INTERVAL_RESAMPLES))
    low, high = sums[INTERVAL_TAIL], sums[INTERVAL_RESAMPLES - INTERVAL_TAIL - 1]
    return [low / n / positions * 100, high / n / positions * 100]


def percent(mean_score: float, positions: int) -> float:
    """§7.4: the mean score as a percentage of the reply's positions."""
    if positions < 1:
        raise ValueError(f"{positions} positions")
    return mean_score / positions * 100


# ---------------------------------------------------------------- stored scores


def read_scores(folder: Path, positions: int) -> dict[str, tuple[int, ...]]:
    """Every stored score of the folder, by key, from each `scores-*.jsonl`. A line that is not
    a key with `positions` token ids, or a key stored twice with other tops, stops the reading:
    the record is not what the run wrote."""
    found: dict[str, tuple[int, ...]] = {}
    for path in sorted(folder.glob("scores-*.jsonl")):
        for n, line in enumerate(path.read_text().splitlines(), start=1):
            key, top = parse_line(line, positions)
            if key is None or top is None:
                raise IProofsError(ErrorKind.INTEGRITY, f"{path}:{n}: not a key with "
                                   f"{positions} top tokens")  # fmt: skip
            if found.get(key, top) != top:
                raise IProofsError(ErrorKind.INTEGRITY, f"{path}:{n}: {key} is stored with "
                                   "other top tokens")  # fmt: skip
            found[key] = top
    return found


def parse_line(line: str, positions: int) -> tuple[str | None, tuple[int, ...] | None]:
    """One scores line as (key, tops), or (None, None) when it is not one."""
    try:
        doc = json.loads(line)
    except ValueError:
        return None, None
    key = doc.get("key") if isinstance(doc, dict) else None
    top = doc.get("top") if isinstance(doc, dict) else None
    if not isinstance(key, str) or not key.startswith("sha256:"):
        return None, None
    if not isinstance(top, list) or len(top) != positions:
        return None, None
    if not all(isinstance(t, int) and not isinstance(t, bool) and t >= 0 for t in top):
        return None, None
    return key, tuple(top)


def runs(folder: Path) -> list[tuple[str, dict[str, object]]]:
    """The folder's run records (`run-*.json`) by name, oldest first by their start."""
    found = [(p.name, json.loads(p.read_text())) for p in sorted(folder.glob("run-*.json"))]
    return sorted(found, key=lambda r: (str(r[1].get("started")), r[0]))


# ---------------------------------------------------------------- figures


@dataclass(frozen=True, slots=True)
class SetFigure:
    """§7.4 for one set of replies (a row or a control): each reply's score, their mean, the
    percentage and its interval; or, with `cause`, why it has none."""

    ident: str
    positions: int
    scores: tuple[int, ...] = ()
    cause: str | None = None

    @property
    def mean(self) -> float | None:
        return mean(self.scores)

    @property
    def percent(self) -> float | None:
        m = self.mean
        return None if m is None else percent(m, self.positions)

    def record(self) -> dict[str, object]:
        if self.cause is not None:
            return {"id": self.ident, "cause": self.cause}
        interval = percent_interval(self.ident, self.scores, self.positions)
        return {
            "id": self.ident,
            "n": len(self.scores),
            "scores": list(self.scores),
            "mean": self.mean,
            "percent": self.percent,
            "percent_interval": interval,
        }


def set_figure(
    ident: str,
    replies: Sequence[Sequence[int]],
    scores: Mapping[str, Sequence[int]],
    identity: str,
    prompts_digest: str,
    positions: int,
) -> SetFigure:
    """§7.4 for the replies of one set in prompt order, from the stored scores of `identity`.
    A reply with no stored score leaves the set without a figure, with the cause."""
    found: list[int] = []
    for i, reply in enumerate(replies):
        top = scores.get(score_key(identity, prompts_digest, i, reply))
        if top is not None:
            found.append(score(top, reply))
    if len(found) != len(replies):
        return SetFigure(ident, positions, cause=f"not scored at reference {identity[:19]}: "
                         f"{len(found)} of {len(replies)} replies")  # fmt: skip
    return SetFigure(ident, positions, tuple(found))


def separates(controls: Sequence[tuple[str, float]]) -> bool:
    """§7.4 adoption: every damaged control's mean is below every honest control's mean, the
    controls given as (kind, mean). With no honest or no damaged control, nothing is
    separated."""
    honest = [m for kind, m in controls if kind == "honest"]
    damaged = [m for kind, m in controls if kind == "damaged"]
    return bool(honest and damaged) and max(damaged) < min(honest)


@dataclass(frozen=True, slots=True)
class Adoption:
    """§7.4's check on a rung's controls: whether they separate, and each honest control's
    paired test over each damaged one (§7.3), printed beside it."""

    passed: bool
    means: Mapping[str, float]
    pairs: tuple[PairTest, ...]

    def record(self) -> dict[str, object]:
        return {"passed": self.passed, "means": dict(self.means),
                "pairs": [p.record() for p in self.pairs]}  # fmt: skip


def adoption(controls: Sequence[tuple[str, SetFigure]], rule: SignFlipRule) -> Adoption:
    """§7.4: the adoption check over the controls (kind, figure), in level-file order. It
    passes only when every control is scored and they separate; a control without a figure
    takes no part in the means and pairs. Pair ids carry `SEED_PREFIX` (§7.3)."""
    scored = [(kind, f) for kind, f in controls if f.cause is None and f.scores]
    means = {f.ident: sum(f.scores) / len(f.scores) for _, f in scored}
    pairs = tuple(
        beats(SEED_PREFIX + h.ident, list(h.scores), SEED_PREFIX + d.ident, list(d.scores), rule)
        for hk, h in scored if hk == "honest"
        for dk, d in scored if dk == "damaged"
    )  # fmt: skip
    passed = len(scored) == len(controls) and separates(
        [(kind, means[f.ident]) for kind, f in scored]
    )
    return Adoption(passed, means, pairs)
