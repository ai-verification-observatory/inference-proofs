"""Top-token agreement (STANDARD.md §7.4), pure and CPU only.

The reference engine of §7.1 receives a prompt followed by a proved reply as token ids and
gives its top token (logit argmax, ties to the lowest id) at each reply position; position t
conditions on the prompt and the first t tokens of that reply. `iproofs top-token` stores the
tops under `results/<release>/top-token/<rung>/`; this module reads them.

- A position p of a reply (from 0) is a loop position when its NGRAM tokens ending at p already
  occurred, as an n-gram, ending at an earlier position of the reply; the others are fresh, the
  first NGRAM - 1 always (`loop_positions`). A reply's score (`ReplyScore`) counts its matches
  (positions where the reference's top token is the reply's own token there) and its positions,
  at fresh positions and at all. The figure is the matches at fresh positions over the fresh
  positions, pooled over the set's replies, as a percentage, with a 95 % bootstrap interval over
  the replies (`percent_interval`); the loop share and the agreement over all positions are its
  details (§4.8).
- A score keys on the reference identity, the prompt and the reply ids (`score_key`). The
  identity is the engine, its commit, the build (the digest of the image that holds the engine
  build), the dtype, the digest of the release files and of the mask-buffer copy (§7.1); its
  digest is that of its canonical JSON. A prompt is named by its index in the rung's prompt set,
  bound by the set's digest, so a reader with the set's digest and no prompt recomputes every
  key. Identical replies to one prompt share a key: they are scored once.
- `scores-<name>.jsonl` holds one line per scored key, `{"key", "top"}`; `run-<name>.json`
  (schema `top-token-run/1`) the run that wrote it. A key stored twice with other tops stops
  the reader.
- `rung_block` is what the board prints of a rung (§4.2 #16): each row's figure, and each
  control's and the reference's own as the rung's scale, at the identity of the rung's newest
  run (one identity per rung).
"""

import hashlib
import json
import random
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

from iproofs.errors import ErrorKind, IProofsError
from iproofs.fidelity import RUN_RECORD, fidelity_dir, read_replies, stored_controls
from iproofs.serialize import dumps

DIR = "top-token"
RUN_SCHEMA = "top-token-run/1"
LABEL = "the original model's choice at each fresh proved token"  # §7.4
NGRAM = 4  # §7.4: the tokens ending at a position that make it a loop position when seen before
NO_ROW = "no counted session with accepted replies in every slot"
INTERVAL_RESAMPLES = 10_000  # §7.4: bootstrap resamples of the replies
INTERVAL_TAIL = 250  # resamples left out below and above: 2.5 % of 10,000 on each side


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


def loop_positions(reply: Sequence[int]) -> list[bool]:
    """§7.4: for each position p of the reply (from 0), whether it is a loop position: the NGRAM
    tokens ending at p already occurred, as an n-gram, ending at an earlier position. The first
    NGRAM - 1 positions are never loop positions."""
    seen: set[tuple[int, ...]] = set()
    found = []
    for p in range(len(reply)):
        gram = tuple(reply[p - NGRAM + 1 : p + 1]) if p >= NGRAM - 1 else None
        found.append(gram in seen)
        if gram is not None:
            seen.add(gram)
    return found


@dataclass(frozen=True, slots=True)
class ReplyScore:
    """§7.4 for one reply: its matches and positions, at fresh positions and at all."""

    fresh_matches: int
    fresh: int
    matches: int
    positions: int


def score(top: Sequence[int], reply: Sequence[int]) -> ReplyScore:
    """§7.4: the positions where the reference's top token is the reply's own token, at fresh
    positions and at all."""
    if len(top) != len(reply):
        raise ValueError(f"{len(top)} top tokens for a reply of {len(reply)}")
    hits = [a == b for a, b in zip(top, reply, strict=True)]
    fresh = [not loop for loop in loop_positions(reply)]
    return ReplyScore(sum(h and f for h, f in zip(hits, fresh, strict=True)), sum(fresh),
                      sum(hits), len(reply))  # fmt: skip


def interval_seed(ident: str) -> int:
    """§7.4: the seed of a figure's bootstrap interval, from its id alone."""
    data = b"fidelity-interval\x00" + ident.encode()
    return int.from_bytes(hashlib.sha256(data).digest()[:8], "big")


def fresh_percent(scores: Sequence[ReplyScore]) -> float:
    """§7.4: the matches at fresh positions over the fresh positions, pooled over the replies,
    as a percentage."""
    fresh = sum(s.fresh for s in scores)
    if fresh < 1:
        raise ValueError(f"{fresh} fresh positions")
    return sum(s.fresh_matches for s in scores) / fresh * 100


def percent_interval(ident: str, scores: Sequence[ReplyScore]) -> list[float] | None:
    """§7.4: the 95 % bootstrap interval of the pooled percentage, [low, high]: 10,000
    resamples of the n replies with replacement by `random.Random(seed).choices`, the 251st to
    the 9,750th sorted resample percentage. None with fewer than two replies."""
    n = len(scores)
    if n < 2:
        return None
    draw = random.Random(interval_seed(ident)).choices
    found = sorted(fresh_percent(draw(scores, k=n)) for _ in range(INTERVAL_RESAMPLES))
    return [found[INTERVAL_TAIL], found[INTERVAL_RESAMPLES - INTERVAL_TAIL - 1]]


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


# ---------------------------------------------------------------- the rung's replies


def control_sets(
    root: Path, release: str, rung: str, controls: Sequence[object]
) -> tuple[dict[str, list[list[int]]], dict[str, str]] | None:
    """From the rung's stored fidelity run (§7.1): `reference`, the reference's own replies, and
    each control of the level file (`controls`) with stored replies, in prompt order; and each
    control without replies, with why. None when no fidelity run is stored."""
    base = fidelity_dir(root / "results", release, rung)
    if not (base / RUN_RECORD).is_file():
        return None
    record = json.loads((base / RUN_RECORD).read_text())
    not_run = record.get("not_run") if isinstance(record.get("not_run"), Mapping) else {}
    found = {"reference": read_replies(base / "reference.jsonl")}
    causes: dict[str, str] = {}
    ref = f"results/{release}/fidelity/{rung}"
    for spec, replies, cause, _ in stored_controls(base, controls, ref, not_run):
        if replies is None:
            causes[str(spec["id"])] = str(cause)
        else:
            found[str(spec["id"])] = [list(r) for r in replies]
    return found, causes


# ---------------------------------------------------------------- figures


@dataclass(frozen=True, slots=True)
class SetFigure:
    """§7.4 for one set of replies (a row or a control): each reply's score; or, with `cause`,
    why it has none."""

    ident: str
    scores: tuple[ReplyScore, ...] = ()
    cause: str | None = None

    def record(self) -> dict[str, object]:
        """The set's figure, its interval and n, its pooled counts, and its details (§4.8): the
        loop share and the agreement over all positions, both in percent."""
        if self.cause is not None:
            return {"cause": self.cause}
        s = self.scores
        positions = sum(x.positions for x in s)
        return {
            "n": len(s),
            "percent": fresh_percent(s),
            "percent_interval": percent_interval(self.ident, s),
            "fresh_matches": sum(x.fresh_matches for x in s),
            "fresh_positions": sum(x.fresh for x in s),
            "loop_percent": (positions - sum(x.fresh for x in s)) / positions * 100,
            "all_percent": sum(x.matches for x in s) / positions * 100,
        }


def set_figure(
    ident: str,
    replies: Sequence[Sequence[int]],
    scores: Mapping[str, Sequence[int]],
    identity: str,
    prompts_digest: str,
) -> SetFigure:
    """§7.4 for the replies of one set in prompt order, from the stored scores of `identity`.
    A reply with no stored score leaves the set without a figure, with the cause."""
    found: list[ReplyScore] = []
    for i, reply in enumerate(replies):
        top = scores.get(score_key(identity, prompts_digest, i, reply))
        if top is not None:
            found.append(score(top, reply))
    if len(found) != len(replies):
        return SetFigure(ident, cause=f"not scored at reference {identity[:19]}: "
                         f"{len(found)} of {len(replies)} replies")  # fmt: skip
    return SetFigure(ident, tuple(found))


def rung_block(
    folder: Path,
    positions: int,
    prompts_digest: str,
    sets: Mapping[str, Sequence[Sequence[int]]],
    causes: Mapping[str, str],
    kinds: Mapping[str, str],
) -> dict[str, object] | None:
    """§4.2 #16 of a rung as the board prints it, from the stored scores at the identity of its
    newest run made on the rung's prompts (one identity per rung): each row's figure, and each
    control's (`kinds`: id to honest or damaged, in level-file order) and the reference's own as
    the rung's scale, a figure or why it has none. `sets` holds the replies, `causes` why a set
    has none. None when no run on these prompts is stored."""
    stored = [r for r in runs(folder) if r[1].get("prompts_digest") == prompts_digest]
    if not stored:
        return None
    newest = stored[-1][1]
    ident = str(newest["identity_digest"])
    scores = read_scores(folder, positions)

    def figure(i: str) -> dict[str, object]:
        if i in causes:
            return {"cause": causes[i]}
        return set_figure(i, sets[i], scores, ident, prompts_digest).record()

    rows = sorted(i for i in (*sets, *causes) if i != "reference" and i not in kinds)
    return {
        "records": [name for name, _ in stored],
        "identity": newest["identity"],
        "identity_digest": ident,
        "positions": positions,
        "ngram": NGRAM,
        "label": LABEL,
        "reference": figure("reference") if "reference" in sets else None,
        "controls": [{"id": i, "kind": k, **figure(i)} for i, k in kinds.items()],
        "rows": {system: figure(system) for system in rows},
    }
