"""A row's criteria as the cards hold them (web/app/src/data/prover.ts): the Criteria section
`petal` draws for the row, reduced to the markup the cards keep (KEEP), each link stored with where
it leads (`data-to`) and the site's class names in `data-c`; a criterion's figures replaced by slots
the cards fill from the same record (`slots`); and the words of the trials kept outside the
counted suite (`kept`). No grade, state, count or figure is read from the markup: the cards take
those from the view.

Moved from web/draw/app_prover.py, which read the same sections from a built page."""

import html
import math
import re
from collections.abc import Iterable, Iterator, Mapping
from html.parser import HTMLParser
from typing import Any

from .petal import criteria_section, scope_head_html
from .words import KEPT_CHANGE, KEPT_MEANS

VOID = {"br", "img", "input", "hr", "meta", "link", "wbr", "col"}


KEEP = {
    "p",
    "ul",
    "ol",
    "li",
    "dl",
    "dt",
    "dd",
    "div",
    "span",
    "a",
    "code",
    "sup",
    "sub",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "h3",
    "h4",
    "h5",
    "details",
    "summary",
    "figure",
    "figcaption",
    "b",
    "i",
    "em",
    "strong",
    "br",
}


DROPPED = ("svg", "button", "caption", "script", "style")


class Node:
    def __init__(
        self, tag: str, attrs: Iterable[tuple[str, str | None]], parent: "Node | None" = None
    ) -> None:
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.kids: list[Node | str] = []

    @property
    def cls(self) -> list[str]:
        return (self.attrs.get("class") or "").split()

    def has(self, c: str) -> bool:
        return c in self.cls

    def walk(self) -> Iterator["Node"]:
        for k in self.kids:
            if isinstance(k, Node):
                yield k
                yield from k.walk()

    def find_all(
        self, tag: str | None = None, cls: str | None = None, ident: str | None = None
    ) -> list["Node"]:
        return [
            n
            for n in self.walk()
            if (tag is None or n.tag == tag)
            and (cls is None or n.has(cls))
            and (ident is None or n.attrs.get("id") == ident)
        ]

    def find(self, tag: str | None = None, cls: str | None = None, ident: str | None = None) -> Any:
        """The first node found, or None (Any: the readers below chain on what a drawn row
        holds)."""
        found = self.find_all(tag, cls, ident)
        return found[0] if found else None

    def children(self, tag: str | None = None, cls: str | None = None) -> list["Node"]:
        return [
            k
            for k in self.kids
            if isinstance(k, Node) and (tag is None or k.tag == tag) and (cls is None or k.has(cls))
        ]

    def text(self) -> str:
        out: list[str] = []
        for k in self.kids:
            if isinstance(k, Node):
                if k.tag in ("svg", "button") or k.has("sr"):
                    continue
                out.append(k.text())
            else:
                out.append(k)
        return re.sub(r"\s+", " ", "".join(out)).strip()


class Tree(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Node("root", {})
        self.cur = self.root

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        n = Node(tag, attrs, self.cur)
        self.cur.kids.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_endtag(self, tag: str) -> None:
        n: Node | None = self.cur
        while n is not None and n is not self.root and n.tag != tag:
            n = n.parent
        if n is not None and n is not self.root and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data: str) -> None:
        self.cur.kids.append(data)


def parse(markup: str) -> Node:
    """The tree of a piece of markup."""
    tree = Tree()
    tree.feed(markup)
    return tree.root


def to(href: str) -> str:
    """A link of the site as the attributes the cards resolve."""
    if href.startswith("http"):
        return f' href="{html.escape(href, quote=True)}" target="_blank" rel="noopener noreferrer"'
    m = re.match(r"^/([a-z-]*)#(.+)$", href)
    if m:
        return f' data-to="{html.escape((m[1] or "model") + "#" + m[2], quote=True)}"'
    if href.startswith("#"):
        return f' data-to="page{html.escape(href, quote=True)}"'
    if href.startswith("/"):
        return f' data-to="{html.escape(href[1:] + "#", quote=True)}"'
    return ""


def clean(node: Node, inner: bool = True, drop: tuple[str, ...] = ()) -> str:
    """The markup of a node's content (or of the node itself), reduced to KEEP."""
    out: list[str] = []

    def emit(n: Node | str) -> None:
        if isinstance(n, str):
            out.append(html.escape(n, quote=False))
            return
        if n.tag in DROPPED or n.has("sr") or any(n.has(c) for c in drop):
            return
        if n.tag == "br":
            out.append("<br>")
            return
        if n.tag in KEEP:
            a = f' data-c="{html.escape(" ".join(n.cls), quote=True)}"' if n.cls else ""
            if n.tag == "a":
                a += to(n.attrs.get("href") or "")
            for k in ("colspan", "data-l", "data-h"):
                if v := n.attrs.get(k):
                    a += f' {k}="{html.escape(v, quote=True)}"'
            out.append(f"<{n.tag}{a}>")
        for kid in n.kids:
            emit(kid)
        if n.tag in KEEP:
            out.append(f"</{n.tag}>")

    if inner:
        for k in node.kids:
            emit(k)
    else:
        emit(node)
    return re.sub(r"[ \t\r\n]+", " ", "".join(out)).strip()


def without_summary(details: Node) -> Node:
    details.kids = [k for k in details.kids if not (isinstance(k, Node) and k.tag == "summary")]
    return details


def criterion(r: Node) -> dict[str, Any]:
    """One criterion's row of the built page: its words and the grade they were built for."""
    grade = r.find("p", "crg")
    word = grade and (grade.find("a", "pvd") or grade.find(None, "pvd"))
    sentence = r.find("p", "crs")
    row: dict[str, Any] = {
        "id": (r.attrs.get("id") or "").replace("petal-", ""),
        "grade": word.text() if word else "",
        "sentence": clean(sentence) if sentence else "",
        "kv": [],
        "steps": [],
        "extra": "",
        "evidence": "",
        "evidence_label": None,
        "why": "",
    }
    det = r.find("details", "crd")
    body = det and det.find("div", "crb")
    if not body:
        return row
    kv = body.find("dl", "ckv")
    if kv:
        row["kv"] = [
            {"k": d.find("dt").text(), "v": clean(d.find("dd"))} for d in kv.children("div")
        ]
    steps = body.find("div", "cti")
    for c in steps.children("div", "ctp") if steps else ():
        row["steps"].append(
            [clean(li.find("span", "ctx"), drop=("ctw",)) for li in c.find_all("li")]
        )
    mid = body.find("div", "crbm")
    row["extra"] = "".join(
        clean(k, inner=False)
        for k in (mid.kids if mid else ())
        if isinstance(k, Node) and not any(k.has(c) for c in ("cti", "crw", "cfc", "cro"))
    )
    cro = body.find("div", "cro")
    ev = cro and cro.find("details", "cev")
    why = cro and cro.find("details", "pfull")
    if ev:
        inner = ev.find("div", "cevb")
        row["evidence"] = clean(inner) if inner else clean(ev)
        row["evidence_label"] = ev.find("summary").text()
    if why:
        row["why"] = clean(without_summary(why))
    return row


def criteria(sec: Node) -> tuple[list[dict[str, Any]], dict[str, str] | None]:
    rows = [criterion(r) for r in sec.find_all("div", "crr")]
    scope = sec.find("div", None, "scope")
    d = scope and scope.find("details")
    foot = None
    if d:
        summary = d.find("summary").text()
        foot = {"summary": summary, "html": clean(without_summary(d))}
    return rows, foot


def sig(x: float, n: int) -> str:
    """x to n significant figures with thousands separators, as the cards print a figure."""
    if not x:
        return f"{0:.{n - 1}f}"
    places = n - 1 - math.floor(math.log10(abs(x)))
    return f"{round(x, places):,.{max(places, 0)}f}"


def sup(expression: str) -> str:
    """A bound as the page builder prints it: 2^-101 as 2<sup>\u2212101</sup>."""
    return re.sub(
        r"\^(-?)(\d+)",
        lambda m: f"<sup>{'\u2212' if m[1] else ''}{m[2]}</sup>",
        html.escape(expression, quote=False),
    )


def slots(text: str, g: Mapping[str, Any], batch: int | None) -> str:
    """A sentence with the figures of its record `g` (a criterion of the view) replaced by slots."""
    facts = g.get("facts") or {}
    exponent = next(
        (i for step in g.get("to_met") or () for i in step["items"] if i.get("need") == "exponent"),
        None,
    )
    if batch is not None:
        text = text.replace(f"{batch}-reply", "{batch}-reply")
    text = re.sub(r"\((\d+) today\)", "({fitted} today)", text)
    if exponent:
        text = text.replace(f"2<sup>\u2212{exponent['floor']}</sup>", "2<sup>\u2212{floor}</sup>")
    if facts.get("expression"):
        text = text.replace(sup(facts["expression"]), "{bound}")
    if exponent and len(exponent.get("terms") or ()) == 1:
        text = text.replace(f"2<sup>\u2212{exponent['terms'][0]}</sup>", "2<sup>\u2212{term}</sup>")
    text = re.sub(r"We read (\d+) documents", "We read {docs} documents", text)
    text = re.sub(r"the (\d+) documents we read", "the {docs} documents we read", text)
    for key, digits in (("upper", (3, 4)), ("green", (4, 3))):
        if isinstance(facts.get(key), dict) and facts[key].get("value") is not None:
            for n in digits:
                text = text.replace(sig(facts[key]["value"], n) + " ", f"{{{key}}} ")
    if isinstance(facts.get("mean"), int | float):
        text = text.replace(sig(facts["mean"], 4) + " ", "{mean} ")
    return text


def kept(row: Any) -> Any:
    """The words of each trial kept outside the counted suite, by trial id."""
    out = {}
    for t in row.get("trials_kept") or ():
        changes = t.get("changes") or ()
        what = "; ".join(KEPT_CHANGE.get(k, k) for k in changes)
        note = next((KEPT_MEANS[k] for k in changes if k in KEPT_MEANS), None)
        if what:
            out[t["id"]] = {"what": what[:1].upper() + what[1:], **({"note": note} if note else {})}
    return out


def criteria_words(row: Mapping[str, Any]) -> dict[str, Any]:
    """A row's criteria and the trials kept outside its counted suite, as the cards hold them
    (prover.json's `criteria` and `checks`): the Criteria section drawn for the row, read back as
    the cards' markup, each criterion's figures as slots, and the grade the words were drawn for
    (`for_step`, `for_grade`), so the cards print them only on that record."""
    batch = (row.get("proving_batch") or {}).get("replies")
    by_id = {g["id"]: g for g in row["glyph"]}
    rows, foot = criteria(parse(criteria_section(row, scope_head_html(row))))
    out: list[dict[str, Any]] = []
    for r in rows:
        g = by_id.get(r["id"])
        if g is None:
            continue
        out.append(
            {
                "id": r["id"],
                "for_step": g["step"],
                "for_grade": r["grade"],
                "sentence": slots(r["sentence"], g, batch),
                "kv": [{"k": x["k"], "v": slots(x["v"], g, batch)} for x in r["kv"]],
                "steps": [[slots(i, g, batch) for i in step] for step in r["steps"]],
                "extra": r["extra"],
                "evidence": r["evidence"],
                "evidence_label": r["evidence_label"],
                "why": r["why"],
            }
        )
    return {"criteria": {"rows": out, "foot": foot}, "checks": {"kept": kept(row)}}
