"""The cards (`web/app/`): a second front on the same view, written beside the pages.

`web/app/` holds a one-page front (React and TypeScript, built with Vite: web/README.md) that
shows each prover as a card: the provers by model, a prover's page at depth, Learn as one request
followed step by step, and the rules. It prints the figures of a board built by the further-reply
rule (RFC-0018 CO-9), so `write` does nothing for a board built by another rule, and the committed
site of v1.0 has none.

For a further-reply board `write` puts the data the app is drawn from into `<out>/app/data/`; the
app itself is built by Node from that data (`npm run cards:build` with CARDS_DATA and CARDS_OUT,
which preview/build.py runs), never by this build:

- data/fonts.css: the site's faces, from fonts/faces.json;
- data/view.json: the view the pages are drawn from, whole;
- data/ip.json: that view reduced to what a card prints (`summary`). Every figure is a
  value the board stores, copied with its unit, n and range, or null with its reason in the
  site's words;
- data/prover.json, data/learn.json, data/rules.json: the site's own sentences, read from the pages just
  built (app_prover, `learn_words`, app_rules), so no sentence is written twice;
- data/note.json: what the build says about its own data, null here. A build on
  records that are not a release's (preview/build.py) writes its note there, and the cards print it.

No page links to the cards. The committed `web/app/data/` is preview/build.py's, on the development
sessions of the release after v1.0: a preview deployment serves the cards from it (assets.mjs),
production never does.
"""

import html
import re

from iproofs.site import cards
from iproofs.site.cards import RULE, as_json

from . import app_prover, app_rules
from . import state as S
from .chrome import font_faces
from .words import NAMES

GRADES = NAMES.grades
CHECKS = tuple(NAMES.check)
CRITERIA = tuple(NAMES.criterion)


def plain(markup):
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", markup))).strip()


def learn_words(checks_page):
    """What Learn prints from the Checks page: each check's sentence and rule, the causes of a
    check not decided, how three figures are taken, the cost rule, each criterion's paragraph
    and grade rules."""
    blocks = {}
    for found in re.finditer(r'<div class="chk" id="([^"]+)">(.*?)</dl>', checks_page, flags=re.S):
        body = found[2]
        says = re.search(r'<p class="ckp">(.*?)</p>', body, flags=re.S)
        term = re.search(r'<p class="cterm">(.*?)</p>', body, flags=re.S)
        rows = [(plain(a), plain(b)) for a, b in
                re.findall(r"<div[^>]*><dt>(.*?)</dt><dd>(.*?)</dd></div>", body, flags=re.S)]  # fmt: skip
        blocks[found[1]] = {"says": plain(says[1]) if says else "",
                            "term": plain(term[1]) if term else "",
                            "lead": next((b for a, b in rows if a == ""), ""),
                            "rows": {a: b for a, b in rows if a}}  # fmt: skip

    def passage(ident):
        return plain(
            re.search(rf'<p class="rd" id="{ident}">(.*?)</p>', checks_page, flags=re.S)[1]
        )

    return {
        "source": "web/checks.html",
        "passages": {"passed": passage("passed"), "not_tested": passage("not-tested"),
                     "binding": passage("binding")},
        "checks": {k: {"says": blocks[k]["says"], "passes": blocks[k]["rows"].get("passes", ""),
                       "fails": blocks[k]["rows"].get("fails", "")} for k in CHECKS},
        "undecided": {"lead": blocks["undecided"]["lead"], "causes": blocks["undecided"]["rows"]},
        "figures": {k: blocks[k]["lead"] for k in ("check-time", "proof-size", "fidelity-figure")},
        "cost": blocks["multiple"]["rows"],
        "criteria": {k: {"term": blocks[k]["term"], "lead": blocks[k]["lead"],
                         "protects": blocks[k]["rows"].get("protects", ""),
                         "question": blocks[k]["rows"].get("question", ""),
                         "grades": {g: blocks[k]["rows"][g] for g in GRADES
                                    if g in blocks[k]["rows"]}} for k in CRITERIA},
    }  # fmt: skip


def write(pages):
    """Write the cards for the view into `<out>/app/` (module docstring); `pages` is what the
    build just drew, by file. Returns the files written, none for a board of another rule."""
    if S.V.get("cost_rule") != RULE:
        return []
    built = {path.stem: text for path, text in pages.items()}
    provers = {page: row["system"] for page, row in S.PAGE.items()}
    if len(set(provers.values())) != len(provers):
        raise RuntimeError("the cards name a prover by its system: two rows share one")
    data = S.HERE / "app" / "data"
    data.mkdir(parents=True, exist_ok=True)
    files = {
        "fonts.css": font_faces("../../fonts/", site=True) + "\n",
        "view.json": as_json(S.V),
        "ip.json": as_json(cards.summary(S.V, NAMES)),
        "prover.json": as_json({system: app_prover.words(built[page], S.PAGE[page])
                             for page, system in provers.items()}),
        "learn.json": as_json(learn_words(built["checks"])),
        "rules.json": as_json(app_rules.words(built, provers)),
        "note.json": as_json(None),
    }  # fmt: skip
    for name, text in files.items():
        S.WRITE_TEXT(data / name, text)
    return [data / name for name in files]
