"""The cards' data (`web/app/data/`, web/README.md): the site's view reduced to what a card prints.

`summary` is `ip.json`. Every figure is a value the board stores, copied with its unit, n and
range, or null with its reason, stored and in the site's words for it; nothing is computed here
(AGENTS.md rule 3). The cards print the figures of a board built by the further-reply rule
(RFC-0018 CO-9): a board of another rule has no cards. `as_json` is how every data file is
written: one line of JSON, which the app checks against its schema when it reads it
(web/app/src/data/).
"""

import json
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from iproofs.site.criteria import state as criteria_state
from iproofs.site.criteria.cards import criteria_words
from iproofs.site.names import Names
from iproofs.site.notes import prover_file, prover_words

Json = dict[str, Any]

RULE = "further-reply"
SIDE_FIGURES = {"proving_gpu_s": "{}_proving_gpu_seconds", "proving_x": "{}_proving_multiple",
                "generation_gpu_s": "{}_generation_gpu_seconds", "total_gpu_s": "{}_gpu_seconds",
                "total_x": "{}_multiple"}  # fmt: skip
MACHINE = ("gpu_model", "gpus_bound", "cpu_model", "verifier_cpus", "provider")


def fig(f: Mapping[str, Any] | None, n: Names) -> Json | None:
    """A board figure as a card holds it: value, unit, n, range; or null with its reason, stored
    (`reason`, the board's null_reason) and in the site's words for it (`why`)."""
    if not f:
        return None
    stats = f.get("stats") or {}
    out = {"v": f.get("value"), "unit": f.get("unit"), "n": f.get("n"), "min": stats.get("min"),
           "max": stats.get("max")}  # fmt: skip
    if f.get("value") is None:
        out["reason"] = f["null_reason"]
        out["why"] = n.null[f["null_reason"]]
    return out


def sides(row: Mapping[str, Any], rung: Mapping[str, Any], n: Names) -> Json | None:
    """A row's prompt-side and reply-side figures (CO-10), each beside its side's serving."""
    held = row.get("sides")
    if not held:
        return None
    serving = (rung["baseline"] or {}).get("sides") or {}
    out: Json = {k: held.get(k) for k in ("proving_core", "generation_core", "cause", "positions")}
    for side in ("prompt", "reply"):
        out[side] = {"serving_gpu_s": fig(serving.get(side), n)}
        for key, name in SIDE_FIGURES.items():
            out[side][key] = fig(held["figures"][name.format(side)], n)
    out["sessions"] = held.get("sessions")
    return out


def system(row: Mapping[str, Any], rung: Mapping[str, Any], view: Mapping[str, Any],
           n: Names) -> Json:  # fmt: skip
    """One row of the board as its card: figures copied from the row, nothing computed."""
    F = row["figures"]
    forced = ((rung.get("teacher_forced") or {}).get("rows") or {}).get(row["system"]) or {}
    about = view["systems"][row["system"]]
    precision, machine = row.get("precision") or {}, row.get("machine") or {}
    return {
        "id": row["system"], "name": about["name"], "rung": rung["id"], "repo": about.get("repo"),
        "commit": row["commit"], "configuration": row["configuration"],
        "passed": row["passed"], "position": row["position"],
        "standing": "Passed" if row["passed"] else "Not passed yet",
        "checks": [{"id": c["id"], "name": n.check[c["id"]], "state": c["state"],
                    "cause": c.get("cause"), "note": c.get("note")} for c in row["checks"]],
        "checks_not_held": [n.check[c["id"]] for c in row["checks"] if c["state"] != "held"],
        "criteria": [{"id": p["id"], "name": n.criterion[p["id"]], "ask": n.ask[p["id"]],
                      "ink": p["state"], "step": p["step"], "grade": n.step(p["step"], p["cause"]),
                      "reason": p.get("reason")} for p in row["glyph"]],
        "proving_x": fig(F["further_reply_proving_multiple"], n),
        "total_x": fig(F["further_reply_multiple"], n),
        "proving_gpu_s": fig(F["further_reply_proving_gpu_seconds"], n),
        "generation_gpu_s": fig(F["further_reply_generation_gpu_seconds"], n),
        "total_gpu_s": fig(F["further_reply_gpu_seconds"], n),
        "usd_per_reply": fig(F["further_reply_usd_per_reply"], n),
        "tokens_per_gpu_s": fig(F["further_reply_tokens_per_gpu_second"], n),
        "replies_per_proof": (row.get("proving_batch") or {}).get("replies"),
        "once": {"gpu_s": fig(F["one_time_gpu_seconds"], n), "usd": fig(F["one_time_usd"], n),
                 "mark_replies": fig(F["one_time_mark_replies"], n),
                 "setups": row.get("one_time_setups") or []},
        "sides": sides(row, rung, n),
        "verify_s": fig(F["verify_seconds_per_reply"], n),
        "proof_bytes": fig(F["proof_bytes_per_reply"], n),
        "gpu_util_pct": fig(F["prove_gpu_util_mean"], n),
        "gpu_memory_mib": fig(F["prove_gpu_memory_peak"], n),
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


def model(rung: Mapping[str, Any], view: Mapping[str, Any], n: Names) -> Json:
    """One model of the ladder: what serving a reply takes on it, and its provers' cards."""
    base = rung["baseline"] or {}
    by_side = base.get("sides")
    forced = rung.get("teacher_forced") or {}
    return {
        "id": rung["id"], "model": rung["model"], "publisher": rung["publisher"],
        "parameters_total": rung["parameters_total"],
        "parameters_active": rung["parameters_active"],
        "replies_per_session": rung["requests_per_session"],
        "serving": {"gpu_s": fig(base.get("gpu_seconds_per_reply"), n),
                    "usd_per_reply": fig(base.get("usd_per_reply"), n),
                    "tokens_per_gpu_s": fig(base.get("reply_tokens_per_gpu_second"), n),
                    "gpu_model": base.get("gpu_model"), "gpus": base.get("gpus"),
                    "concurrency": base.get("concurrency"), "cause": base.get("cause"),
                    "ladder": [{"concurrency": x["concurrency"],
                                "replies_per_gpu_s": x["rate"]["value"]}
                               for x in base.get("ladder") or []],
                    "prompt_gpu_s": fig(by_side["prompt"], n) if by_side else None,
                    "reply_gpu_s": fig(by_side["reply"], n) if by_side else None,
                    "prompt_share": fig(by_side["share"], n) if by_side else None},
        "fidelity_copies": [{"id": c["id"], "kind": c["kind"], "percent": c.get("percent")}
                            for c in forced.get("controls") or []],
        "systems": [system(row, rung, view, n) for row in rung["rows"]],
    }  # fmt: skip


def summary(view: Mapping[str, Any], n: Names) -> Json:
    """`ip.json`: the view reduced to what the cards print."""
    return {
        "release": view["release"], "request": view["request"], "level": view["level"]["name"],
        "usd_per_gpu_hour": view["price"]["usd_per_gpu_hour"]["value"],
        "check_names": dict(n.check), "criteria_names": dict(n.criterion),
        "criteria_asks": dict(n.ask), "grades": list(n.grades),
        "rungs": [model(rung, view, n) for rung in view["rungs"]],
        "not_run": [{"id": x["id"], "name": x["name"], "reason": x["reason"]}
                    for x in view["not_run"]],
    }  # fmt: skip


def as_json(value: object) -> str:
    """One line of JSON: a data file the cards load."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str) + "\n"


def provers(root: Path, view: Mapping[str, Any], n: Names) -> Json:
    """`prover.json`: each row's criteria and kept trials (`criteria.cards.criteria_words`) and its
    Cost and Fidelity notes (`notes.prover_words`), by system, in the board's order."""
    criteria_state.setup(view, n)
    words = prover_file(root)
    return {row["system"]: {**criteria_words(row), **prover_words(row, view, words, n)}
            for rung in view["rungs"] for row in rung["rows"]}  # fmt: skip
