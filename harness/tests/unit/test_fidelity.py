"""STANDARD.md §7.2, §7.3 and §8.4: matched leading tokens, the sign-flip test, the bar on
top-token agreement, the row states and the step tests, from hand-built replies and scores and
from the stored fidelity runs."""

import hashlib
import itertools
import json
from fractions import Fraction
from pathlib import Path

import pytest

from iproofs.fidelity import (
    NOT_RESOLVED,
    NOT_RUN,
    Bar,
    ControlResult,
    NoBar,
    RungFidelity,
    SignFlipRule,
    StoredControl,
    Threshold,
    beats,
    build_fidelity,
    choose_bar,
    integer_diffs,
    kl_quantity,
    matched_prefix,
    pair_seed,
    parse_kl,
    row_replies,
    rung_bar,
    score_control,
    session_replies,
    sign_flip_p,
    step_tests,
    stored_controls,
    thresholds,
)
from iproofs.level import load_level
from iproofs.top_token import RungScores, score_key

ROOT = Path(__file__).resolve().parents[3]
RANDOMNESS = "ab" * 32
RULE = SignFlipRule(alpha=0.05, exact_up_to=20, resamples=2000, randomness_hex=RANDOMNESS)
N = 15
REFERENCE = [[1000 * i + j for j in range(512)] for i in range(N)]


def replies(prefixes: list[int]) -> list[list[int]]:
    """Replies whose matched prefix against REFERENCE is each of `prefixes`."""
    return [ref[:k] + [-1 - t for t in ref[k:]] for ref, k in zip(REFERENCE, prefixes, strict=True)]


IDENTITY = "sha256:" + "1" * 64
PROMPTS = "sha256:" + "2" * 64


class Tops:
    """Top-token scores built by hand (§7.4): `add` gives a set's replies, each of 512 distinct
    tokens (every position fresh), with the reference's top token equal to the reply's on its
    first k positions and another token after, so the reply's agreement is k / 512."""

    def __init__(self) -> None:
        self.scores: dict[str, tuple[int, ...]] = {}
        self.sets = 0

    def add(self, agree: list[int]) -> list[list[int]]:
        self.sets += 1
        out = []
        for i, k in enumerate(agree):
            reply = [10**7 * self.sets + 1000 * i + j for j in range(512)]
            top = tuple(t if j < k else t + 1 for j, t in enumerate(reply))
            self.scores[score_key(IDENTITY, PROMPTS, i, reply)] = top
            out.append(reply)
        return out

    def rung(self) -> RungScores:
        return RungScores(("run-1.json",), {}, IDENTITY, PROMPTS, 512, self.scores)


def test_matched_prefix() -> None:
    assert matched_prefix([1, 2, 3, 4], [1, 2, 9, 4]) == 2
    assert matched_prefix([7, 2], [1, 2]) == 0
    assert matched_prefix(list(range(512)), list(range(512))) == 512
    assert matched_prefix([1, 2], [1, 2, 3]) == 2
    assert [
        matched_prefix(r, ref)
        for r, ref in zip(replies([0, 5, 512] + [9] * 12), REFERENCE, strict=True)
    ][:3] == [0, 5, 512]


def test_exact_p_hand_counted() -> None:
    """diffs (3, 1, -2, 0), observed sum 2. The 8 sums of +-3 +-1 +-2 are 6, 2, 4, 0, 0, -4,
    -2, -6; three are >= 2 (ties count), and the zero doubles every vector: 6 of 16."""
    assert sign_flip_p([3, 1, -2, 0], exact_up_to=20, resamples=1, seed=0) == 6 / 16
    assert sign_flip_p([5, 5, 5, 5], exact_up_to=20, resamples=1, seed=0) == 1 / 16
    assert sign_flip_p([0, 0, 0], exact_up_to=20, resamples=1, seed=0) == 1.0
    # no positive difference: the observed sum -3 is the minimum, all 8 vectors count
    assert sign_flip_p([-1, -2, 0], exact_up_to=20, resamples=1, seed=0) == 1.0
    assert sign_flip_p([], exact_up_to=20, resamples=1, seed=0) == 1.0


def test_exact_p_n15_against_brute_force() -> None:
    diffs = [12, -3, 0, 7, 7, -15, 2, 0, 31, -1, 4, -9, 6, 0, 3]
    observed = sum(diffs)
    hits = sum(
        1
        for signs in itertools.product((1, -1), repeat=len(diffs))
        if sum(s * d for s, d in zip(signs, diffs, strict=True)) >= observed
    )
    assert sign_flip_p(diffs, exact_up_to=20, resamples=1, seed=0) == hits / 2**15


def test_monte_carlo_is_deterministic_and_counts_the_observed_vector() -> None:
    diffs = [12, -3, 0, 7, 7, -15, 2, 0, 31]
    one = sign_flip_p(diffs, exact_up_to=4, resamples=2000, seed=pair_seed(RANDOMNESS, "a", "b"))
    two = sign_flip_p(diffs, exact_up_to=4, resamples=2000, seed=pair_seed(RANDOMNESS, "a", "b"))
    assert one == two
    exact = sign_flip_p(diffs, exact_up_to=20, resamples=1, seed=0)
    assert abs(one - exact) < 0.05  # 2,000 draws: a few standard errors of 0.011
    # every draw is at least as extreme as all-zero differences: (1 + R) / (1 + R)
    assert sign_flip_p([0] * 30, exact_up_to=4, resamples=50, seed=1) == 1.0
    # all positive and large: only the all-plus vector reaches the sum, (1 + 0) / (1 + R)
    assert sign_flip_p([100] * 30, exact_up_to=4, resamples=50, seed=1) == 1 / 51


def test_pair_seed_rule() -> None:
    data = bytes.fromhex(RANDOMNESS) + b"\x00q8_0\x00q2_k"
    assert pair_seed(RANDOMNESS, "q8_0", "q2_k") == int.from_bytes(
        hashlib.sha256(data).digest()[:8], "big"
    )
    assert pair_seed(RANDOMNESS, "q8_0", "q2_k") != pair_seed(RANDOMNESS, "q2_k", "q8_0")
    with pytest.raises(ValueError, match="64 lowercase hex"):
        pair_seed("AB" * 32, "a", "b")


def scored(
    spec: dict[str, str], prefixes: list[int] | None, cause: str | None = None
) -> ControlResult:
    return score_control(
        spec, None if prefixes is None else replies(prefixes), REFERENCE, cause=cause
    )


def test_integer_diffs_hand_computed() -> None:
    """(1/2 - 1/3, 2/3 - 1/3) = (1/6, 1/3): times 6, (1, 2). (3/4 - 1/4, 1/4 - 3/4) = (1/2,
    -1/2): times 2, (1, -1). (2/3, 4/3) - 0: times 3, (2, 4), over their divisor 2, (1, 2)."""
    f = Fraction
    assert integer_diffs([f(1, 2), f(2, 3)], [f(1, 3), f(1, 3)]) == [1, 2]
    assert integer_diffs([f(3, 4), f(1, 4)], [f(1, 4), f(3, 4)]) == [1, -1]
    assert integer_diffs([f(2, 3), f(4, 3)], [f(0), f(0)]) == [1, 2]


def test_beats_on_fractions_hand_counted() -> None:
    """Agreements a = (1/2, 1/4, 1) and b = (1/4, 1/2, 1/2): differences (1/4, -1/4, 1/2),
    integers (1, -1, 2), observed 2. The sums of +-1 +-1 +-2 are 4, 2, 0, -2, 2, 0, -2, -4; three
    reach 2: p = 3 / 8, the p of the same test on the exact fractions."""
    f = Fraction
    found = beats("a", [f(1, 2), f(1, 4), f(1)], "b", [f(1, 4), f(1, 2), f(1, 2)], RULE)
    assert (found.n, found.p, found.method, found.seed) == (3, 3 / 8, "exact", None)


def damaged_specs(tops: Tops, agree: dict[str, list[int] | None]) -> list[StoredControl]:
    recipes = {"q3_k_s": "quantize", "q2_k": "quantize", "smaller-model": "other_model",
               "drop-every-4th-block": "drop_blocks"}  # fmt: skip
    return [({"id": i, "kind": "damaged", "recipe": recipes[i]},
             None if k is None else tops.add(k), None if k else "llama-server exited 1", None)
            for i, k in agree.items()]  # fmt: skip


def test_bar_is_the_damaged_control_with_the_highest_agreement() -> None:
    """§7.3: pooled agreement q3_k_s 300/512, q2_k 100/512, smaller-model 350/512; the control
    that did not run takes no part. No honest control is read."""
    tops = Tops()
    damaged = damaged_specs(tops, {"q3_k_s": [300] * N, "q2_k": [100] * N,
                                   "smaller-model": [350] * N,
                                   "drop-every-4th-block": None})  # fmt: skip
    ran = [(str(spec["id"]), r) for spec, r, _, _ in damaged if r is not None]
    bar = choose_bar(ran, tops.rung())
    assert isinstance(bar, Bar)
    assert (bar.control, bar.percent) == ("smaller-model", 350 / 512 * 100)


def test_bar_tie_goes_to_the_first_listed() -> None:
    """Equal pooled agreement, 60 * 15 of 512 * 15, though q2_k's replies differ: q3_k_s."""
    tops = Tops()
    ran = [("q3_k_s", tops.add([60] * N)), ("q2_k", tops.add([30, 90] * 7 + [60]))]
    bar = choose_bar(ran, tops.rung())
    assert isinstance(bar, Bar)
    assert bar.control == "q3_k_s"


def test_no_bar_without_a_damaged_control_or_its_scores() -> None:
    tops = Tops()
    assert choose_bar([], tops.rung()) == NoBar(NOT_RESOLVED, "no damaged control ran on the rung")
    ran = [("q3_k_s", tops.add([60] * N))]
    assert choose_bar(ran, None) == NoBar(NOT_RUN, "no top-token scores stored for the rung")
    unscored = [*ran, ("q2_k", replies([0] * N))]
    assert choose_bar(unscored, tops.rung()) == NoBar(
        NOT_RUN, f"q2_k is not scored at reference {IDENTITY[:19]}: 0 of 15 replies")  # fmt: skip


def rung(tops: Tops, bar: list[int]) -> RungFidelity:
    controls: list[StoredControl] = [
        ({"id": "q3_k_s", "kind": "damaged", "recipe": "quantize"}, tops.add(bar), None, None)
    ]
    return RungFidelity.score(RULE, REFERENCE, controls, {}, tops.rung())


def test_row_states() -> None:
    """§7.3, n = 15, exact: the row above the bar on every prompt (p = 1 / 2^15) holds, below it
    on every prompt fails, equal to it on every prompt (all differences zero, p = 1) is not
    resolved; a row without its sessions, or with replies not scored, is not run."""
    tops = Tops()
    fid = rung(tops, [100, 90, 110] * 5)
    held = fid.row("flashprove", tops.add([512] * N))
    assert (held.state, held.cause, held.p_above_bar) == ("held", None, 1 / 2**15)
    failed = fid.row("flashprove", tops.add([3] * N))
    assert (failed.state, failed.cause, failed.p_below_bar) == ("failed", None, 1 / 2**15)
    level = fid.row("flashprove", tops.add([100, 90, 110] * 5))
    assert (level.state, level.cause, level.p_above_bar) == ("undecided", NOT_RESOLVED, 1.0)
    missing = fid.row("flashprove", None)
    assert (missing.state, missing.cause) == ("undecided", NOT_RUN)
    unscored = fid.row("flashprove", replies([512] * N))
    assert (unscored.state, unscored.cause, unscored.note) == (
        "undecided", NOT_RUN, f"the row is not scored at reference {IDENTITY[:19]}: 0 of 15 "
        "replies")  # fmt: skip
    assert unscored.mean_prefix == 512  # the detail stands without the scores


def test_row_is_paired_by_prompt() -> None:
    """The bar's agreement is 100/512 on prompts 0 to 7 and 400/512 on 8 to 14; the row's
    400/512 on 0 to 6, 100/512 on 7 to 13, 512/512 on 14. Pooled, the row is above the bar
    (5,612 against 4,000 of 7,680), but paired, the differences are 300 on 0 to 6, 0 on 7,
    -300 on 8 to 13 and 112 on 14, in units of 1/512: over their divisor 4, 75 (7 times), 0, -75
    (6 times), 28, observed 103. With k of the thirteen 75s plus, a sign vector gives
    75 (2k - 13) +- 28: it reaches 103 with the 28 plus when k >= 7 (2^12 = 4,096 vectors), with
    the 28 minus when k >= 8 (4,096 - C(13, 7) = 2,380), and the zero doubles each:
    p = 12,952 / 2^15."""
    tops = Tops()
    fid = rung(tops, [100] * 8 + [400] * 7)
    row = fid.row("sash", tops.add([400] * 7 + [100] * 7 + [512]))
    assert row.p_above_bar == 12952 / 2**15
    assert row.state == "undecided"


def test_parse_kl_reads_llama_perplexity_mean() -> None:
    log = "Mean    KLD:   0.031273 ±   0.000238\nMaximum KLD:  12.3\n"
    assert parse_kl(log) == 0.031273
    assert parse_kl("perplexity: no KL here") is None
    assert parse_kl("Mean    KLD:        nan ±        nan\n") is None


def test_step_test_scaling_hand_counted() -> None:
    """Controls scoring 3 and 3 on each of n = 3 prompts: sums a_i + b_i = 6, T = 18 / 6 = 3.
    Scores [3, 4, 2] give d = 2 s - 6 = [0, 2, -2], observed 0; the sums of 0 +-2 +-2 are 4, 0,
    0, -4, three reach 0 and the zero doubles each vector: p = 6 / 8. Scores [5, 6, 7] give
    d = [4, 6, 8]: only the observed vector reaches 18, p = 1 / 8."""
    t = {"green": Threshold("T_green", ("a", "b"), 3, (6, 6, 6), None)}
    found = step_tests("sash", [3, 4, 2], t, RULE)["green"]
    assert found is not None
    assert (found.value, found.p, found.method, found.seed) == (3.0, 0.75, "exact", None)
    above = step_tests("sash", [5, 6, 7], t, RULE)["green"]
    assert above is not None
    assert above.p == 1 / 8
    assert step_tests("sash", [5, 6, 7], {"green": Threshold("T_green", (), 3, None, "x")},
                      RULE) == {"green": None}  # fmt: skip


def test_step_test_is_paired_by_prompt() -> None:
    """§7.3 pairs by prompt (L1.yaml `paired-sign-flip`). Controls a = b = [10, 0, 4]: sums
    [20, 0, 8], T = 28 / 6. The row [11, 1, 5] is one token above both controls on every
    prompt: d = 2 s - (a + b) = [2, 2, 2], only the observed vector reaches 6, p = 1 / 8. The
    unpaired test against the fixed T (d = 6 s - 28 = [38, -22, 2], observed 18) counts the
    subsets of {38, 22, 2} with sum at most (62 - 18) / 2 = 22, namely {}, {22}, {2}: p = 3 / 8,
    which the paired test must not give."""
    t = {"upper": Threshold("T_upper", ("a", "b"), 3, (20, 0, 8), None)}
    found = step_tests("sash", [11, 1, 5], t, RULE)["upper"]
    assert found is not None
    assert (found.value, found.p) == (28 / 6, 1 / 8)
    assert sign_flip_p([38, -22, 2], exact_up_to=20, resamples=1, seed=0) == 3 / 8


def test_step_test_monte_carlo_seed() -> None:
    """n = 25 > exact_up_to: the draws are seeded by pair_seed(randomness, system, T_...)."""
    t = {"green": Threshold("T_green", ("a", "b"), 25, (20,) * 25, None),
         "upper": Threshold("T_upper", ("b", "c"), 25, (16,) * 25, None)}  # fmt: skip
    found = step_tests("flashprove", [10] * 25, t, RULE)
    green, upper = found["green"], found["upper"]
    assert green is not None
    assert upper is not None
    assert green.method == "monte-carlo"
    assert green.seed == pair_seed(RANDOMNESS, "flashprove", "T_green")
    assert upper.seed == pair_seed(RANDOMNESS, "flashprove", "T_upper")


def test_thresholds_name_the_level_controls() -> None:
    """The rerun by recipe, Q8_0 and Q4_K_M by recipe quantize and their type: T_green =
    (15 * 512 + 15 * 480) / 30 = 496, T_upper = (15 * 480 + 15 * 400) / 30 = 440. A failed
    Q8_0 leaves both without a value."""
    specs = [
        {"id": "q4_k_m", "kind": "honest", "recipe": "quantize", "type": "Q4_K_M"},
        {"id": "reference-2", "kind": "honest", "recipe": "rerun"},
        {"id": "q8_0", "kind": "honest", "recipe": "quantize", "type": "Q8_0"},
        {"id": "q3_k_s", "kind": "damaged", "recipe": "quantize", "type": "Q3_K_S"},
    ]
    prefixes = {"q4_k_m": [400] * N, "reference-2": [512] * N, "q8_0": [480] * N,
                "q3_k_s": [100] * N}  # fmt: skip
    pairs = [(s, scored(s, prefixes[s["id"]])) for s in specs]
    found = thresholds(pairs, N)
    assert (found["green"].controls, found["green"].value) == (("reference-2", "q8_0"), 496.0)
    assert (found["upper"].controls, found["upper"].value) == (("q8_0", "q4_k_m"), 440.0)
    pairs[2] = (specs[2], scored(specs[2], None, "llama-server exited 1"))
    failed = thresholds(pairs, N)
    assert (failed["green"].value, failed["green"].cause) == (None, "q8_0 failed")
    assert (failed["upper"].value, failed["upper"].cause) == (None, "q8_0 failed")
    none = thresholds(pairs[:2], N)  # no Q8_0 named by the level
    assert none["green"].controls == ("reference-2",)
    assert none["green"].value is None


def test_document_carries_the_states() -> None:
    """Matched leading tokens score the controls and the row's steps; top-token scores set the
    bar (the damaged q2_k: 64 of 512 on every reply, 12.5 %) and the row's state."""
    tops = Tops()
    scored_replies = {"reference-2": replies([512] * N), "q8_0": replies([480] * N),
                      "q2_k": replies([10] * N), "sash": replies([512] * N)}  # fmt: skip
    for ident, agree in (("q2_k", 64), ("sash", 500)):
        for i, reply in enumerate(scored_replies[ident]):
            top = tuple(t if j < agree else t + 1 for j, t in enumerate(reply))
            tops.scores[score_key(IDENTITY, PROMPTS, i, reply)] = top
    specs = [
        ({"id": "reference-2", "kind": "honest", "recipe": "rerun"}, scored_replies["reference-2"]),
        (
            {"id": "q8_0", "kind": "honest", "recipe": "quantize", "type": "Q8_0"},
            scored_replies["q8_0"],
        ),
        ({"id": "q2_k", "kind": "damaged", "recipe": "quantize"}, scored_replies["q2_k"]),
        ({"id": "smaller-model", "kind": "damaged", "recipe": "other_model"}, None),
    ]
    doc = build_fidelity(
        RULE,
        REFERENCE,
        [(spec, r, None if r else "no replies", None) for spec, r in specs],
        {"sash": scored_replies["sash"], "flashprove": None},
        engine={"tool": "llama.cpp"},
        scored=tops.rung(),
        missing_cause={"flashprove": NOT_RUN},
    )
    assert doc["bar"] == {"control": "q2_k", "percent": 12.5}
    rows = doc["rows"]
    assert isinstance(rows, dict)
    assert (rows["sash"]["state"], rows["flashprove"]["state"]) == ("held", "undecided")
    controls = doc["controls"]
    assert isinstance(controls, list)
    assert [c["status"] for c in controls] == ["ok", "ok", "ok", "failed"]
    # T_green = (512 + 480) / 2 = 496; no Q4_K_M on this rung: no T_upper
    assert doc["steps"]["green"]["value"] == 496.0  # type: ignore[index]
    assert doc["steps"]["upper"]["value"] is None  # type: ignore[index]
    tests = rows["sash"]["step_tests"]
    assert (tests["green"]["p"], tests["upper"]) == (1 / 2**15, None)  # d = 32 on every prompt
    assert rows["flashprove"]["step_tests"] is None


def test_kl_quantity_labels() -> None:
    q = kl_quantity(0.0313, "results/v1.0/fidelity/llama-3.1-8b/kl/q4_k_m.log")
    assert (q["unit"], q["scope"], q["grade"], q["source"]) == (
        "nat/token",
        None,
        "measured",
        {"kind": "adapter", "ref": "results/v1.0/fidelity/llama-3.1-8b/kl/q4_k_m.log"},
    )


def test_row_replies_join_proofs_and_order_slots() -> None:
    """§7.2: a request's proofs join in record order; slot k answers prompts [(k-1)N, kN)."""

    def run(first: int) -> dict[str, object]:
        return {"proofs": [
            {"request_index": 0, "claimed_output": [first, 1], "verdict": "accept"},
            {"request_index": 1, "claimed_output": [first, 2], "verdict": "accept"},
            {"request_index": 0, "claimed_output": [3], "verdict": "accept"},
        ]}  # fmt: skip

    assert session_replies(run(7)) == [[7, 1, 3], [7, 2]]
    sessions = {2: session_replies(run(20)), 1: session_replies(run(10))}
    assert row_replies({k: v for k, v in sessions.items() if v}, 2, 2) == [
        [10, 1, 3], [10, 2], [20, 1, 3], [20, 2],
    ]  # fmt: skip
    rejected = run(7)
    proofs = rejected["proofs"]
    assert isinstance(proofs, list)
    proofs[1]["verdict"] = "reject"
    assert session_replies(rejected) is None
    assert row_replies({1: [[1], [2]]}, 2, 2) is None  # slot 2 has no session


def test_a_controls_part_supplies_the_controls_a_vllm_run_left_out(tmp_path: Path) -> None:
    """§7.1: the quantize controls a vLLM run records as not run take the controls part's
    outcome; a control neither ran keeps the vLLM run's cause."""
    (tmp_path / "replies").mkdir()
    for ident in ("reference-2", "q8_0"):
        (tmp_path / "replies" / f"{ident}.jsonl").write_text("[1, 2]\n")
    ok = {"status": "ok", "cause": None}
    (tmp_path / "status.json").write_text(json.dumps({"controls": {"reference-2": ok}}))
    (tmp_path / "status-controls.json").write_text(json.dumps({"controls": {"q8_0": ok}}))
    not_run = {"q8_0": "run in llama.cpp by the controls part",
               "drop": "not run: the 16-bit file in llama.cpp"}  # fmt: skip
    controls = [{"id": "reference-2", "kind": "honest", "recipe": "rerun"},
                {"id": "q8_0", "kind": "honest", "recipe": "quantize"},
                {"id": "drop", "kind": "damaged", "recipe": "drop_blocks"}]  # fmt: skip
    got = {spec["id"]: (replies, cause) for spec, replies, cause, _ in
           stored_controls(tmp_path, controls, "results/x", not_run)}  # fmt: skip
    assert got["reference-2"] == ([[1, 2]], None)
    assert got["q8_0"] == ([[1, 2]], None)
    assert got["drop"] == (None, "not run: the 16-bit file in llama.cpp")


def test_the_8b_records_give_the_stored_controls() -> None:
    """The stored 8B run records, scored in memory, give the controls' matched leading tokens
    the archived fidelity.json of 2026-11-12 holds; with no top-token scores stored beside them
    the rung has no bar yet."""
    stored = rung_bar(ROOT, "v1.0", load_level(ROOT, "L1"), "llama-3.1-8b")
    assert stored.fidelity is not None
    doc = stored.fidelity.document([])
    archived = json.loads((ROOT / "results/v1.0/fidelity/llama-3.1-8b/fidelity.json").read_text())
    assert [(c["id"], c["status"], c["scores"]) for c in doc["controls"]] == [  # type: ignore[attr-defined]
        (c["id"], c["status"], c["scores"]) for c in archived["controls"]
    ]
    assert (doc["bar"], stored.fidelity.bar) == (
        None, NoBar(NOT_RUN, "no top-token scores stored for the rung"))  # fmt: skip


def test_honest_q8_0_is_shown_above_t_upper_on_the_8b_rung() -> None:
    """The stored 8B record (n = 15, exact count): the honest Q8_0 copy's own replies, scored as
    a row, are shown above T_upper, the Q8_0 and Q4_K_M midpoint. Paired by prompt, d_i =
    q8_i - q4_i and p = 8 / 2^15; the unpaired test against a fixed T gave p = 0.21, so an
    honest 8-bit copy could not reach amber in part."""
    stored = rung_bar(ROOT, "v1.0", load_level(ROOT, "L1"), "llama-3.1-8b")
    assert stored.fidelity is not None
    scores = {c.id: c.scores for _, c in stored.fidelity.controls}
    specs = [
        {"id": "reference-2", "kind": "honest", "recipe": "rerun"},
        {"id": "q8_0", "kind": "honest", "recipe": "quantize", "type": "Q8_0"},
        {"id": "q4_k_m", "kind": "honest", "recipe": "quantize", "type": "Q4_K_M"},
    ]
    pairs = [(s, ControlResult(s["id"], "honest", s["recipe"], "ok", scores[s["id"]]))
             for s in specs]  # fmt: skip
    found = step_tests("q8_0", scores["q8_0"], thresholds(pairs, 15), RULE)["upper"]
    assert found is not None
    assert (found.method, found.p) == ("exact", 8 / 2**15)
