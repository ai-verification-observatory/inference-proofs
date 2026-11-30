"""The cards (`web/app/`) against the board they are written from: a card holds the board's own
figures, states and steps, a board built by another rule gets no cards, and the committed data
is the preview build's. Run from the repository root: uv run pytest web -q
"""

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

from test_site import ROOT, rows

# a card's figure -> the board figure it copies
FIGURES = {"proving_x": "further_reply_proving_multiple", "total_x": "further_reply_multiple",
           "proving_gpu_s": "further_reply_proving_gpu_seconds",
           "generation_gpu_s": "further_reply_generation_gpu_seconds",
           "total_gpu_s": "further_reply_gpu_seconds",
           "verify_s": "verify_seconds_per_reply", "proof_bytes": "proof_bytes_per_reply"}  # fmt: skip
ONCE = {"gpu_s": "one_time_gpu_seconds", "mark_replies": "one_time_mark_replies"}


def script(path: Path, name: str) -> Any:
    """The value a data file of the cards sets (`window.<name> = <json>;`)."""
    text = path.read_text()
    head = f"window.{name} = "
    assert text.startswith(head), path.name
    assert text.endswith(";\n"), path.name
    return json.loads(text[len(head) : -2].replace("<\\/", "</"))


def same(card: dict[str, Any], stored: dict[str, Any]) -> bool:
    if stored["value"] is None:
        return card["v"] is None and card["why"] == stored["null_reason"]
    return bool(card["v"] == stored["value"] and card["unit"] == stored["unit"])


def test_a_card_holds_the_boards_figures(further_site: Any) -> None:
    """AGENTS.md rule 3: nothing on a card is typed or computed for it. Each figure is the
    board's stored value in its unit (or null with the board's reason), and the standing, the
    six check states and the five criteria steps are the row's."""
    data = further_site.out / "app" / "data"
    cards = {s["id"]: s for model in script(data / "ip.js", "IP")["rungs"]
             for s in model["systems"]}  # fmt: skip
    board = rows(further_site.board)
    assert set(cards) == {row["system"] for row in board}
    for row in board:
        card = cards[row["system"]]
        for key, name in FIGURES.items():
            assert same(card[key], row[name]), (row["system"], name)
        for key, name in ONCE.items():
            assert same(card["once"][key], row[name]), (row["system"], name)
        assert (card["passed"], card["position"]) == (row["passed"], row["position"])
        assert {c["id"]: c["state"] for c in card["checks"]} == {
            name: check["state"] for name, check in row["checks"].items()
        }
        assert [(c["id"], c["step"]) for c in card["criteria"]] == [
            (p["id"], p["step"]) for p in row["glyph"]
        ]


def test_a_criterions_words_are_for_the_boards_step(further_site: Any) -> None:
    """The sentences read from a prover's built page name the step they were built for: the
    board's, for every criterion of every row."""
    words = script(further_site.out / "app" / "data" / "prover.js", "PROVER_DATA")
    for row in rows(further_site.board):
        said = {r["id"]: r["for_step"] for r in words[row["system"]]["criteria"]["rows"]}
        assert said == {p["id"]: p["step"] for p in row["glyph"]}, row["system"]


def test_no_cards_for_a_board_of_another_rule(board_site: Any) -> None:
    """The cards print further-reply figures only: a board built by another rule has none."""
    assert board_site.board.get("cost_rule") != "further-reply"
    assert not (board_site.out / "app").exists()


def test_the_committed_cards_data_is_the_preview_builds(tmp_path: Path) -> None:
    """`web/app/data/` is what a preview deployment serves. It is preview/build.py's output on
    the development sessions, byte for byte, note included: no file of it is edited by hand or
    left behind by a change to the records, the rule or the pages."""
    committed = ROOT / "web" / "app" / "data"
    subprocess.run(
        [sys.executable, str(ROOT / "preview" / "build.py"), str(tmp_path / "out"),
         "--cards", str(tmp_path / "cards")],
        cwd=ROOT, check=True, capture_output=True,
    )  # fmt: skip
    built = {f.name: f.read_bytes() for f in sorted((tmp_path / "cards").iterdir())}
    assert sorted(built) == sorted(f.name for f in committed.iterdir())
    for name, content in built.items():
        assert (committed / name).read_bytes() == content, name
    assert script(committed / "note.js", "NOTE")["text"].endswith("not results.")
