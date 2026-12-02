"""The cards (`web/app/`): the site's own words for the rules, read from the pages it builds.

The Rules place of the cards prints the Checks page, the comparison article, the mandate, the
glossary and the Autoresearch page. Their text is written once, by the page builder; `words` reads
it from the built pages (PAGES), so nothing here is typed a second time. Figures the article
pages copy from the board (tables and drawings) are left out: the cards draw those from the view.

Inline markup kept: <a>, <b>, <i>, <code>, <sup>, <span class="rules-nw">, and a grade named in
the text as <span data-grade="Met"></span>. A link is stored with where it leads:
    data-t="rule" data-to="<anchor of the Checks page>"   data-t="compare" data-to="<part>"
    data-t="about" data-to="<anchor>"                     data-t="term" data-to="<glossary anchor>"
    data-t="read" data-to="<article>[#part]"              data-t="prover" | "model" | "learn" | "home"
    data-t="ext" href="https://..."
"""

import html
import re
from html.parser import HTMLParser

PAGES = ("checks", "method", "mandate", "glossary", "autoresearch")
VOID = {"br", "img", "input", "meta", "link", "hr", "rect", "path", "line", "circle", "col"}
PROVERS: dict = {}  # page id -> system id, set by `words`


class Node:
    def __init__(self, tag, attrs=None, parent=None):
        self.tag, self.attrs, self.parent, self.kids = tag, dict(attrs or {}), parent, []

    def cls(self):
        return (self.attrs.get("class") or "").split()

    def has(self, c):
        return c in self.cls()

    def walk(self):
        for k in self.kids:
            if isinstance(k, Node):
                yield k
                yield from k.walk()

    def all(self, tag=None, c=None):
        return [n for n in self.walk() if (tag is None or n.tag == tag) and (c is None or n.has(c))]

    def one(self, tag=None, c=None):
        r = self.all(tag, c)
        return r[0] if r else None

    def children(self, tag=None, c=None):
        return [
            k
            for k in self.kids
            if isinstance(k, Node) and (tag is None or k.tag == tag) and (c is None or k.has(c))
        ]

    def text(self):
        out = []
        for k in self.kids:
            if isinstance(k, Node):
                if k.has("sr"):
                    continue
                out.append(k.text())
            else:
                out.append(k)
        return "".join(out)


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root")
        self.at = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.at)
        self.at.kids.append(n)
        if tag not in VOID:
            self.at = n

    def handle_startendtag(self, tag, attrs):
        self.at.kids.append(Node(tag, attrs, self.at))

    def handle_endtag(self, tag):
        n = self.at
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.at = n.parent

    def handle_data(self, data):
        self.at.kids.append(data)


def page(text):
    t = Tree()
    t.feed(re.search(r"<main.*?</main>", text, re.S).group(0))
    return t.root


def clean(t):
    return re.sub(r"\s+", " ", t).strip()


def esc(t):
    return html.escape(t, quote=True)


# a page of the site -> (the kind of link the cards draw, the anchor when the link names none)
PLACES = {"checks": ("rule", "checks"), "method": ("compare", ""), "mandate": ("about", ""),
          "glossary": ("term", ""), "learn": ("learn", ""), "autoresearch": ("auto", "")}  # fmt: skip


def link(href, here):
    """Where a link of the site leads, as the cards resolve it."""
    if href.startswith("http"):
        return {"t": "ext", "href": href}
    path, _, frag = href.partition("#")
    path = path.strip("/")
    if path == "" and not frag:
        return {"t": "home"}
    if path == "" and href.startswith("/#"):
        return {"t": "model", "to": frag}
    path = path or here  # an anchor of the page itself
    if path in PLACES:
        kind, default = PLACES[path]
        return {"t": kind, "to": frag or default}
    if path in PROVERS:
        return {"t": "prover", "to": PROVERS[path]}
    return {"t": "read", "to": path + ("#" + frag if frag else "")}


SHORT = {}  # glossary anchor -> the short definition the site carries on a term in running text


WRAP = {"strong": "b", "em": "i", "code": "code", "sup": "sup"}


def anchor(k, body, here):
    to = link(k.attrs.get("href", ""), here)
    if k.has("df") and k.attrs.get("data-d") and to["t"] == "term":
        SHORT.setdefault(to["to"], clean(k.attrs["data-d"]))
    at = (
        f' data-t="{to["t"]}"'
        + (f' data-to="{esc(to["to"])}"' if to.get("to") else "")
        + (f' href="{esc(to["href"])}"' if to.get("href") else "")
    )
    return f"<a{at}>{body}</a>"


def marked(k, body, here):
    """One element of running text, in the markup the cards keep."""
    if k.tag == "a":
        return anchor(k, body, here)
    if k.tag in WRAP:
        return f"<{WRAP[k.tag]}>{body}</{WRAP[k.tag]}>"
    if k.tag == "span" and k.has("schip"):
        return f'<span data-grade="{esc(clean(k.text()))}"></span>'
    if k.tag == "span" and k.has("nw"):
        return f'<span class="rules-nw">{body}</span>'
    return body


def inline(node, here):
    out = []
    for k in node.kids:
        if not isinstance(k, Node):
            out.append(esc(k))
        elif k.has("sr") or k.tag in ("svg", "ul", "ol"):
            continue
        elif not (k.has("rl") and k.tag in ("a", "span")):
            out.append(marked(k, inline(k, here), here))
    return re.sub(r"\s+", " ", "".join(out))


def tidy(h):
    return re.sub(r"^\s+|\s+$", "", h)


def sources(dt, here):
    """The source a row names beside its label: [{label, href}]."""
    out = []
    for n in dt.all(c="rl"):
        if n.tag == "a":
            out.append({"label": clean(n.text()), "href": n.attrs.get("href", "")})
        else:
            pre = clean("".join(k for k in n.kids if not isinstance(k, Node))).strip(" ,")
            links = [
                {"label": clean(a.text()), "href": a.attrs.get("href", "")} for a in n.all("a")
            ]
            if pre and links:
                links[0]["label"] = pre + ", " + links[0]["label"]
            out += links
    return out


def rows(dl, here):
    out = []
    for d in dl.children("div"):
        dt, dd = d.one("dt"), d.one("dd")
        if dt is None or dd is None:
            continue
        chip = dt.one("span", "schip")
        label = clean(
            "".join(
                k if not isinstance(k, Node) else ("" if (k.has("rl") or k.has("sr")) else k.text())
                for k in dt.kids
            )
        )
        r = {"k": label}
        if d.attrs.get("id"):
            r["id"] = d.attrs["id"]
        if chip is not None:
            r["grade"] = clean(chip.text())
        a = next((k for k in dt.children("a") if not k.has("rl")), None)
        if a is not None:
            r["klink"] = link(a.attrs.get("href", ""), here)
        src = sources(dt, here)
        if src:
            r["src"] = src
        ul = dd.one("ul")
        if ul is not None:
            r["list"] = [tidy(inline(li, here)) for li in ul.children("li")]
        h = tidy(inline(dd, here))
        if h:
            r["h"] = h
        out.append(r)
    return out


def entries(sec, here):
    out = []
    for c in sec.all("div", "chk"):
        e = {"name": clean(c.one("h3").text()), "rows": []}
        if c.attrs.get("id"):
            e["id"] = c.attrs["id"]
        lead, term = c.one("p", "ckp"), c.one("p", "cterm")
        if lead is not None:
            e["lead"] = tidy(inline(lead, here))
        if term is not None:
            e["term"] = clean(term.text())
        dl = c.one("dl")
        if dl is not None:
            e["rows"] = rows(dl, here)
        out.append(e)
    return out


def sections(root, here):
    out = []
    for s in root.all("section", "blk"):
        sec = {
            "id": s.attrs["id"],
            "title": clean(s.one("h2").text()),
            "lead": [],
            "entries": entries(s, here),
            "rows": [],
        }
        for p in s.children("p", "rd"):
            if p.has("slg"):
                sec["scale"] = [clean(x.text()) for x in p.all("span", "schip")]
                continue
            h = tidy(inline(p, here))
            if h:
                sec["lead"].append({"h": h, **({"id": p.attrs["id"]} if p.attrs.get("id") else {})})
        for dl in s.children("dl"):
            sec["rows"] += rows(dl, here)
        t = s.one("table")
        if t is not None:
            sub = s.one("h3", "sub-h")
            sec["table"] = {
                "id": sub.attrs.get("id"),
                "title": clean(sub.text()),
                "head": [clean(th.text()) for th in t.one("thead").all("th")],
                "rows": [
                    [tidy(inline(td, here)) for td in tr.children("td")]
                    for tr in t.one("tbody").all("tr")
                ],
            }
        out.append(sec)
    return out


def article(art, here):
    """An article page: the paragraphs before the first h2, then its parts."""
    intro, parts, cur = [], [], None
    for k in art.kids:
        if not isinstance(k, Node):
            continue
        blocks = intro if cur is None else cur["blocks"]
        if k.tag == "h2":
            cur = {"id": k.attrs.get("id"), "name": clean(k.text()), "blocks": []}
            parts.append(cur)
        elif k.tag == "p":
            blocks.append({"t": "p", "h": tidy(inline(k, here))})
        elif k.tag in ("ul", "ol"):
            blocks.append({"t": "ul", "items": [tidy(inline(li, here)) for li in k.children("li")]})
        elif k.tag == "aside":
            ps = k.children("p")
            blocks.append(
                {
                    "t": "note",
                    "title": clean(ps[0].text()),
                    "h": [tidy(inline(p, here)) for p in ps[1:]],
                }
            )
        elif k.tag == "figure":
            # a figure copied from the board: only its place and its caption are kept, the cards draw it from the view
            cap = k.one("figcaption")
            blocks.append(
                {
                    "t": "fig",
                    "id": k.attrs.get("id"),
                    **({"cap": tidy(inline(cap, here))} if cap is not None else {}),
                }
            )
        elif k.tag == "div" and k.has("lcells"):
            blocks.append(
                {
                    "t": "cells",
                    "items": [
                        {
                            "n": clean(c.one("p", "lcn").text()),
                            "id": c.one("h3").attrs.get("id"),
                            "name": clean(c.one("h3").text()),
                            "h": tidy(
                                inline(next(p for p in c.children("p") if not p.has("lcn")), here)
                            ),
                        }
                        for c in k.children("section")
                    ],
                }
            )
    return intro, parts


def words(pages, provers):
    """The rules of the built pages `pages` (name -> its HTML); `provers`: page id -> system id."""
    PROVERS.clear()
    PROVERS.update(provers)
    SHORT.clear()
    R = {"pages": list(PAGES)}

    c = page(pages["checks"])
    R["checks"] = {"title": clean(c.one("h1").text()), "sections": sections(c, "checks")}

    m = page(pages["method"])
    intro, parts = article(m.one("article"), "method")
    R["method"] = {
        "title": clean(m.one("h1").text()),
        "summary": clean(m.one("p", "lt-s").text()),
        "intro": intro,
        "parts": parts,
    }

    d = page(pages["mandate"])
    R["mandate"] = {"belief": clean(d.one("h1").text()), "sections": sections(d, "mandate")}

    g = page(pages["glossary"])
    terms = []
    for t in g.all("div", "term"):
        h3 = t.one("h3")
        terms.append(
            {
                "id": h3.attrs["id"],
                "name": clean(h3.text()),
                "h": " ".join(tidy(inline(p, "glossary")) for p in t.children("p")),
            }
        )
    R["glossary"] = {
        "title": clean(g.one("h1").text()),
        "summary": clean(g.one("p", "lt-s").text()),
        "terms": terms,
    }

    a = page(pages["autoresearch"])
    intro, parts = article(a.one("article"), "autoresearch")
    x = a.one("div", "arx")
    loop = x.one("section", "arx-loop")
    trs = loop.one("tbody").all("tr")
    R["autoresearch"] = {
        "title": clean(a.one("h1").text()),
        "soon": clean(a.one("span", "soon").text()),
        "summary": clean(a.one("p", "lt-s").text()),
        "mock": {
            "label": x.attrs.get("aria-label"),
            "app": clean(x.one("span", "arx-app").text()),
            "path": tidy(inline(x.one("span", "arx-path"), "autoresearch")),
            "note": clean(x.one("span", "arx-mock").text()),
            "heads": [clean(p.text()) for p in x.all("p", "arx-h")],
            "statement": tidy(inline(x.one("p", "arx-st"), "autoresearch")),
            "code": x.one("pre").text(),
            "facts": [
                {"k": clean(dv.one("dt").text()), "v": clean(dv.one("dd").text())}
                for dv in x.one("dl").children("div")
            ],
            "cells": [(i.attrs.get("class") or "") for i in x.one("p", "arx-cells").children("i")],
            "head": [
                clean(th.text())
                or clean(
                    "".join(
                        s.text()
                        if False
                        else "".join(str(z) for z in s.kids if not isinstance(z, Node))
                        for s in th.all("span", "sr")
                    )
                )
                for th in loop.one("thead").all("th")
            ],
            "rows": [
                {
                    "state": (tr.attrs.get("class") or ""),
                    "n": clean(tr.one("td", "arn").text()),
                    "variant": clean(tr.one("th").text()),
                    "verdict": clean(tr.one("td", "arv").text()),
                    "nil": [
                        bool(td.one("span", "nil"))
                        for td in tr.children("td")
                        if td.attrs.get("data-h")
                    ],
                    "nil_words": next(
                        (
                            clean("".join(str(z) for z in s.kids if not isinstance(z, Node)))
                            for s in tr.all("span", "sr")
                        ),
                        "",
                    ),
                    "kept": clean(tr.one("td", "ark").text()),
                }
                for tr in trs
            ],
        },
        "intro": intro,
        "parts": parts,
    }

    for t in R["glossary"]["terms"]:
        if t["id"] in SHORT:
            t["short"] = SHORT[t["id"]]
    return R
