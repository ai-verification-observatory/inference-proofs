"""The FIDELITY check of a rung (STANDARD.md §7.1 to §7.3) and the steps of §8.4, CPU only.

`iproofs fidelity run` stores the reference's and the controls' greedy replies and llama.cpp's
KL logs under `results/<release>/fidelity/<rung>/` (systems/ref-fidelity). `rung_bar` reads
those records and `row_fidelity` scores a row's counted sessions against them, every time, in
memory: nothing derived from them is stored, so a change of the counted sessions changes the
state with no record rewritten (§12).

- §7.2: a reply's score is its matched prefix, the number of leading tokens equal to the
  reference reply (0 to 512).
- §7.3: "A scores above B" is a paired one-sided sign-flip test on the per-prompt score
  differences A - B, statistic the mean difference, p < alpha. The p-value convention:
  p = #{sign vectors s : sum(s_i d_i) >= sum(d_i)} / #{sign vectors counted}, ties counted as
  at least as extreme. With n <= `exact_up_to` every one of the 2^n sign vectors is counted
  (the count is computed by a subset-sum recursion, which gives the same integer as listing
  them); the observed vector is one of them, so p >= 2^-n. Above, `resamples` sign vectors are
  drawn and p = (1 + hits) / (1 + resamples), the observed vector counted once, so p is never
  0. A draw makes one `random.Random(seed).random()` call per difference, in prompt order;
  r < 0.5 flips that difference's sign. Only `.random()` is called, as in `corpus_window_v1`,
  whose sequence CPython guarantees for a given seed. The seed of a pair is `pair_seed`.
  The mean and the sum order sign vectors the same way (n is fixed), so the test counts on
  integer sums and no float rounding decides a tie.
- §7.3: the bar is the damaged control with the highest mean score among those every honest
  control that ran scores above; a tie on the mean goes to the control listed first in the
  level file. No honest control ran, or no damaged control qualifies: no bar. A row is `held`
  when it scores above the bar, `failed` when the bar scores above it, else `undecided`, cause
  `not resolved` (also with no bar).
- §8.4: T_green is the midpoint of the reference rerun's and Q8_0's mean scores, T_upper of
  Q8_0's and Q4_K_M's. A row is shown above a threshold T = (S_a + S_b) / (2n), S the two
  controls' score sums over the n prompts, when the paired test on the per-prompt differences
  d_i = 2 s_i - (a_i + b_i) gives p < alpha, a_i and b_i the two controls' scores on prompt i:
  the row's score against the two controls' midpoint on the same prompt, doubled so the
  differences stay integers (exact count, no float rounding). The mean of d is
  2 (mean(s) - T), so the statistic is the row's distance to T; pairing by prompt removes the
  prompt-to-prompt spread the row and the controls share. Seeds:
  `pair_seed(randomness, system, "T_green" or "T_upper")`.
- §4.8: each control's KL figure is a `quantity/1` value in nats per token, measured by
  llama.cpp (`Mean    KLD:` of `llama-perplexity --kl-divergence`), never gating.
"""

import dataclasses
import hashlib
import json
import math
import random
import re
from bisect import bisect_right
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from iproofs.errors import ErrorKind, IProofsError
from iproofs.level import beacon_file, constants_match
from iproofs.quantity import Unit

KL_UNIT = Unit.NAT_PER_TOKEN.value  # §4.8: mean KL divergence per token, in nats
KL_NOTE = "measured by llama.cpp on the control's own file over the rung's KL windows"
NOT_RESOLVED = "not resolved"
NOT_RUN = "not run"
RUN_RECORD = "fidelity-run.json"
# The constants a fidelity record used and must share with the level to count (§3.1)
FIDELITY_CONSTANTS = ("request", "prompts", "fidelity")
# llama.cpp tools/perplexity/perplexity.cpp L1926 at cd959bae: `Mean    KLD: %10.6lf ± %10.6lf`
_KLD = re.compile(r"^Mean\s+KLD:\s+([-+0-9.eE]+|nan|inf)\s+±", re.M)

State = Literal["held", "failed", "undecided"]


def matched_prefix(reply: Sequence[int], reference: Sequence[int]) -> int:
    """§7.2: the number of leading tokens of `reply` equal to `reference`."""
    n = 0
    for a, b in zip(reply, reference, strict=False):
        if a != b:
            break
        n += 1
    return n


def _exact_count(diffs: Sequence[int]) -> int:
    """The number of sign vectors s in {-1, +1}^n with sum(s_i d_i) >= sum(d_i). With a_i = |d_i|
    and A = sum a_i, each vector gives A - 2 S, S the sum of a_i over the positions whose signed
    term is negative; each vector is one subset of positions, so the count is the number of
    subsets with S <= (A - observed) / 2 (a zero difference has two vectors, both counted)."""
    limit = -sum(d for d in diffs if d < 0)
    if limit == 0:  # already at the maximum: only zero differences may flip
        return 1 << sum(d == 0 for d in diffs)
    if not any(d > 0 for d in diffs):  # already at the minimum: every vector counts
        return 1 << len(diffs)
    # Flipping a subset of the observed signs subtracts twice its sum. Count pairs of
    # half-subsets whose sums add to at most zero, including distinct subsets tied at zero.
    if len(diffs) <= 20 and limit > len(diffs):  # at most 1,024 sums per half

        def sums(values: Sequence[int]) -> list[int]:
            found = [0]
            for value in values:
                found += [s + value for s in found]
            return found

        mid = len(diffs) // 2
        right = sorted(sums(diffs[mid:]))
        return sum(bisect_right(right, -s) for s in sums(diffs[:mid]))

    # For a rule requesting larger exact samples, bound storage by the score range.
    counts = [0] * (limit + 1)
    counts[0] = 1
    for a in map(abs, diffs):
        for s in range(limit, a - 1, -1):
            counts[s] += counts[s - a]
    return sum(counts)


def sign_flip_p(diffs: Sequence[int], *, exact_up_to: int, resamples: int, seed: int) -> float:
    """§7.3: the one-sided p-value of a mean difference above 0 (module docstring for the
    convention). `diffs` are integer score differences, one per prompt. No difference: 1.0."""
    n = len(diffs)
    if n == 0:
        return 1.0
    if n <= exact_up_to:
        return _exact_count(diffs) / (1 << n)
    if resamples < 1:
        raise ValueError("a Monte Carlo test needs at least one resample")
    return _resampled_p(tuple(diffs), resamples, seed)


@lru_cache(maxsize=256)
def _resampled_p(diffs: tuple[int, ...], resamples: int, seed: int) -> float:
    """Scoring and checking the same complete inputs share one deterministic draw sequence."""
    if max(diffs) <= 0:
        # The observed sum is the minimum, so all draws (including ties) count.
        return 1.0
    observed = sum(diffs)
    rand = random.Random(seed).random
    hits = 0
    for _ in range(resamples):
        t = 0
        for d in diffs:
            t += -d if rand() < 0.5 else d
        if t >= observed:
            hits += 1
    return (1 + hits) / (1 + resamples)


def pair_seed(randomness_hex: str, a_id: str, b_id: str) -> int:
    """§7.3: the seed of the test "a scores above b": the first 8 bytes, big-endian, of
    sha256(randomness || 0x00 || utf8(a) || 0x00 || utf8(b)), randomness the beacon round's 32
    bytes."""
    if not re.fullmatch(r"[0-9a-f]{64}", randomness_hex):
        raise ValueError("the beacon randomness is 32 bytes, 64 lowercase hex digits")
    data = bytes.fromhex(randomness_hex) + b"\x00" + a_id.encode() + b"\x00" + b_id.encode()
    return int.from_bytes(hashlib.sha256(data).digest()[:8], "big")


@dataclass(frozen=True, slots=True)
class SignFlipRule:
    """The level's `fidelity` constants and the beacon randomness that seeds the tests."""

    alpha: float
    exact_up_to: int
    resamples: int
    randomness_hex: str


@dataclass(frozen=True, slots=True)
class PairTest:
    """One test "a beats b" on paired scores."""

    a: str
    b: str
    n: int
    p: float
    method: Literal["exact", "monte-carlo"]
    seed: int | None  # None for an exact count, which draws nothing

    def beats(self, alpha: float) -> bool:
        return self.p < alpha

    def record(self) -> dict[str, object]:
        return {
            "a": self.a,
            "b": self.b,
            "n": self.n,
            "p": self.p,
            "method": self.method,
            "seed": None if self.seed is None else f"0x{self.seed:016x}",
        }


def beats(
    a_id: str, a_scores: Sequence[int], b_id: str, b_scores: Sequence[int], rule: SignFlipRule
) -> PairTest:
    """§7.3: the paired test of A over B on the same prompts, in the same order."""
    if len(a_scores) != len(b_scores):
        raise ValueError(f"{a_id} has {len(a_scores)} scores, {b_id} {len(b_scores)}")
    diffs = [a - b for a, b in zip(a_scores, b_scores, strict=True)]
    exact = len(diffs) <= rule.exact_up_to
    seed = None if exact else pair_seed(rule.randomness_hex, a_id, b_id)
    p = sign_flip_p(diffs, exact_up_to=rule.exact_up_to, resamples=rule.resamples, seed=seed or 0)
    return PairTest(a_id, b_id, len(diffs), p, "exact" if exact else "monte-carlo", seed)


def mean(scores: Sequence[int]) -> float | None:
    return sum(scores) / len(scores) if scores else None


@dataclass(frozen=True, slots=True)
class ControlResult:
    """One control of §7.1 as run: its scores against the reference, or why it has none."""

    id: str
    kind: Literal["honest", "damaged"]
    recipe: str
    status: Literal["ok", "failed"]
    scores: tuple[int, ...] = ()
    cause: str | None = None
    kl: Mapping[str, object] | None = None

    @property
    def mean_prefix(self) -> float | None:
        return mean(self.scores) if self.status == "ok" else None

    def record(self) -> dict[str, object]:
        return {
            "id": self.id,
            "kind": self.kind,
            "recipe": self.recipe,
            "status": self.status,
            "cause": self.cause,
            "scores": list(self.scores),
            "mean_prefix": self.mean_prefix,
            "kl": dict(self.kl) if self.kl else None,
        }


@dataclass(frozen=True, slots=True)
class Bar:
    control: str
    mean_prefix: float
    scores: tuple[int, ...]

    def record(self) -> dict[str, object]:
        return {"control": self.control, "mean_prefix": self.mean_prefix}


def choose_bar(
    controls: Sequence[ControlResult], rule: SignFlipRule
) -> tuple[Bar | None, list[PairTest]]:
    """§7.3: the bar and every test run to choose it (each honest control against each damaged
    control, in level-file order). Failed controls take no part."""
    honest = [c for c in controls if c.kind == "honest" and c.status == "ok"]
    damaged = [c for c in controls if c.kind == "damaged" and c.status == "ok"]
    tests: list[PairTest] = []
    qualifying: list[ControlResult] = []
    for d in damaged:
        results = [beats(h.id, h.scores, d.id, d.scores, rule) for h in honest]
        tests += results
        if honest and all(t.beats(rule.alpha) for t in results):
            qualifying.append(d)
    if not qualifying:
        return None, tests
    best = qualifying[0]
    for c in qualifying[1:]:  # strictly higher only: a tie stays with the earlier control
        if (c.mean_prefix or 0.0) > (best.mean_prefix or 0.0):
            best = c
    assert best.mean_prefix is not None
    return Bar(best.id, best.mean_prefix, best.scores), tests


@dataclass(frozen=True, slots=True)
class Threshold:
    """One step threshold (§8.4): the two controls it is the midpoint of, their score
    sums a_i + b_i on each of the `n` prompts, in prompt order, or the cause it has none."""

    name: str  # T_green or T_upper
    controls: tuple[str, ...]
    n: int
    sums: tuple[int, ...] | None
    cause: str | None

    @property
    def total(self) -> int | None:
        """S_a + S_b over the n prompts."""
        return None if self.sums is None else sum(self.sums)

    @property
    def value(self) -> float | None:
        return None if self.sums is None else sum(self.sums) / (2 * self.n)

    def record(self) -> dict[str, object]:
        return {"controls": list(self.controls), "value": self.value, "cause": self.cause}


def _honest(
    controls: Sequence[tuple[Mapping[str, object], ControlResult]],
    recipe: str,
    type_: str | None,
) -> ControlResult | None:
    """The first honest control of the level file with this recipe (and quantization type)."""
    for spec, result in controls:
        if spec.get("kind") == "honest" and spec.get("recipe") == recipe and (
                type_ is None or spec.get("type") == type_):  # fmt: skip
            return result
    return None


def _threshold(name: str, named: Sequence[tuple[ControlResult | None, str]], n: int) -> Threshold:
    ids = tuple(c.id for c, _ in named if c is not None)
    cause = None
    for found, label in named:  # the first control, in order, that cannot give a mean
        if found is None:
            cause = f"no {label} control on this rung"
        elif found.status != "ok":
            cause = f"{found.id} failed"
        elif len(found.scores) != n:
            cause = f"{found.id} has {len(found.scores)} scores for {n} prompts"
        if cause:
            break
    if cause is not None:
        return Threshold(name, ids, n, None, cause)
    a, b = (c.scores for c, _ in named if c is not None)
    return Threshold(name, ids, n, tuple(x + y for x, y in zip(a, b, strict=True)), None)


def thresholds(
    controls: Sequence[tuple[Mapping[str, object], ControlResult]], n: int
) -> dict[str, Threshold]:
    """T_green and T_upper from the level file's honest controls (`controls` pairs each spec
    with its result): rerun = recipe rerun, Q8_0 and Q4_K_M = recipe quantize of that type."""
    rerun = _honest(controls, "rerun", None)
    q8 = _honest(controls, "quantize", "Q8_0")
    q4 = _honest(controls, "quantize", "Q4_K_M")
    return {
        "green": _threshold("T_green", ((rerun, "rerun"), (q8, "Q8_0")), n),
        "upper": _threshold("T_upper", ((q8, "Q8_0"), (q4, "Q4_K_M")), n),
    }


def step_diffs(scores: Sequence[int], sums: Sequence[int]) -> list[int]:
    """§8.4: the paired differences d_i = 2 s_i - (a_i + b_i) of the row's score on prompt
    i against the midpoint of the two controls' scores on that prompt, doubled to stay integers."""
    if len(scores) != len(sums):
        raise ValueError(f"{len(scores)} scores for {len(sums)} control sums")
    return [2 * s - c for s, c in zip(scores, sums, strict=True)]


@dataclass(frozen=True, slots=True)
class StepTest:
    """The §7.3 paired test "the row is shown above the threshold" on d_i = 2 s_i - (a_i + b_i)."""

    threshold: str
    value: float
    n: int
    p: float
    method: Literal["exact", "monte-carlo"]
    seed: int | None

    def record(self) -> dict[str, object]:
        return {
            "threshold": self.threshold,
            "value": self.value,
            "n": self.n,
            "p": self.p,
            "method": self.method,
            "seed": None if self.seed is None else f"0x{self.seed:016x}",
        }


def step_tests(
    system: str,
    scores: Sequence[int],
    steps: Mapping[str, Threshold],
    rule: SignFlipRule,
) -> dict[str, StepTest | None]:
    """The row's test over each threshold; None where the threshold has no value."""
    out: dict[str, StepTest | None] = {}
    for key, t in steps.items():
        n = len(scores)
        value = t.value
        if t.sums is None or value is None or n != t.n:
            out[key] = None
            continue
        diffs = step_diffs(scores, t.sums)
        exact = n <= rule.exact_up_to
        seed = None if exact else pair_seed(rule.randomness_hex, system, t.name)
        p = sign_flip_p(diffs, exact_up_to=rule.exact_up_to, resamples=rule.resamples,
                        seed=seed or 0)  # fmt: skip
        out[key] = StepTest(t.name, value, n, p, "exact" if exact else "monte-carlo", seed)
    return out


@dataclass(frozen=True, slots=True)
class RowResult:
    system: str
    state: State
    cause: str | None
    scores: tuple[int, ...] = ()
    p_above_bar: float | None = None
    p_below_bar: float | None = None
    tests: tuple[PairTest, ...] = field(default=())
    step_tests: Mapping[str, StepTest | None] | None = None  # None: the row has no scores

    @property
    def mean_prefix(self) -> float | None:
        return mean(self.scores)

    def record(self) -> dict[str, object]:
        return {
            "scores": list(self.scores),
            "mean_prefix": self.mean_prefix,
            "p_above_bar": self.p_above_bar,
            "p_below_bar": self.p_below_bar,
            "state": self.state,
            "cause": self.cause,
            "tests": [t.record() for t in self.tests],
            "step_tests": None if self.step_tests is None else {
                k: None if t is None else t.record() for k, t in self.step_tests.items()},
        }  # fmt: skip


def score_row(
    system: str,
    replies: Sequence[Sequence[int]] | None,
    reference: Sequence[Sequence[int]],
    bar: Bar | None,
    rule: SignFlipRule,
    *,
    missing_cause: str = NOT_RUN,
) -> RowResult:
    """§7.3: the row's state from its replies (prompt order, one per reference reply). No
    replies (sessions missing): `undecided` with `missing_cause`. No bar: `undecided`, `not
    resolved`."""
    if replies is None:
        return RowResult(system, "undecided", missing_cause)
    if len(replies) != len(reference):
        raise ValueError(f"{system}: {len(replies)} replies for {len(reference)} prompts")
    scores = tuple(matched_prefix(r, ref) for r, ref in zip(replies, reference, strict=True))
    if bar is None:
        return RowResult(system, "undecided", NOT_RESOLVED, scores)
    above = beats(system, scores, bar.control, bar.scores, rule)
    below = beats(bar.control, bar.scores, system, scores, rule)
    state: State = "undecided"
    cause: str | None = NOT_RESOLVED
    if above.beats(rule.alpha):
        state, cause = "held", None
    elif below.beats(rule.alpha):
        state, cause = "failed", None
    return RowResult(system, state, cause, scores, above.p, below.p, (above, below))


def score_control(
    spec: Mapping[str, object],
    replies: Sequence[Sequence[int]] | None,
    reference: Sequence[Sequence[int]],
    *,
    cause: str | None = None,
    kl: Mapping[str, object] | None = None,
) -> ControlResult:
    """A control of the level file (`id`, `kind`, `recipe`) with its replies, or failed with
    `cause` when it has none or not one per prompt."""
    kind = str(spec["kind"])
    if kind not in ("honest", "damaged"):
        raise ValueError(f"control {spec['id']}: kind {kind!r}")
    ident, recipe = str(spec["id"]), str(spec["recipe"])
    honest_or_damaged: Literal["honest", "damaged"] = "honest" if kind == "honest" else "damaged"
    if replies is None or len(replies) != len(reference):
        why = cause or (
            "no replies" if replies is None else f"{len(replies)} replies for {len(reference)}"
        )
        return ControlResult(ident, honest_or_damaged, recipe, "failed", cause=why, kl=kl)
    scores = tuple(matched_prefix(r, ref) for r, ref in zip(replies, reference, strict=True))
    return ControlResult(ident, honest_or_damaged, recipe, "ok", scores, kl=kl)


def parse_kl(log_text: str) -> float | None:
    """The mean KL divergence llama-perplexity printed, or None when the log has none."""
    found = _KLD.findall(log_text)
    if not found:
        return None
    try:
        value = float(found[-1])
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def kl_quantity(value: float, source_ref: str) -> dict[str, object]:
    """§4.8: a KL figure as a labelled quantity (AGENTS.md rule 2). llama.cpp measured it in
    the reference image (`source.kind` adapter, the log as its reference); it has no timing
    scope."""
    return {
        "value": value,
        "unit": KL_UNIT,
        "scope": None,
        "grade": "measured",
        "source": {"kind": "adapter", "ref": source_ref},
        "null_reason": None,
        "note": KL_NOTE,
    }


def session_replies(run: Mapping[str, object]) -> list[list[int]] | None:
    """§7.2: a counted session's replies by request index, from its `run.json` as the runner
    stores it: the claimed outputs of the proofs of each request, joined in record order
    (§6.1 REPLY), every proof accepted. None when a request has no proof or a proof
    that was not accepted: such a session is not complete (§5.1)."""
    proofs = run.get("proofs")
    if not isinstance(proofs, list) or not proofs:
        return None
    by_request: dict[int, list[int]] = {}
    for proof in proofs:
        if not isinstance(proof, Mapping) or proof.get("verdict") != "accept":
            return None
        index, claimed = proof.get("request_index"), proof.get("claimed_output")
        if not isinstance(index, int) or not isinstance(claimed, list):
            return None
        by_request.setdefault(index, []).extend(int(t) for t in claimed)
    if set(by_request) != set(range(len(by_request))):
        return None
    return [by_request[i] for i in range(len(by_request))]


def row_replies(
    sessions: Mapping[int, Sequence[Sequence[int]]], slots: int, per_session: int
) -> list[list[int]] | None:
    """The row's replies in prompt order: slot k answers prompts [(k-1) N, k N) (§2).
    None unless every slot has a session of exactly N replies."""
    out: list[list[int]] = []
    for k in range(1, slots + 1):
        replies = sessions.get(k)
        if replies is None or len(replies) != per_session:
            return None
        out += [list(r) for r in replies]
    return out


# ---------------------------------------------------------------- the rung, in memory

# A control of the level file with its stored replies, or the cause it has none, and its KL
StoredControl = tuple[
    Mapping[str, object], Sequence[Sequence[int]] | None, str | None, Mapping[str, object] | None
]


@dataclass(frozen=True, slots=True)
class RungFidelity:
    """A rung's controls scored against its reference, the bar they give and the two step
    thresholds (§7.3, §8.4): what every row of the rung is scored against."""

    rule: SignFlipRule
    reference: tuple[tuple[int, ...], ...]
    controls: tuple[tuple[Mapping[str, object], ControlResult], ...]
    bar: Bar | None
    bar_tests: tuple[PairTest, ...]
    steps: Mapping[str, Threshold]
    engine: Mapping[str, object]

    @classmethod
    def score(
        cls,
        rule: SignFlipRule,
        reference: Sequence[Sequence[int]],
        controls: Sequence[StoredControl],
        engine: Mapping[str, object],
    ) -> "RungFidelity":
        """`controls` in level-file order."""
        scored = [(spec, score_control(spec, replies, reference, cause=cause, kl=kl))
                  for spec, replies, cause, kl in controls]  # fmt: skip
        bar, tests = choose_bar([c for _, c in scored], rule)
        return cls(rule, tuple(tuple(r) for r in reference), tuple(scored), bar, tuple(tests),
                   thresholds(scored, len(reference)), dict(engine))  # fmt: skip

    def row(
        self, system: str, replies: Sequence[Sequence[int]] | None, missing_cause: str = NOT_RUN
    ) -> RowResult:
        """The row's state and, when it has scores, its test over each step threshold."""
        found = score_row(system, replies, self.reference, self.bar, self.rule,
                          missing_cause=missing_cause)  # fmt: skip
        if not found.scores:
            return found
        return dataclasses.replace(
            found, step_tests=step_tests(system, found.scores, self.steps, self.rule)
        )

    def document(self, rows: Sequence[RowResult]) -> dict[str, object]:
        """The rung's result as the Fidelity petal reads it (`iproofs.glyph.faithful_model`):
        the test, the steps, the controls, the bar and each row."""
        return {
            "n": len(self.reference),
            "engine": dict(self.engine),
            "test": {
                "score": "matched_prefix",
                "test": "paired-sign-flip",
                "alpha": self.rule.alpha,
                "exact_up_to": self.rule.exact_up_to,
                "resamples": self.rule.resamples,
            },
            "steps": {"green": self.steps["green"].record(), "upper": self.steps["upper"].record()},
            "controls": [c.record() for _, c in self.controls],
            "bar_tests": [t.record() for t in self.bar_tests],
            "bar": self.bar.record() if self.bar else None,
            "rows": {r.system: r.record() for r in sorted(rows, key=lambda r: r.system)},
        }


def build_fidelity(
    rule: SignFlipRule,
    reference: Sequence[Sequence[int]],
    controls: Sequence[StoredControl],
    rows: Mapping[str, Sequence[Sequence[int]] | None],
    *,
    engine: Mapping[str, object],
    missing_cause: Mapping[str, str] | None = None,
) -> dict[str, object]:
    """§7.2, §7.3 and §8.4 for one rung: `controls` are (level-file spec, replies or None, cause
    or None, KL quantity or None) in level-file order; `rows` the rows' replies in prompt order
    (None for a row without its counted sessions). Returns `RungFidelity.document`."""
    rung = RungFidelity.score(rule, reference, controls, engine)
    return rung.document([rung.row(system, replies, (missing_cause or {}).get(system, NOT_RUN))
                          for system, replies in rows.items()])  # fmt: skip


# ---------------------------------------------------------------- the rung, from its records


def fidelity_dir(results: Path, release: str, rung: str) -> Path:
    """Where `iproofs fidelity run` stores a rung's records."""
    return results / release / "fidelity" / rung


def read_replies(path: Path) -> list[list[int]]:
    """A JSON-lines file of token-id lists, one per line."""
    if not path.is_file():
        raise IProofsError(ErrorKind.CONFIG, f"no {path}")
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    if not all(isinstance(r, list) and all(isinstance(t, int) for t in r) for r in rows):
        raise IProofsError(ErrorKind.CONFIG, f"{path}: not one token-id list per line")
    return rows


def _at(node: object, name: str) -> Any:
    """A field of the level model or of its tree read from `levels/<id>.yaml`."""
    return node.get(name) if isinstance(node, Mapping) else getattr(node, name, None)


def stored_kl(base: Path, ref: str, ident: str) -> dict[str, object] | None:
    """§4.8: the KL figure of `kl/<ident>.log`, or None when llama-perplexity printed none."""
    log = base / "kl" / f"{ident}.log"
    value = parse_kl(log.read_text()) if log.is_file() else None
    return kl_quantity(value, f"{ref}/kl/{ident}.log#Mean KLD") if value is not None else None


def stored_controls(
    base: Path, controls: Sequence[object], ref: str, not_run: Mapping[str, object]
) -> list[StoredControl]:
    """Each control of the level file (`controls`, model or tree) with its stored replies, or
    the cause it has none. A control a part ran (§7.1, `status-<part>.json`) takes the part's
    outcome; `not_run` is the main run record's list of the controls it left out, with why."""
    status_path = base / "status.json"
    status = json.loads(status_path.read_text()) if status_path.is_file() else {}
    by_id: dict[str, dict[str, object]] = dict(status.get("controls", {}))
    skipped = {str(k): str(v) for k, v in not_run.items()}
    for part in sorted(base.glob("status-*.json")):
        for cid, st in json.loads(part.read_text()).get("controls", {}).items():
            if cid in skipped or cid not in by_id:
                by_id[cid] = st
                skipped.pop(cid, None)
    out: list[StoredControl] = []
    for c in controls:
        ident = str(_at(c, "id"))
        spec: dict[str, object] = {
            "id": ident,
            "kind": _at(c, "kind"),
            "recipe": _at(c, "recipe"),
            "type": _at(c, "type"),
        }  # the steps name Q8_0, Q4_K_M by type
        st = by_id.get(ident)
        replies_file = base / "replies" / f"{ident}.jsonl"
        if st is not None and st.get("status") == "ok" and replies_file.is_file():
            out.append((spec, read_replies(replies_file), None, stored_kl(base, ref, ident)))
            continue
        cause = skipped.get(ident) or (str(st.get("cause")) if st else None)
        out.append((spec, None, cause or "not run: the image recorded no outcome for it", None))
    return out


@dataclass(frozen=True, slots=True)
class StoredFidelity:
    """A rung's fidelity as its stored records give it: `fidelity` is None, with `cause`, when
    they give none. `evidence` names the records read, `runs` each run record's part and
    engine (§7.1: the reference engine's batching is printed with the rung)."""

    fidelity: RungFidelity | None
    cause: str | None
    evidence: tuple[str, ...]
    runs: tuple[Mapping[str, object], ...]
    slots: int
    per_session: int


def _randomness(root: Path, level_id: str) -> str:
    """The beacon round's randomness, which seeds every Monte Carlo test (§7.3)."""
    path = beacon_file(root, level_id)
    found = json.loads(path.read_text()).get("randomness") if path.is_file() else None
    if not isinstance(found, str):
        raise IProofsError(ErrorKind.CONFIG, f"no beacon randomness in {path}: it seeds the "
                           "fidelity tests (STANDARD.md §7.3)")  # fmt: skip
    return found


def level_rule(root: Path, level: object) -> SignFlipRule:
    """§7.3: the level's test constants and the beacon randomness that seeds them."""
    fid = _at(level, "fidelity")
    return SignFlipRule(
        float(_at(fid, "alpha")),
        int(_at(fid, "exact_up_to")),
        int(_at(fid, "resamples")),
        _randomness(root, str(_at(level, "id"))),
    )


def rung_bar(root: Path, release: str, level: object, rung_id: str) -> StoredFidelity:
    """The rung's controls, bar and steps from `results/<release>/fidelity/<rung>/`: the run
    records (`fidelity-run.json`, then each part's), the reference replies, each control's
    replies and KL log. A record counts while the constants it used are the level's (§3.1); a
    part made from other prompts than the main record stops the reading."""
    rung = next((r for r in _at(level, "rungs") or () if _at(r, "id") == rung_id), None)
    if rung is None:
        raise IProofsError(ErrorKind.CONFIG, f"level {_at(level, 'id')} has no rung {rung_id!r}")
    slots = int(_at(_at(level, "sessions"), "slots"))
    per_session = int(_at(rung, "requests_per_session"))
    base = fidelity_dir(root / "results", release, rung_id)
    ref = f"results/{release}/fidelity/{rung_id}"

    def none(cause: str, evidence: Sequence[str] = ()) -> StoredFidelity:
        return StoredFidelity(None, cause, tuple(evidence), (), slots, per_session)

    paths = [base / RUN_RECORD, *sorted(base.glob("fidelity-run-*.json"))]
    if not paths[0].is_file():
        return none("no fidelity run stored for the rung")
    records = [json.loads(p.read_text()) for p in paths]
    evidence = [f"{ref}/{p.name}" for p in paths]
    for path, record in zip(paths, records, strict=True):
        other = constants_match(root, level, rung_id, record.get("level"), FIDELITY_CONSTANTS)
        if other:
            return none(f"{path.name} used other level constants ({', '.join(other)})", evidence)
        if record.get("prompts_digest") != records[0].get("prompts_digest"):
            raise IProofsError(ErrorKind.INTEGRITY, f"{path}: other prompts than {RUN_RECORD}")
    runs = tuple({"record": f"{ref}/{p.name}", "part": r.get("part"),
                  "engine": _at(r.get("engine"), "tool"), "slots": r.get("slots")}
                 for p, r in zip(paths, records, strict=True))  # fmt: skip
    if not (base / "reference.jsonl").is_file():
        return none("the fidelity run stored no reference replies", evidence)
    reference = read_replies(base / "reference.jsonl")
    if len(reference) != slots * per_session:
        raise IProofsError(ErrorKind.INTEGRITY, f"{ref}/reference.jsonl: {len(reference)} "
                           f"replies for {slots * per_session} prompts")  # fmt: skip
    rule = level_rule(root, level)
    not_run = records[0].get("not_run")
    controls = stored_controls(base, _at(rung, "controls") or (), ref,
                               not_run if isinstance(not_run, Mapping) else {})  # fmt: skip
    engine = records[0].get("engine") or {}
    scored = RungFidelity.score(
        rule, reference, controls, {k: engine.get(k) for k in ("tool", "repo", "commit", "image")}
    )
    return StoredFidelity(scored, None, (*evidence, f"{ref}/reference.jsonl"), runs, slots,
                          per_session)  # fmt: skip


def row_fidelity(
    stored: StoredFidelity, system: str, counted: Mapping[int, Mapping[str, object]]
) -> RowResult:
    """§6.1 FIDELITY, §7.2: the row's result from the claimed replies of its counted sessions
    (`counted`: slot to its `run.json`), `not run` without a fidelity result for the rung or
    without a session of N accepted replies in every slot."""
    if stored.fidelity is None:
        return RowResult(system, "undecided", NOT_RUN)
    by_slot = {}
    for slot, run in counted.items():
        found = session_replies(run)
        if found is not None:
            by_slot[slot] = found
    return stored.fidelity.row(system, row_replies(by_slot, stored.slots, stored.per_session))
