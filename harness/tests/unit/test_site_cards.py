"""The cards' data against the board it is written from (AGENTS.md rule 3): a card holds the
board's own figures, states and steps, and a board of another rule has no cards."""

import json
import re
from pathlib import Path
from typing import Any

import pytest

from iproofs.board import build_board
from iproofs.site import cards
from iproofs.site.learn import learn_words
from iproofs.site.names import names
from iproofs.site.view import site_view

ROOT = Path(__file__).resolve().parents[3]
# a card's figure -> the board figure it copies
FIGURES = {"proving_x": "further_reply_proving_multiple", "total_x": "further_reply_multiple",
           "proving_gpu_s": "further_reply_proving_gpu_seconds",
           "generation_gpu_s": "further_reply_generation_gpu_seconds",
           "total_gpu_s": "further_reply_gpu_seconds", "verify_s": "verify_seconds_per_reply",
           "proof_bytes": "proof_bytes_per_reply"}  # fmt: skip
ONCE = {"gpu_s": "one_time_gpu_seconds", "mark_replies": "one_time_mark_replies"}


@pytest.fixture(scope="module")
def further(tmp_path_factory: pytest.TempPathFactory) -> tuple[dict[str, Any], dict[str, Any]]:
    """v1.0's stored records boarded by the further-reply rule (RFC-0018 CO-9), and its cards."""
    board = build_board(ROOT, "v1.0", "L1", standard="f" * 40)
    path = tmp_path_factory.mktemp("further") / "board.json"
    path.write_text(json.dumps(board))
    return board, cards.summary(site_view(ROOT, path), names(ROOT))


def test_no_slot_is_left_in_learns_words(further: tuple[dict[str, Any], dict[str, Any]]) -> None:
    """Every level constant a sentence names is filled: no `{slot}` reaches a reader."""
    board, _ = further
    path = ROOT / "releases/v1.0/board.json"
    words = json.dumps(learn_words(ROOT, site_view(ROOT, path), names(ROOT)), ensure_ascii=False)
    assert board["rungs"]
    assert not re.search(r"\{[a-z_]+\}", words)


def same(card: dict[str, Any] | None, stored: dict[str, Any]) -> bool:
    """A card's figure is the board's: its value in its unit, or null with the board's reason."""
    assert card is not None
    if stored["value"] is None:
        return card["v"] is None and card["reason"] == stored["null_reason"]
    return bool(card["v"] == stored["value"] and card["unit"] == stored["unit"])


def test_a_card_holds_the_boards_figures(further: tuple[dict[str, Any], dict[str, Any]]) -> None:
    board, ip = further
    by_id = {s["id"]: s for r in ip["rungs"] for s in r["systems"]}
    rows = [row for rung in board["rungs"] for row in rung["rows"]]
    assert set(by_id) == {row["system"] for row in rows}
    for row in rows:
        card = by_id[row["system"]]
        for key, name in FIGURES.items():
            assert same(card[key], row[name]), (row["system"], name)
        for key, name in ONCE.items():
            assert same(card["once"][key], row[name]), (row["system"], name)
        assert (card["passed"], card["position"]) == (row["passed"], row["position"])
        assert {c["id"]: c["state"] for c in card["checks"]} == {
            k: c["state"] for k, c in row["checks"].items()
        }
        assert {c["id"]: c["step"] for c in card["criteria"]} == {
            p["id"]: p["step"] for p in row["glyph"]
        }
