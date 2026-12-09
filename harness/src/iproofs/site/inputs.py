"""Typed readers of every file the site reads (RFC-0018 §Site).

The level file, the board file of the newest Level 1 release (or one given for a preview), the
claim cards, `web/content/facts.json` and the Learn pages' words (`web/content/`). No git call and
no clock: the same files give the same view in a full clone, a depth-1 clone or a tree with no
`.git` (CLI-4). Each file is read once per build.
"""

import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from iproofs.errors import ErrorKind, IProofsError
from iproofs.model import SiteFacts, load
from iproofs.provenance import file_digest
from iproofs.schema import SchemaRegistry, load_document, parse_tree
from iproofs.serialize import load_yaml

REPOSITORY = "https://github.com/ai-verification-observatory/inference-proofs"
FACTS = "web/content/facts.json"
LEVEL = "levels/L1.yaml"
BOARD = "board.json"
LEARN = "web/content"  # the Learn pages' words: index.yaml and one Markdown file per page
ABOUT = "about.yaml"  # About's words, beside index.yaml
MOCK = "autoresearch-mock.yaml"  # the Autoresearch page's mock-up, beside index.yaml
SLOT = re.compile(r"\{([a-z][a-z0-9_]*)\}")  # a slot of the site's words: {lead}, {se3a}
SLUG = re.compile(r"^[a-z][a-z0-9-]{1,31}$")  # a Learn page's address, as a system's name is
# RFC-0018 SI-4: the one fixed reason a system not run is listed with
REASONS = ("licence", "no public verifier", "no configuration at the request",
           "another kind of check", "a different statement", "not yet run")  # fmt: skip
RELEASE = re.compile(r"^v1\.(0|[1-9]\d*)$")  # Level 1 releases (RFC-0018 §Terms)


def config(message: str) -> IProofsError:
    return IProofsError(ErrorKind.CONFIG, f"site: {message}")


def load_facts(root: Path, registry: SchemaRegistry) -> SiteFacts:
    facts = load(root / FACTS, registry)
    assert isinstance(facts, SiteFacts)
    return facts


def read_yaml(path: Path) -> dict[str, Any]:
    return dict(load_yaml(path))


def level(root: Path, registry: SchemaRegistry) -> tuple[dict[str, Any], str]:
    """The level file (`levels/L1.yaml`, schema `level/1`) and the digest of its bytes, printed
    as a record, never compared (STANDARD.md §3.1)."""
    path = root / LEVEL
    if not path.is_file():
        raise config(f"no level file at {LEVEL}")
    schema_id, tree = load_document(path, registry)
    if schema_id != "level/1":
        raise config(f"{LEVEL} is not a level document ({schema_id})")
    return tree, file_digest(path)


def newest_board(root: Path) -> Path | None:
    """`releases/<newest Level 1 release>/board.json`, or None while no Level 1 release has one."""
    found = []
    for path in root.glob(f"releases/*/{BOARD}"):
        m = RELEASE.match(path.parent.name)
        if m:
            found.append((int(m[1]), path))
    return max(found)[1] if found else None


def board(path: Path, registry: SchemaRegistry) -> dict[str, Any]:
    """A board file (`board/1`), validated against its schema."""
    if not path.is_file():
        raise config(f"no board file at {path}")
    tree = parse_tree(path)
    if tree.get("schema") != "board/1":
        raise config(f"{path}: schema {tree.get('schema')!r}, the site reads 'board/1'")
    if errors := registry.errors("board/1", tree):
        raise config("\n".join(f"{path}: {e}" for e in errors))
    return dict(tree)


def _learn_page(root: Path, entry: dict[str, Any], seen: set[str]) -> dict[str, Any]:
    slug = str(entry["slug"])
    if not SLUG.match(slug) or slug in seen:
        raise config(f"{LEARN}/index.yaml: slug {slug!r} is malformed or listed twice")
    seen.add(slug)
    path = root / LEARN / f"{slug}.md"
    if not path.is_file():
        raise config(f"no page text at {LEARN}/{slug}.md")
    return {
        "slug": slug,
        "title": str(entry["title"]),
        "summary": str(entry["summary"]),
        "path": f"{LEARN}/{slug}.md",
        "text": path.read_text(encoding="utf-8"),
    }


def learn(root: Path) -> dict[str, Any] | None:
    """The Learn pages' words: `web/content/index.yaml` (the hub's words, the tracks and their
    pages in reading order, the glossary, the Autoresearch page) with each listed page's Markdown
    text beside it, or None in a tree that holds none. Words only: the renderer draws them, and
    every figure a page prints still comes from the board file."""
    index = root / LEARN / "index.yaml"
    if not index.is_file():
        return None
    doc = read_yaml(index)
    seen: set[str] = set()
    try:
        return {
            "path": LEARN,
            "title": str(doc["title"]),
            "lead": str(doc["lead"]),
            "tracks": [
                {
                    "id": str(t["id"]),
                    "name": str(t["name"]),
                    "reader": str(t["reader"]),
                    "pages": [_learn_page(root, p, seen) for p in t["pages"]],
                }
                for t in doc["tracks"]
            ],
            "glossary": _learn_page(root, doc["glossary"], seen),
            # the Autoresearch page's words: under its own tab, not on the hub
            "autoresearch": (
                _autoresearch(root, doc["autoresearch"], seen) if "autoresearch" in doc else None
            ),
        }
    except (KeyError, TypeError) as e:
        raise config(f"{LEARN}/index.yaml: a field is missing or of the wrong type ({e})") from e


def _autoresearch(root: Path, entry: dict[str, Any], seen: set[str]) -> dict[str, Any]:
    """The Autoresearch page: its words as a Learn page's, the word under its title while the
    track is not open, and its mock-up (`MOCK`), words only."""
    path = root / LEARN / MOCK
    if not path.is_file():
        raise config(f"no mock-up at {LEARN}/{MOCK}")
    return {**_learn_page(root, entry, seen), "soon": str(entry["soon"]), "mock": read_yaml(path)}


def fill(text: str, slots: dict[str, str]) -> str:
    """`text` with each {slot} it names replaced by its value; a slot `slots` lacks stops the
    build (a word typed in place of a record would go stale)."""

    def one(m: re.Match[str]) -> str:
        if m[1] not in slots:
            raise config(f"no value for the slot {{{m[1]}}} in {text[:60]!r}")
        return slots[m[1]]

    return SLOT.sub(one, text)


def _filled(value: Any, slots: dict[str, str]) -> Any:
    if isinstance(value, str):
        return fill(value, slots)
    if isinstance(value, list):
        return [_filled(v, slots) for v in value]
    if isinstance(value, dict):
        return {k: _filled(v, slots) for k, v in value.items()}
    return value


def about_sessions(root: Path) -> dict[str, dict[str, str]]:
    """About's sentences on the board's replaced (`se3a`) and ineligible (`se3b`) sessions: each
    the clause of a row that has any (`row`) and the words for none (`none`); {} in a tree
    without About's words."""
    path = root / LEARN / ABOUT
    if not path.is_file():
        return {}
    return {k: {"row": str(v["row"]), "none": str(v["none"])}
            for k, v in (read_yaml(path).get("sessions") or {}).items()}  # fmt: skip


def about(root: Path, slots: dict[str, str]) -> dict[str, Any] | None:
    """About's words (`ABOUT`): its title, its headline and its parts, each a list of rows (a key,
    an anchor, the sources cited as [words, address], a text, a list), every slot filled from
    `slots`; None in a tree without them."""
    path = root / LEARN / ABOUT
    if not path.is_file():
        return None
    doc = read_yaml(path)
    try:
        parts = [
            {
                "id": str(p["id"]),
                "title": str(p["title"]),
                "rows": [
                    {
                        "k": str(r["k"]),
                        "id": r.get("id"),
                        "src": [
                            {"label": str(s[0]), "href": str(s[1])} for s in r.get("src") or ()
                        ],
                        "text": r.get("text"),
                        "list": r.get("list"),
                    }
                    for r in p["rows"]
                ],
            }
            for p in doc["parts"]
        ]
        found = {"title": str(doc["title"]), "belief": str(doc["belief"]), "parts": parts}
    except (KeyError, TypeError, IndexError) as e:
        raise config(f"{LEARN}/{ABOUT}: a field is missing or of the wrong type ({e})") from e
    filled: dict[str, Any] = _filled(found, slots)
    return filled


ERRATA = "web/content/errata.json"
CORPUS = "workloads/prompts/corpus.yaml"


def errata(root: Path) -> dict[str, Any]:
    """Corrections the site prints in place of a frozen level file's value (`ERRATA`), each
    with what it removes and where it was read; {} when there is none."""
    path = root / ERRATA
    return dict(json.loads(path.read_text())) if path.is_file() else {}


def corpus(root: Path) -> dict[str, Any] | None:
    """What the prompts are cut from (RFC-0003): the corpus file's text count, hosts and
    licences; None in a tree without it."""
    path = root / CORPUS
    if not path.is_file():
        return None
    texts = read_yaml(path).get("texts") or []
    return {
        "path": CORPUS,
        "texts": len(texts),
        "hosts": sorted({urlparse(str(t.get("source_url"))).netloc for t in texts}),
        "licences": sorted({str(t.get("licence")) for t in texts}),
    }


def original(root: Path, rung: dict[str, Any]) -> dict[str, Any] | None:
    """Where the rung's fidelity reference was fetched from (FI-1): the level's `reference.source`,
    or the serving record's copy when the reference uses the serving files, beside the
    publisher's own repository the serving record names."""
    path = root / "workloads" / "serving" / f"{rung.get('serving')}.yaml"
    record = read_yaml(path) if path.is_file() else {}
    publisher = ((record.get("publisher") or {}).get("release") or {}).get("repo")
    ref = rung.get("reference") or {}
    if ref.get("source"):
        repo, revision = ref["source"].get("repo"), ref["source"].get("revision")
    elif ref.get("serving_files") and record:
        model = record.get("model") or {}
        repo, revision = (model.get("source") or {}).get("repo"), model.get("revision")
    else:
        return None
    return {"repo": repo, "revision": revision, "publisher_repo": publisher,
            "dtype": ref.get("dtype")}  # fmt: skip


def engine(root: Path) -> dict[str, Any] | None:
    """The serving engine the baseline runs, as the serving reference pins it."""
    path = root / "systems" / "ref-serve" / "system.yaml"
    found = read_yaml(path).get("engine") if path.is_file() else None
    return dict(found) if isinstance(found, dict) else None
