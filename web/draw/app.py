"""The cards (`web/app/`): a second front on the same view, written beside the pages.

`web/app/` holds a one-page front (index.html, css/, js/) that shows each prover as a card: the
provers by model, a prover's page at depth, Learn as one request followed step by step, and the
rules. It prints the figures of a board built by the further-reply rule (RFC-0018 CO-9), so
`write` does nothing for a board built by another rule, and the committed site of v1.0 has none.

For a further-reply board `write` puts into `<out>/app/`:

- index.html, css/ and js/, copied from `web/app/` when the site is written elsewhere;
- data/fonts.css: the site's faces, from fonts/faces.json;
- data/view.js (`window.VIEW`): the view the pages are drawn from, whole;
- data/ip.js (`window.IP`): that view reduced to what a card prints (`summary`). Every figure is a
  value the board stores, copied with its unit, n and range, or null with its reason;
- data/prover.js, data/learn.js, data/rules.js: the site's own sentences, read from the pages just
  built (app_prover, `learn_words`, app_rules), so no sentence is written twice;
- data/note.js (`window.NOTE`): what the build says about its own data, null here. A build on
  records that are not a release's (preview/build.py) writes its note there, and the cards print it.

No page links to the cards. The committed `web/app/data/` is preview/build.py's, on the development
sessions of the release after v1.0: a preview deployment serves the cards from it (assets.mjs),
production never does.
"""

import html
import json
import pathlib
import re
import shutil

from . import app_prover, app_rules
from . import state as S
from .chrome import font_faces
from .words import CHECK_NAME, PETAL_ASK, PETAL_NAME, STEP_WORD, step_key

RULE = "further-reply"
SOURCE = pathlib.Path(__file__).resolve().parents[1] / "app"
STATIC = ("index.html", "css", "js")
GRADES = ("Met", "Mostly met", "Partly met", "Not met", "Failed", "Not stated", "Not decided")
CHECKS = ("run", "model", "prompt", "reply", "no_weight_file", "fidelity")
CRITERIA = ("unforgeable", "weights_hidden", "faithful_model", "machine_checked",
            "no_trusted_party")  # fmt: skip
SIDE_FIGURES = {"proving_gpu_s": "{}_proving_gpu_seconds", "proving_x": "{}_proving_multiple",
                "generation_gpu_s": "{}_generation_gpu_seconds", "total_gpu_s": "{}_gpu_seconds",
                "total_x": "{}_multiple"}  # fmt: skip
MACHINE = ("gpu_model", "gpus_bound", "cpu_model", "verifier_cpus", "provider")


def fig(f):
    """A board figure as a card holds it: value, unit, n, range; or null with its reason."""
    if not f:
        return None
    stats = f.get("stats") or {}
    out = {"v": f.get("value"), "unit": f.get("unit"), "n": f.get("n"), "min": stats.get("min"),
           "max": stats.get("max")}  # fmt: skip
    if f.get("value") is None:
        out["why"] = f.get("null_reason")
    return out


def sides(row, rung):
    """A row's prompt-side and reply-side figures (CO-10), each beside its side's serving."""
    held = row.get("sides")
    if not held:
        return None
    serving = (rung["baseline"] or {}).get("sides") or {}
    out = {k: held.get(k) for k in ("proving_core", "generation_core", "cause", "positions")}
    for side in ("prompt", "reply"):
        out[side] = {"serving_gpu_s": fig(serving.get(side))}
        for key, name in SIDE_FIGURES.items():
            out[side][key] = fig(held["figures"][name.format(side)])
    out["sessions"] = held.get("sessions")
    return out


def system(row, rung):
    """One row of the board as its card: figures copied from the row, nothing computed."""
    F = row["figures"]
    forced = ((rung.get("teacher_forced") or {}).get("rows") or {}).get(row["system"]) or {}
    about = S.V["systems"][row["system"]]
    precision, machine = row.get("precision") or {}, row.get("machine") or {}
    return {
        "id": row["system"], "name": about["name"], "rung": rung["id"], "repo": about.get("repo"),
        "commit": row["commit"], "configuration": row["configuration"],
        "passed": row["passed"], "position": row["position"],
        "standing": "Passed" if row["passed"] else "Not passed yet",
        "checks": [{"id": c["id"], "name": CHECK_NAME[c["id"]], "state": c["state"],
                    "cause": c.get("cause"), "note": c.get("note")} for c in row["checks"]],
        "checks_not_held": [CHECK_NAME[c["id"]] for c in row["checks"] if c["state"] != "held"],
        "criteria": [{"id": p["id"], "name": PETAL_NAME[p["id"]], "ask": PETAL_ASK[p["id"]],
                      "ink": p["state"], "step": p["step"],
                      "grade": STEP_WORD[step_key(p["step"], p["cause"])],
                      "reason": p.get("reason")} for p in row["glyph"]],
        "proving_x": fig(F["further_reply_proving_multiple"]),
        "total_x": fig(F["further_reply_multiple"]),
        "proving_gpu_s": fig(F["further_reply_proving_gpu_seconds"]),
        "generation_gpu_s": fig(F["further_reply_generation_gpu_seconds"]),
        "total_gpu_s": fig(F["further_reply_gpu_seconds"]),
        "usd_per_reply": fig(F["further_reply_usd_per_reply"]),
        "tokens_per_gpu_s": fig(F["further_reply_tokens_per_gpu_second"]),
        "replies_per_proof": (row.get("proving_batch") or {}).get("replies"),
        "once": {"gpu_s": fig(F["one_time_gpu_seconds"]), "usd": fig(F["one_time_usd"]),
                 "mark_replies": fig(F["one_time_mark_replies"]),
                 "setups": row.get("one_time_setups") or []},
        "sides": sides(row, rung),
        "verify_s": fig(F["verify_seconds_per_reply"]),
        "proof_bytes": fig(F["proof_bytes_per_reply"]),
        "gpu_util_pct": fig(F["prove_gpu_util_mean"]),
        "gpu_memory_mib": fig(F["prove_gpu_memory_peak"]),
        "fidelity": {"percent": forced.get("percent"), "interval": forced.get("percent_interval"),
                     "n": forced.get("n"),
                     "matched_leading_tokens": (row.get("fidelity") or {}).get("mean_prefix")},
        "proved_copy": {"id": precision.get("proved"), "words": precision.get("proved_words"),
                        "bits": precision.get("bits")},
        "security_words": (row.get("security") or {}).get("words"),
        "sessions": [{"slot": s.get("slot"), "run_id": s.get("run_id"),
                      "further_reply_gpu_s": s.get("further_reply"),
                      "generation_gpu_s": s.get("further_reply_generation"),
                      "one_time_gpu_s": s.get("one_time"),
                      "session_gpu_s_per_reply": s.get("session"),
                      "proof_groups": s.get("groups")} for s in row["sessions"]],
        "machine": {k: machine.get(k) for k in MACHINE},
    }  # fmt: skip


def model(rung):
    """One model of the ladder: what serving a reply takes on it, and its provers' cards."""
    base = rung["baseline"] or {}
    by_side = base.get("sides")
    forced = rung.get("teacher_forced") or {}
    return {
        "id": rung["id"], "model": rung["model"], "publisher": rung["publisher"],
        "parameters_total": rung["parameters_total"],
        "parameters_active": rung["parameters_active"],
        "replies_per_session": rung["requests_per_session"],
        "serving": {"gpu_s": fig(base.get("gpu_seconds_per_reply")),
                    "usd_per_reply": fig(base.get("usd_per_reply")),
                    "tokens_per_gpu_s": fig(base.get("reply_tokens_per_gpu_second")),
                    "gpu_model": base.get("gpu_model"), "gpus": base.get("gpus"),
                    "concurrency": base.get("concurrency"), "cause": base.get("cause"),
                    "ladder": [{"concurrency": x["concurrency"],
                                "replies_per_gpu_s": x["rate"]["value"]}
                               for x in base.get("ladder") or []],
                    "prompt_gpu_s": fig(by_side["prompt"]) if by_side else None,
                    "reply_gpu_s": fig(by_side["reply"]) if by_side else None,
                    "prompt_share": fig(by_side["share"]) if by_side else None},
        "fidelity_copies": [{"id": c["id"], "kind": c["kind"], "percent": c.get("percent")}
                            for c in forced.get("controls") or []],
        "systems": [system(row, rung) for row in rung["rows"]],
    }  # fmt: skip


def summary():
    """`window.IP`: the view reduced to what the cards print."""
    V = S.V
    return {
        "release": V["release"], "request": V["request"], "level": V["level"]["name"],
        "usd_per_gpu_hour": V["price"]["usd_per_gpu_hour"]["value"],
        "check_names": CHECK_NAME, "criteria_names": PETAL_NAME, "criteria_asks": PETAL_ASK,
        "grades": list(GRADES),
        "rungs": [model(rung) for rung in V["rungs"]],
        "not_run": [{"id": n["id"], "name": n["name"], "reason": n["reason"]}
                    for n in V["not_run"]],
    }  # fmt: skip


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


def script(name, value):
    """`window.<name> = <value>;` as one line of JSON a browser reads as a script."""
    body = json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str)
    return f"window.{name} = {body.replace('</', '<\\/')};\n"


def copy_source(out):
    """The cards' own files (index.html, css/, js/), unless `out` is the folder they live in."""
    if SOURCE.resolve() == out.resolve():
        return
    if not (SOURCE / "index.html").is_file():
        raise RuntimeError(f"no cards at {SOURCE}")
    out.mkdir(parents=True, exist_ok=True)
    for name in STATIC:
        if (SOURCE / name).is_dir():
            shutil.copytree(SOURCE / name, out / name, dirs_exist_ok=True)
        else:
            shutil.copyfile(SOURCE / name, out / name)


def write(pages):
    """Write the cards for the view into `<out>/app/` (module docstring); `pages` is what the
    build just drew, by file. Returns the files written, none for a board of another rule."""
    if S.V.get("cost_rule") != RULE:
        return []
    built = {path.stem: text for path, text in pages.items()}
    provers = {page: row["system"] for page, row in S.PAGE.items()}
    if len(set(provers.values())) != len(provers):
        raise RuntimeError("the cards name a prover by its system: two rows share one")
    out = S.HERE / "app"
    copy_source(out)
    data = out / "data"
    data.mkdir(parents=True, exist_ok=True)
    files = {
        "fonts.css": font_faces("../../fonts/", site=True) + "\n",
        "view.js": script("VIEW", S.V),
        "ip.js": script("IP", summary()),
        "prover.js": script("PROVER_DATA", {system: app_prover.words(built[page], S.PAGE[page])
                                            for page, system in provers.items()}),
        "learn.js": script("LearnData", learn_words(built["checks"])),
        "rules.js": script("RULES", app_rules.words(built, provers)),
        "note.js": script("NOTE", None),
    }  # fmt: skip
    for name, text in files.items():
        S.WRITE_TEXT(data / name, text)
    return [data / name for name in files]
