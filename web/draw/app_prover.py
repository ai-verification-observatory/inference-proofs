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

import re

from iproofs.site.criteria.cards import Node, clean, criteria_words, parse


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


def words(page, row):
    """The sentences of the built page `page` of the board row `row` (module docstring): the
    criteria and kept trials from the harness (criteria.cards), Cost and Fidelity from the page."""
    root = parse(page[page.find("<main") : page.find("</main>")])
    out = criteria_words(row)
    c = cost(root.find("section", None, "cost"))
    c["parts_note"] = re.sub(r"within [\d.]+ %", "within {tolerance} %", c["parts_note"])
    c["sides_note"] = re.sub(r": \d+ prompt, \d+ reply$",
                             ": {prompt_positions} prompt, {reply_positions} reply",
                             c["sides_note"])  # fmt: skip
    out["cost"] = c
    out["fidelity"] = fidelity(root.find("section", None, "fidelity"))
    return out
