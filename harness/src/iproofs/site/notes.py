"""A prover's Cost and Fidelity notes as the cards hold them (web/app/src/data/prover.ts: the
`cost` and `fidelity` of prover.json), on a board built by the further-reply rule (RFC-0018 CO-9).

Each note is a sentence of `web/content/prover.yaml`, printed where the row's records call for it:
what a figure means under it, the two routes of use, the adapter-reported split (CO-7), the
prompt and reply sides (CO-10), what generates in a phase of its own with the publisher's words
linked, and the Fidelity block's notes against the proofs and for the check (SI-9, FI-16). A note
that holds a figure of the record holds a slot the cards fill from the same record
({tolerance}, {prompt_positions}, {reply_positions}). No figure is printed or computed here.
"""

import html
import re
from collections.abc import Mapping
from functools import cache
from pathlib import Path
from typing import Any, TypeGuard

from iproofs.site.criteria.cards import to
from iproofs.site.criteria.words import safe_href
from iproofs.site.inputs import config, read_yaml
from iproofs.site.names import Names

PROVER = "web/content/prover.yaml"
Json = dict[str, Any]


@cache
def prover_file(root: Path) -> dict[str, Any]:
    """The notes' sentences (`web/content/prover.yaml`), read once."""
    path = root / PROVER
    if not path.is_file():
        raise config(f"no prover words at {PROVER}")
    return read_yaml(path)


def _has(f: Mapping[str, Any] | None) -> TypeGuard[Mapping[str, Any]]:
    return f is not None and f.get("value") is not None


def _said(text: str) -> str:
    """A note as a line of text: its spaces, a no-break one too, as one."""
    return re.sub(r"\s+", " ", text).strip()


def _rates_drawn(row: Mapping[str, Any], rung: Mapping[str, Any], gpu: str) -> bool | None:
    """CO-8: the two rates the multiple divides, drawn on one axis (True), else as a tile (False);
    None where the row has no rate pair."""
    proved = row["figures"].get("further_reply_tokens_per_gpu_second")
    base = rung["baseline"] or {}
    served = base.get("reply_tokens_per_gpu_second")
    if not (_has(proved) and _has(served)):
        return None
    proved_on = " or ".join((row.get("machine") or {}).get("gpu_model") or []) or gpu
    served_on = base.get("gpu") or gpu
    return proved_on == served_on and min(proved["value"], served["value"]) > 0


def _sides(row: Mapping[str, Any], rung: Mapping[str, Any], W: Mapping[str, Any]) -> Json:
    """CO-10: the sides' note (how the proving is divided between them, its positions as slots),
    each side's words, and the head of their table; nothing where the board stores no sides."""
    sides, base = row.get("sides"), (rung["baseline"] or {}).get("sides")
    if not (sides and base):
        return {"note": "", "words": {}, "head": None}
    S = W["sides"]
    figs = sides["figures"]
    drawn = all(
        _has(f) and f["value"] > 0
        for k in ("prompt", "reply")
        for f in (base[k], figs[f"{k}_proving_gpu_seconds"], figs[f"{k}_proving_multiple"])
    )
    if not drawn:
        return {"note": "", "words": {}, "head": S["table"]}
    words: Json = {k: {"name": S["name"][k], "gloss": S["gloss"][k]} for k in ("prompt", "reply")}
    whole = ((rung["baseline"] or {}).get("gpu_seconds_per_reply"),
             row["figures"]["further_reply_proving_gpu_seconds"],
             row["figures"].get("further_reply_proving_multiple"))  # fmt: skip
    if all(_has(f) and f["value"] > 0 for f in whole):
        words["all"] = {"name": S["whole"], "gloss": ""}
    pos = sides.get("positions") or {}
    note = ""
    if pos.get("prompt") is not None and pos.get("reply") is not None:
        said = (S["core"] if sides.get("proving_core") else S["by_position"]).format(
            p=pos["prompt"], r=pos["reply"]
        )
        slotted = ": {prompt_positions} prompt, {reply_positions} reply"
        note = re.sub(r": \d+ prompt, \d+ reply$", slotted, _said(said))
    return {"note": note, "words": words, "head": S["table"]}


def _generation(row: Mapping[str, Any], view: Mapping[str, Any]) -> str:
    """CO-7: what generates in a phase of its own, with the publisher's words linked, where the
    row times that phase per reply token."""
    gen = view["systems"][row["system"]].get("generation")
    if not gen or not _has(row["figures"].get("generation_gpu_seconds_per_reply_token")):
        return ""
    words = html.escape(gen["words"], quote=False)
    quote = html.escape(gen["quote"], quote=False)
    return f'{words} <a data-c="qt"{to(safe_href(gen["url"]))}>“{quote}”</a>'


def _cost(row: Mapping[str, Any], view: Mapping[str, Any], W: Mapping[str, Any], n: Names) -> Json:
    rung = next(r for r in view["rungs"] if r["id"] == row["rung"])
    figs = row["figures"]
    split = row.get("further_split") or {}
    tol = split.get("tolerance")
    adapter = split.get("source") == "adapter_phases" and tol is not None
    parts = [
        figs["further_reply_proving_gpu_seconds"],
        figs["further_reply_generation_gpu_seconds"],
    ]
    # CO-9 drawn (the one-time work, then a further reply): where both and the mark are stored
    once_work, mark, total = (figs[k] for k in ("one_time_gpu_seconds", "one_time_mark_replies",
                                                "further_reply_gpu_seconds"))  # fmt: skip
    once = (_has(once_work) and _has(mark) and _has(total)
            and min(once_work["value"], total["value"]) > 0)  # fmt: skip
    split_words = W["adapter_split"].format(tol=f"{(tol or 0) * 100:g}\u00a0%")
    parts_note = ""
    if once and all(_has(f) and f["value"] >= 0 for f in parts) and adapter:
        parts_note = re.sub(r"within [\d.]+ %", "within {tolerance} %", _said(split_words))
    served = (rung["baseline"] or {}).get("gpu_seconds_per_reply")
    served_note = (
        n.scope.get(served.get("scope") or "", "") if once and served and _has(served) else ""
    )
    drawn = _rates_drawn(row, rung, W["serving_gpu"])
    tiles: list[Json] = []
    if drawn is False:
        tiles.append({"k": W["head"]["rate"], "note": _said(W["mean"]["rate"])})
    if not once and all(_has(f) for f in parts) and adapter:
        tiles.append({"k": W["head"]["parts"], "note": _said(split_words)})
    tiles += [
        {"k": W["head"][k], "note": _said(W["mean"][k])} for k in ("check-time", "proof-size")
    ]
    sides = _sides(row, rung, W)
    return {
        "parts_note": parts_note,
        "served_note": served_note,
        "routes": _said(W["routes"]),
        "sides_note": sides["note"],
        "sides_words": sides["words"],
        "tokens_note": _said(W["mean"]["rate"]) if drawn else "",
        "tiles": tiles,
        "summary": W["summary"],
        "sides_head": sides["head"],
        "generation": _generation(row, view),
    }


def _fidelity(row: Mapping[str, Any], view: Mapping[str, Any], W: Mapping[str, Any]) -> Json:
    rung = next(r for r in view["rungs"] if r["id"] == row["rung"])
    tf = rung.get("teacher_forced")
    mine = ((tf or {}).get("rows") or {}).get(row["system"]) if tf else None
    tiles: list[Json] = []
    if mine is not None and mine.get("status") == "ok":
        name = view["systems"][row["system"]]["name"]
        note = W["not_proved"] if mine.get("proved_tokens") is None else W["proved_mean"]
        tiles.append({"k": W["proofs_head"], "notes": [_said(note.format(name=name))]})
    own = row.get("fidelity")
    if own is not None and own.get("mean_prefix") is not None:
        tiles.append({"k": W["check_head"], "notes": [_said(W["check_mean"])]})
    return {"tiles": tiles, "summary": W["summary"]}


def prover_words(row: Mapping[str, Any], view: Mapping[str, Any], words: Mapping[str, Any],
                 n: Names) -> Json:  # fmt: skip
    """A row's Cost and Fidelity notes (module docstring); `words` is prover.yaml's."""
    return {"cost": _cost(row, view, words["cost"], n),
            "fidelity": _fidelity(row, view, words["fidelity"])}  # fmt: skip
