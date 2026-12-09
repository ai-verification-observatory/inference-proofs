"""STANDARD.md §7.4's top-token agreement against hand-computed cases: scores, keys, the stored
scores a reader refuses, a set without every reply scored, and the adoption check."""

import hashlib
import json
from pathlib import Path

import pytest

from iproofs import teacher_forced
from iproofs.errors import IProofsError
from iproofs.fidelity import SignFlipRule
from iproofs.top_token import (
    SEED_PREFIX,
    SetFigure,
    adoption,
    identity_digest,
    percent,
    percent_interval,
    read_scores,
    runs,
    score,
    score_key,
    separates,
    set_figure,
)

RULE = SignFlipRule(0.05, 20, 1000, "00" * 32)
IDENTITY = {"engine": "llama.cpp", "commit": "c" * 40, "build": "sha256:" + "b" * 64,
            "dtype": "bf16", "release": "sha256:" + "r" * 64, "mask_copy": None}  # fmt: skip
PROMPTS = "sha256:" + "p" * 64


def test_score_counts_every_position_not_a_prefix() -> None:
    # top 7 2 3 1 against the reply 7 7 3 1: positions 0, 2 and 3 agree, the first differs at 1
    assert score([7, 2, 3, 1], [7, 7, 3, 1]) == 3
    assert score([0, 0, 0, 0], [7, 7, 3, 1]) == 0
    with pytest.raises(ValueError, match="top tokens"):
        score([7, 7], [7, 7, 3, 1])
    assert percent(3, 4) == 75.0


def test_keys_bind_identity_prompts_index_and_reply() -> None:
    ident = identity_digest(IDENTITY)
    # by hand: sha256 of the identity as a generated document (keys sorted, indent 2, LF)
    canonical = (json.dumps(IDENTITY, sort_keys=True, indent=2) + "\n").encode()
    assert ident == "sha256:" + hashlib.sha256(canonical).hexdigest()
    data = b"\x00".join((ident.encode(), PROMPTS.encode(), b"3", b"[7,7,3,1]"))
    assert (
        score_key(ident, PROMPTS, 3, [7, 7, 3, 1]) == "sha256:" + hashlib.sha256(data).hexdigest()
    )
    one = score_key(ident, PROMPTS, 3, [7, 7, 3, 1])
    assert score_key(ident, PROMPTS, 3, (7, 7, 3, 1)) == one  # identical replies share it
    other_build = identity_digest({**IDENTITY, "build": "sha256:" + "d" * 64})
    assert len({one, score_key(other_build, PROMPTS, 3, [7, 7, 3, 1]),
                score_key(ident, PROMPTS, 4, [7, 7, 3, 1]),
                score_key(ident, PROMPTS, 3, [7, 7, 3, 2])}) == 4  # fmt: skip


def test_interval_matches_the_teacher_forced_copy() -> None:
    # §7.4's interval is written twice until A7 drops teacher_forced's copy: they must agree
    scores = [471, 480, 455, 499, 466, 470, 488, 430, 475, 460, 482, 463, 470, 478, 461]
    assert percent_interval("q2_k", scores, 512) == teacher_forced.percent_interval(
        "q2_k", scores, 512
    )
    assert percent_interval("a", [256] * 15, 512) == [50.0, 50.0]
    assert percent_interval("a", [7], 512) is None


def _write(folder: Path, name: str, lines: list[object]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_text("".join(json.dumps(x) + "\n" for x in lines))


def test_read_scores_refuses_a_key_stored_with_other_tops(tmp_path: Path) -> None:
    key = "sha256:" + "1" * 64
    _write(tmp_path, "scores-a.jsonl", [{"key": key, "top": [7, 7, 3, 1]}])
    _write(tmp_path, "scores-b.jsonl", [{"key": key, "top": [7, 7, 3, 1]}])
    assert read_scores(tmp_path, 4) == {key: (7, 7, 3, 1)}
    _write(tmp_path, "scores-c.jsonl", [{"key": key, "top": [7, 7, 3, 2]}])
    with pytest.raises(IProofsError, match="other top tokens"):
        read_scores(tmp_path, 4)


@pytest.mark.parametrize(
    "line",
    [{"key": "sha256:" + "1" * 64, "top": [7, 7, 3]}, {"key": "x", "top": [7, 7, 3, 1]},
     {"key": "sha256:" + "1" * 64, "top": [7, 7, 3, -1]}],
)  # fmt: skip
def test_read_scores_refuses_a_line_that_is_not_a_score(tmp_path: Path, line: object) -> None:
    _write(tmp_path, "scores-a.jsonl", [line])
    with pytest.raises(IProofsError, match="not a key"):
        read_scores(tmp_path, 4)


def test_runs_oldest_first_by_start(tmp_path: Path) -> None:
    _write(tmp_path, "run-a.json", [])
    (tmp_path / "run-a.json").write_text(json.dumps({"started": "2026-12-09T10:00:00Z"}))
    (tmp_path / "run-b.json").write_text(json.dumps({"started": "2026-12-08T10:00:00Z"}))
    assert [n for n, _ in runs(tmp_path)] == ["run-b.json", "run-a.json"]


def test_set_figure_needs_every_reply_scored_at_the_identity() -> None:
    ident = identity_digest(IDENTITY)
    replies = [[7, 7, 3, 1], [1, 2, 3, 4], [7, 7, 3, 1]]
    tops = {score_key(ident, PROMPTS, 0, replies[0]): [7, 2, 3, 1],
            score_key(ident, PROMPTS, 1, replies[1]): [1, 2, 3, 4]}  # fmt: skip
    missing = set_figure("q2_k", replies, tops, ident, PROMPTS, 4)
    assert missing.cause is not None
    assert "2 of 3 replies" in missing.cause
    tops[score_key(ident, PROMPTS, 2, replies[2])] = [0, 0, 0, 0]
    found = set_figure("q2_k", replies, tops, ident, PROMPTS, 4)
    # scores 3, 4, 0: mean 7/3, and 7/3 / 4 * 100 = 58.33 %
    assert found.scores == (3, 4, 0)
    assert found.percent == pytest.approx(700 / 12)
    other = identity_digest({**IDENTITY, "dtype": "f32"})
    assert set_figure("q2_k", replies, tops, other, PROMPTS, 4).cause is not None


def test_separates_every_damaged_below_every_honest() -> None:
    assert separates([("honest", 500.0), ("honest", 480.0), ("damaged", 479.0)])
    assert not separates([("honest", 500.0), ("honest", 480.0), ("damaged", 480.0)])
    assert not separates([("honest", 500.0), ("damaged", 10.0), ("damaged", 501.0)])
    assert not separates([("honest", 500.0)])
    assert not separates([("damaged", 10.0)])


def test_adoption_pairs_every_honest_over_every_damaged() -> None:
    honest = SetFigure("reference-2", 512, (512, 510, 511, 509))
    q8 = SetFigure("q8_0", 512, (511, 510, 512, 508))
    loop = SetFigure("drop_blocks", 512, (40, 30, 20, 10))
    check = adoption([("honest", honest), ("honest", q8), ("damaged", loop)], RULE)
    assert check.passed
    assert check.means == {"reference-2": 510.5, "q8_0": 510.25, "drop_blocks": 25.0}
    assert [(p.a, p.b, p.n) for p in check.pairs] == [
        (SEED_PREFIX + "reference-2", SEED_PREFIX + "drop_blocks", 4),
        (SEED_PREFIX + "q8_0", SEED_PREFIX + "drop_blocks", 4),
    ]
    # n = 4, every difference positive: exactly 1 of the 16 sign patterns is as large, p = 1/16
    assert check.pairs[0].p == pytest.approx(1 / 16)
    # a loop the reference predicts scores above an honest control: not adopted
    stuck = SetFigure("drop_blocks", 512, (512, 512, 512, 512))
    assert not adoption([("honest", honest), ("damaged", stuck)], RULE).passed
    # a control without a figure: the check is not complete, so it does not pass
    unscored = SetFigure("q2_k", 512, cause="not scored")
    partial = adoption([("honest", honest), ("damaged", loop), ("damaged", unscored)], RULE)
    assert not partial.passed
    assert "q2_k" not in partial.means
