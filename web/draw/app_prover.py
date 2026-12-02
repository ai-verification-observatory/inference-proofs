"""The cards (`web/app/`): the sentences of a prover's page, read from the page the site builds.

The view holds a criterion's words as records the page builder turns into sentences (petal.py),
and the notes of Cost and Fidelity as fixed words of pages.py. The cards print the same sentences,
so they are read here from the built page (`<prover>.html`), never written a second time:

- per criterion: its one sentence, the Protects / Met needs / Has rows, the numbered items of
  each step to Met, the evidence and the reasons one gesture down, and the criteria's foot;
- the words of the trials kept outside the counted suite (words.KEPT_CHANGE, words.KEPT_MEANS);
- the notes of Cost and of Fidelity.

No grade, state, count or figure is read from here: the cards take those from the view. Where a
sentence holds a figure of the record, the figure is replaced by a slot ({batch}, {fitted},
{floor}, {bound}, {term}, {docs}, {upper}, {green}, {mean}, {tolerance}, {prompt_positions},
{reply_positions}) that the cards fill from the same record; `for_step` and `for_grade` name the
step and the grade the words were built for, and the cards print them only on that record. The
site's class names ride in `data-c`, its links in `data-to` ("checks#model", "page#checks").
"""

import html
import math
import re
from html.parser import HTMLParser

from .words import KEPT_CHANGE, KEPT_MEANS

VOID = {"br", "img", "input", "hr", "meta", "link", "wbr", "col"}
KEEP = {"p", "ul", "ol", "li", "dl", "dt", "dd", "div", "span", "a", "code", "sup", "sub", "table",
        "thead", "tbody", "tr", "th", "td", "h3", "h4", "h5", "details", "summary", "figure",
        "figcaption", "b", "i", "em", "strong", "br"}  # fmt: skip
DROPPED = ("svg", "button", "caption", "script", "style")


class Node:
    def __init__(self, tag, attrs, parent=None):
        self.tag, self.attrs, self.kids, self.parent = tag, dict(attrs), [], parent

    @property
    def cls(self):
        return (self.attrs.get("class") or "").split()

    def has(self, c):
        return c in self.cls

    def walk(self):
        for k in self.kids:
            if isinstance(k, Node):
                yield k
                yield from k.walk()

    def find_all(self, tag=None, cls=None, ident=None):
        return [n for n in self.walk()
                if (tag is None or n.tag == tag) and (cls is None or n.has(cls))
                and (ident is None or n.attrs.get("id") == ident)]  # fmt: skip

    def find(self, tag=None, cls=None, ident=None):
        found = self.find_all(tag, cls, ident)
        return found[0] if found else None

    def children(self, tag=None, cls=None):
        return [k for k in self.kids if isinstance(k, Node)
                and (tag is None or k.tag == tag) and (cls is None or k.has(cls))]  # fmt: skip

    def text(self):
        out = []
        for k in self.kids:
            if isinstance(k, Node):
                if k.tag in ("svg", "button") or k.has("sr"):
                    continue
                out.append(k.text())
            else:
                out.append(k)
        return re.sub(r"\s+", " ", "".join(out)).strip()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root", {})
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.cur.kids.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.kids.append(data)


def parse(page):
    tree = Tree()
    tree.feed(page[page.find("<main") : page.find("</main>")])
    return tree.root


def to(href):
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


def clean(node, inner=True, drop=()):
    """The markup of a node's content (or of the node itself), reduced to KEEP."""
    out = []

    def emit(n):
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
                if n.attrs.get(k):
                    a += f' {k}="{html.escape(n.attrs[k], quote=True)}"'
            out.append(f"<{n.tag}{a}>")
        for k in n.kids:
            emit(k)
        if n.tag in KEEP:
            out.append(f"</{n.tag}>")

    if inner:
        for k in node.kids:
            emit(k)
    else:
        emit(node)
    return re.sub(r"[ \t\r\n]+", " ", "".join(out)).strip()


def without_summary(details):
    details.kids = [k for k in details.kids if not (isinstance(k, Node) and k.tag == "summary")]
    return details


def criterion(r):
    """One criterion's row of the built page: its words and the grade they were built for."""
    grade = r.find("p", "crg")
    word = grade and (grade.find("a", "pvd") or grade.find(None, "pvd"))
    sentence = r.find("p", "crs")
    row = {"id": (r.attrs.get("id") or "").replace("petal-", ""),
           "grade": word.text() if word else "",
           "sentence": clean(sentence) if sentence else "",
           "kv": [], "steps": [], "extra": "", "evidence": "", "evidence_label": None,
           "why": ""}  # fmt: skip
    det = r.find("details", "crd")
    body = det and det.find("div", "crb")
    if not body:
        return row
    kv = body.find("dl", "ckv")
    if kv:
        row["kv"] = [{"k": d.find("dt").text(), "v": clean(d.find("dd"))}
                     for d in kv.children("div")]  # fmt: skip
    steps = body.find("div", "cti")
    for c in steps.children("div", "ctp") if steps else ():
        row["steps"].append([clean(li.find("span", "ctx"), drop=("ctw",))
                             for li in c.find_all("li")])  # fmt: skip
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


def criteria(sec):
    rows = [criterion(r) for r in sec.find_all("div", "crr")]
    scope = sec.find("div", None, "scope")
    d = scope and scope.find("details")
    foot = None
    if d:
        summary = d.find("summary").text()
        foot = {"summary": summary, "html": clean(without_summary(d))}
    return rows, foot


def down(sec):
    """What a section keeps one gesture down: its summary and its body."""
    found = [x for x in sec.find_all("details") if x.has("dig")]
    if not found:
        return None, None
    return found[0].find("summary").text(), found[0].find("div", "dig-in")


def cost(sec):
    out = {}
    otr = sec.find("div", "otr")
    notes = [k for k in (otr.kids if otr else ()) if isinstance(k, Node) and k.has("mean")]
    out["parts_note"] = notes[0].text() if notes else ""
    key = sec.find("dl", "otkey")
    sub = key.children("div")[0].find("span", "sub") if key and key.children("div") else None
    out["served_note"] = sub.text() if sub else ""
    cmn = sec.find("p", "cmn")
    out["routes"] = cmn.text() if cmn else ""
    out["sides_note"], out["sides_words"] = "", {}
    sides = sec.find("div", None, "sides")
    if sides:
        means = sides.find_all("span", "mean")
        out["sides_note"] = means[-1].text() if means else ""
        for r in sides.find_all("div", "sdvr"):
            gloss = r.find("span", "sdg")
            gloss = gloss.text() if gloss else ""
            name = r.find("span", "sdvn").text()
            if gloss and name.endswith(gloss):
                name = name[: len(name) - len(gloss)].strip()
            out["sides_words"][next(c for c in r.cls if c != "sdvr")] = {"name": name,
                                                                         "gloss": gloss}  # fmt: skip
    dpm = sec.find("div", "dpm")
    out["tokens_note"] = dpm.text() if dpm else ""
    tiles = sec.find("dl", "tiles")
    out["tiles"] = []
    for d in tiles.children("div") if tiles else ():
        mean = d.find("span", "mean")
        if mean and mean.text():
            out["tiles"].append({"k": d.find("dt").text(), "note": mean.text()})
    out["summary"], body = down(sec)
    out["sides_head"], out["generation"] = None, ""
    if body:
        heads = [k.text() for k in body.children("h3") if k.text().startswith("Prompt side")]
        out["sides_head"] = heads[0] if heads else None
        said = re.search(r'<span data-c="k">Generation</span> <span>(.*?)[\s\u00a0]·[\s\u00a0]'
                         r'<span data-c="fig">', clean(body))  # fmt: skip
        out["generation"] = said[1] if said else ""
    return out


def fidelity(sec):
    tiles = sec.find("dl", "tiles")
    out = []
    for d in tiles.children("div") if tiles else ():
        key = d.find("dt").text()
        notes = [s.text() for s in d.find("dd").find_all("span", "mean")]
        if key != "Proved" and notes:
            out.append({"k": key, "notes": notes})
    summary, _ = down(sec)
    return {"tiles": out, "summary": summary}


def sig(x, n):
    """x to n significant figures with thousands separators, as the cards print a figure."""
    if not x:
        return f"{0:.{n - 1}f}"
    places = n - 1 - math.floor(math.log10(abs(x)))
    return f"{round(x, places):,.{max(places, 0)}f}"


def sup(expression):
    """A bound as the page builder prints it: 2^-101 as 2<sup>\u2212101</sup>."""
    return re.sub(r"\^(-?)(\d+)",
                  lambda m: f"<sup>{'\u2212' if m[1] else ''}{m[2]}</sup>",
                  html.escape(expression, quote=False))  # fmt: skip


def slots(text, g, batch):
    """A sentence with the figures of its record `g` (a criterion of the view) replaced by slots."""
    facts = g.get("facts") or {}
    exponent = next((i for step in g.get("to_met") or () for i in step["items"]
                     if i.get("need") == "exponent"), None)  # fmt: skip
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


def kept(row):
    """The words of each trial kept outside the counted suite, by trial id."""
    out = {}
    for t in row.get("trials_kept") or ():
        changes = t.get("changes") or ()
        what = "; ".join(KEPT_CHANGE.get(k, k) for k in changes)
        note = next((KEPT_MEANS[k] for k in changes if k in KEPT_MEANS), None)
        if what:
            out[t["id"]] = {"what": what[:1].upper() + what[1:], **({"note": note} if note else {})}
    return out


def words(page, row):
    """The sentences of the built page `page` of the board row `row` (module docstring)."""
    root = parse(page)
    batch = (row.get("proving_batch") or {}).get("replies")
    by_id = {g["id"]: g for g in row["glyph"]}
    rows, foot = criteria(root.find("section", None, "glyph"))
    out = {"criteria": {"rows": [], "foot": foot}, "checks": {"kept": kept(row)}}
    for r in rows:
        g = by_id.get(r["id"])
        if g is None:
            continue
        out["criteria"]["rows"].append({
            "id": r["id"], "for_step": g["step"], "for_grade": r["grade"],
            "sentence": slots(r["sentence"], g, batch),
            "kv": [{"k": x["k"], "v": slots(x["v"], g, batch)} for x in r["kv"]],
            "steps": [[slots(i, g, batch) for i in step] for step in r["steps"]],
            "extra": r["extra"], "evidence": r["evidence"],
            "evidence_label": r["evidence_label"], "why": r["why"],
        })  # fmt: skip
    c = cost(root.find("section", None, "cost"))
    c["parts_note"] = re.sub(r"within [\d.]+ %", "within {tolerance} %", c["parts_note"])
    c["sides_note"] = re.sub(r": \d+ prompt, \d+ reply$",
                             ": {prompt_positions} prompt, {reply_positions} reply",
                             c["sides_note"])  # fmt: skip
    out["cost"] = c
    out["fidelity"] = fidelity(root.find("section", None, "fidelity"))
    return out
