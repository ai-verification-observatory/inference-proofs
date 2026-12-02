"""MADE OF WORDS: the renderer of the public site (RFC-0018 §Site).

`iproofs site build` computes every value the pages print into a view
(`iproofs.site.view.site_view`, from the level file, the newest Level 1 release's board file or
one given for a preview, the claim cards and `_data/facts.json`) and calls
`render(view, out, write_json=..., write_text=...)`. The renderer opens no data file and types no
number: every value, label, pin and hash comes from the view. It holds the drawing and the fixed
words the pages print for stored ids (checks, states, causes, scopes, grades, tiers, null
reasons, units). Standard library only.

`render` writes into `out`: the pages (the overview, one per row of the board, the checks page,
the mandate, the overview page, the autoresearch page, the Learn pages, 404), search.json, the preview-card sources and icon in og/, the @font-face block in words.css,
vercel.json (headers with the inline script's hash, redirects, cache rules) and the contrast
table in README.md when `out` holds one. The static assets (words.css, words.js, fonts/,
og/*.png, og/cards.json) are in `out` before it runs.

This module is the entry point: it reads the view into the build's state (`setup`), checks that
`out` holds no page or card source the build no longer writes (`check_stale`) and writes the
files (`render`). The drawing is in the package draw/ beside it, in this order of imports:
state (what `setup` reads), words (fixed words, numbers as shown), inks (contrast checks), hexagon
(the glyph's geometry), mark (the turnstile, the lockup, the token cells), plots (a system
page's bars and fidelity tracks), chrome (header, footer, page frame, fonts, share tags), ladder (the
home), pages (system pages, checks, mandate, 404), overview (every system on one drawing), figures and learn (the Learn pages: what they draw,
then their text), outputs (search.json, vercel.json, og/ sources, the fonts block, the README
table) and app (the cards of `web/app/`, written into `out`/app for a board built by the
further-reply rule: their data, and the site's sentences read from the pages just drawn by
app_prover and app_rules). Every name of those modules reads as `build.<name>` too.
"""

import importlib
import importlib.util
import json
import pathlib
import re
import sys
import types

from iproofs.site.criteria import shared
from iproofs.site.criteria import state as criteria_state
from iproofs.site.criteria.words import e

PARTS = ("state", "words", "inks", "hexagon", "mark", "plots", "chrome", "ladder", "pages",
         "overview", "figures", "learn", "outputs", "app")  # fmt: skip


def _load_draw():
    """The package draw/, loaded afresh under the name `_web_draw` and removed from sys.modules
    once its modules are in. Nothing is looked up on sys.path, so the build runs its own tree's
    code (under `python -I` as well, where a script's folder is not on sys.path), and the state
    of the parts is new for every load of this module, as `iproofs.site.renderer` loads one per
    build. Loads run one after another: two at once (threads) would share `_web_draw`. A missing
    draw/ raises RuntimeError, which `iproofs site build` reports as a config error."""
    folder = pathlib.Path(__file__).resolve().with_name("draw")
    if not (folder / "__init__.py").is_file():
        raise RuntimeError(f"no renderer package at {folder}")
    name = "_web_draw"
    spec = importlib.util.spec_from_file_location(
        name, folder / "__init__.py", submodule_search_locations=[str(folder)]
    )
    if spec is None or spec.loader is None:
        raise RuntimeError(f"no renderer package at {folder}")
    try:
        package = importlib.util.module_from_spec(spec)
        sys.modules[name] = package
        spec.loader.exec_module(package)
        for part in PARTS:
            importlib.import_module(f"{name}.{part}")
        return package
    finally:
        for k in [k for k in sys.modules if k == name or k.startswith(f"{name}.")]:
            del sys.modules[k]


draw = _load_draw()
S = draw.state


def __getattr__(name: str) -> object:
    """A name of the parts as `build.<name>` (the web tests read them so); the state first, so a
    value `setup` set is the one returned."""
    if not name.startswith("__"):
        for part in PARTS:
            found = vars(getattr(draw, part))
            if name in found and not isinstance(found[name], types.ModuleType):
                return found[name]
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


# ------------------------------------------------------------------ render
# the addresses of the site's own pages: no system and no Learn page may take one
SITE_PAGES = ("index", "checks", "mandate", "overview", "autoresearch", "404")
# pages written but not listed anywhere (sitemap.xml, llms.txt): they carry no share tags
UNLISTED = ("404", "autoresearch")


def setup(view, out):
    """Read the view into the build's state (draw/state.py) and run the checks the drawing rests on."""
    S.HERE = pathlib.Path(out)
    S.OG = S.HERE / "og"
    S.V = view
    S.REPO_URL, S.LINK_REF = view["repository"], view["link_ref"]
    criteria_state.setup(view, draw.words.NAMES)  # the criteria (iproofs.site.criteria) read it too
    S.ROWS = [row for rung in view["rungs"] for row in rung["rows"]]
    S.PAGE = {row["page"]: row for row in S.ROWS}
    assert len(S.PAGE) == len(S.ROWS), "two rows share a page"
    learn = draw.learn.slugs()
    assert set(S.PAGE).isdisjoint({*SITE_PAGES, *learn}), "a row's page is a site page"
    # a Learn page must not take the address of a site page, of a redirect (an address gone, which
    # its redirect would hide) or of a system
    taken = {*SITE_PAGES, "system",
             *(a.lstrip("/") for a in draw.outputs.GONE), *S.PAGE, *view["planned"]}  # fmt: skip
    clash = sorted(set(learn) & taken) + sorted({s for s in learn if learn.count(s) > 1})
    if clash:
        raise RuntimeError(
            f"web/learn/index.yaml: the address {clash[0]!r} is taken by another page"
        )
    draw.inks.check_inks()
    draw.chrome.load_faces()
    draw.mark.load_wordmark()


def check_stale():
    """The build's pages and card sources are the only ones in `out`: a page it no longer writes
    would still be deployed (vercel.json copies *.html). Checked before anything is written;
    RuntimeError, which `iproofs site build` reports as a config error (not an assert, which
    `python -O` drops)."""
    c = draw.chrome
    pages = {c.file_of("/"), *(c.file_of(f"/{p}") for p in S.PAGE), c.file_of(c.CHECKS_PAGE),
             c.file_of(c.MANDATE_PAGE), c.file_of(c.OVERVIEW_PAGE), c.file_of(c.AUTORESEARCH_PAGE),
             *(c.file_of(f"/{p}") for p in draw.learn.slugs()),
             S.HERE / "404.html"}  # fmt: skip
    stale = sorted(q.name for q in set(S.HERE.glob("*.html")) - pages)
    if stale:
        raise RuntimeError(f"pages the build no longer writes: {stale}")
    members = [draw.outputs.MEMBERS_CARD] if S.V["credit"]["members"] else []
    cards = sorted({q.stem for q in S.OG.glob("*.html")}
                   - {"icon", "icon-32", "home", *S.PAGE, *members})  # fmt: skip
    if cards:
        raise RuntimeError(f"card sources the build no longer writes, in og/: {cards}")
    return pages


def render(view, out, *, write_json, write_text):
    """Write the site for `view` into `out` (module docstring); returns the pages written."""
    S.WRITE_TEXT, S.WRITE_JSON = write_text, write_json
    setup(view, out)
    expected = check_stale()
    draw.outputs.write_font_faces()
    draw.outputs.write_cards()
    # before the pages: they link it by its hash
    write_json(S.HERE / "search.json", {"entries": draw.outputs.search_entries()})
    file_of = draw.chrome.file_of
    pages = {file_of("/"): draw.ladder.build_index()}
    for pid in S.PAGE:
        pages[file_of(f"/{pid}")] = draw.pages.build_system(pid)
    pages[file_of(shared.CHECKS_PAGE)] = draw.pages.build_checks()
    pages[file_of(draw.chrome.MANDATE_PAGE)] = draw.pages.build_mandate()
    pages[file_of(draw.chrome.OVERVIEW_PAGE)] = draw.overview.build_overview()
    pages[file_of(draw.chrome.AUTORESEARCH_PAGE)] = draw.learn.build_autoresearch()
    for address, text in draw.learn.build_all().items():
        pages[file_of(address)] = text
    pages[S.HERE / "404.html"] = draw.pages.build_404()
    if set(pages) != expected:
        raise RuntimeError(f"check_stale lists {sorted(q.name for q in expected)}, the build "
                           f"writes {sorted(q.name for q in pages)}")  # fmt: skip
    for path, text in pages.items():
        write_text(path, text)
    draw.app.write(pages)  # the cards, for a board built by the further-reply rule
    urls = sorted(
        f"{draw.chrome.SITE_URL}/{p.stem if p.stem != 'index' else ''}"
        for p in pages
        if p.stem not in UNLISTED
    )
    write_text(
        S.HERE / "sitemap.xml",
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"<url><loc>{e(url)}</loc></url>\n" for url in urls)
        + "</urlset>\n",
    )
    write_text(
        S.HERE / "robots.txt",
        f"User-agent: *\nAllow: /\n\nSitemap: {draw.chrome.SITE_URL}/sitemap.xml\n",
    )
    # Reuse the actual page metadata so the agent index cannot advertise absent pages.
    guide = [
        "# Inference proofs",
        "",
        "> An open benchmark for provable inference on open-weights models.",
        "",
        "Systems are compared within one model rung. Passing the six checks does not "
        "certify AI safety. Read each system's scope, sample sizes, grades, evidence "
        "tiers and source records before citing a result.",
        "",
        "The deployment article discusses hypothetical agreements, not an enacted treaty.",
        "",
        "## Pages",
        "",
    ]
    for path, html in sorted(pages.items()):
        if path.stem in UNLISTED:
            continue
        block = re.search(r'<script type="application/ld\+json">(.*?)</script>', html)
        data = json.loads(block[1])
        guide.append(f"- [{data['name']}]({data['url']}): {data['description']}")
        for part in data.get("hasPart", []):
            guide.append(f"  - [{part['name']}]({part['@id']})")
    guide.extend(
        [
            "",
            "## Records",
            "",
            f"- [Source repository]({S.REPO_URL})",
            f"- [Level rules]({shared.link('levels/L1.yaml')})",
            f"- [Specification]({shared.link('docs/SPEC.md')})",
            f"- [Sitemap]({draw.chrome.SITE_URL}/sitemap.xml)",
            "",
        ]
    )
    write_text(S.HERE / "llms.txt", "\n".join(guide))
    write_json(S.HERE / "vercel.json", draw.outputs.vercel_json(pages.values()))
    draw.outputs.write_readme()
    return sorted(pages)
