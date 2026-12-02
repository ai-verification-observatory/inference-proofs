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

from pathlib import Path

from iproofs.site import cards, learn
from iproofs.site.cards import RULE, as_json

from . import app_prover, app_rules
from . import state as S
from .chrome import font_faces
from .words import NAMES

ROOT = Path(__file__).resolve().parents[2]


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
        "learn.json": as_json(learn.learn_words(ROOT, S.V, NAMES)),
        "rules.json": as_json(app_rules.words(built, provers)),
        "note.json": as_json(None),
    }  # fmt: skip
    for name, text in files.items():
        S.WRITE_TEXT(data / name, text)
    return [data / name for name in files]
