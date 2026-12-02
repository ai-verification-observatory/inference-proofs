"""What the criteria and the pages share of a row: a file of the repository linked, a row's model,
a system's name, a proved copy and its bits in words. Moved from web/draw/chrome.py and ladder.py.
"""

from typing import Any

from . import state as S
from .words import FORMAT_WORD, PROVED_HEAD, sig

CHECKS_PAGE = "/checks"  # what each of the six checks tests, the order rule, what is not tested


def link(path: Any) -> str:
    """A file of the repository, linked at the branch the site is built from."""
    return f"{S.REPO_URL}/blob/{S.LINK_REF}/{path}"


def rung_of(row: Any) -> Any:
    return next(r for r in S.V["rungs"] if r["id"] == row["rung"])


def name_of(row: Any) -> Any:
    return S.V["systems"][row["system"]]["name"]


def bits_words(bits: Any) -> str:
    """Weight bits at 3 significant digits, whole when integral ("4.84", "8")."""
    return f"{bits:,.0f}" if float(bits).is_integer() else sig(bits, 3)


def proved_words(row: Any) -> str:
    """What the row proves (RFC-0018 SI-9, amended 2026-11-16): its weight bits from the workload
    record and its number format from the properties file, where that records one (never
    inferred from a format's name), then its activations, the part of the weights the bits cover
    where they cover a part, and "number format not stated" where the publisher states none:
    "proved: 4.84-bit integer weights, integer activations". Printed on the system page (the
    Fidelity block's Proved line, the Fidelity criterion), not on the ladder since 2026-11-23
    (Q54). "" where the row has no precision record."""
    p = row.get("precision") or {}
    if not p:
        return ""
    fmt = p.get("number_format") or {}
    w, a = (
        FORMAT_WORD.get((fmt.get(k) or {}).get("value", "")) for k in ("weights", "activations")
    )
    bits = p.get("bits")
    head = f"{bits_words(bits)}-bit " if isinstance(bits, int | float) else ""
    said = f"{PROVED_HEAD}: {head}{w + ' ' if w else ''}weights"
    if a:
        said += f", {a} activations"
    if p.get("bits_covers") == "part":
        said += ", for part of the weights"
    if fmt and not (w and a):  # recorded, and the publisher states no format for a part
        said += (
            "; number format not stated"
            if not (w or a)
            else f"; {'activations' if w else 'weights'}' format not stated"
        )
    return said
