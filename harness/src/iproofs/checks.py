"""The six Level 1 checks of one row (RFC-0018 §The six checks, CH-1 to CH-8).

Every state is computed from stored records only (CH-6): the release's counted sessions
(`run.json`, `manifest.json`, `controls.json`, `verify-trace/*.json`), the rung's
`fidelity.json`, reproduction records `results/<release>/<system>/reproductions/<check>.json`
and refusal records `results/<release>/<system>/refusals/slot-<k>.json` (SE-5).
No reviewer sets a state. Nothing here writes a file or reads a clock.
"""

import functools
import json
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from pathlib import Path

from iproofs.errors import ErrorKind, IProofsError
from iproofs.model import card_path
from iproofs.provenance import file_digest
from iproofs.release import RunView, ineligible
from iproofs.schema import SchemaRegistry
from iproofs.serialize import load_yaml

HELD, FAILED, UNDECIDED = "held", "failed", "undecided"
SYSTEM_LIMIT, NOT_RUN, NOT_RESOLVED, NOT_REPRODUCED = (
    "system limit",
    "not run",
    "not resolved",
    "not reproduced",
)
# The order of the table (CH-7): the glyph draws the checks in this order.
CHECKS = ("run", "model", "prompt", "reply", "no_weight_file", "fidelity")
COUNTED_TRIALS = 3  # CH-1: 3 counted trials per control (per position for C1)
C1_POSITIONS = ("first", "last", "interior")
UNCOUNTED = frozenset({"void", "error"})  # trials that decided nothing (CH-1)
P1_FROM_CONTROL_RUNS = frozenset({"P1"})  # CH-1b
# CH-1a: a failed P1 prove counts as the prover's refusal only when its line names a stop the
# system's system.yaml lists under p1_refusals (the weights are not the committed ones); any other
# failed prove (the adapter, the harness, a guard on how the files are laid out) decides nothing.
# When parts of a check disagree, the first state here decides (a failure stands over a gap).
_CAUSE_ORDER = (SYSTEM_LIMIT, NOT_REPRODUCED, NOT_RUN, NOT_RESOLVED)


@dataclass(frozen=True, slots=True)
class CheckState:
    """One check's outcome. `cause` is set only on `undecided` (one of the four causes);
    `evidence` holds repository paths; `note` a publisher's sentence (CH-5) or the reason."""

    state: str
    cause: str | None
    evidence: tuple[str, ...]
    note: str | None = None
    # CH-1c: what the counted trials sent, per control and position (MODEL, PROMPT, REPLY)
    trials: tuple[Mapping[str, object], ...] = ()

    def tree(self) -> dict[str, object]:
        out: dict[str, object] = {
            "state": self.state,
            "cause": self.cause,
            "evidence": list(self.evidence),
            "note": self.note,
        }
        if self.trials:
            out["trials"] = [dict(t) for t in self.trials]
        return out


def _held(evidence: Iterable[str]) -> CheckState:
    return CheckState(HELD, None, tuple(evidence))


def _undecided(cause: str, evidence: Iterable[str] = (), note: str | None = None) -> CheckState:
    return CheckState(UNDECIDED, cause, tuple(evidence), note)


def _combine(parts: Sequence[CheckState]) -> CheckState:
    """A check made of parts (MODEL: P1 and C3; REPLY: coverage and three positions): failed if
    any part failed, else undecided with the first cause of `_CAUSE_ORDER`, else held."""
    evidence = tuple(dict.fromkeys(e for p in parts for e in p.evidence))
    failed = [p for p in parts if p.state == FAILED]
    if failed:
        return CheckState(FAILED, None, evidence, _notes(failed))
    open_ = [p for p in parts if p.state == UNDECIDED]
    if open_:
        cause = min((str(p.cause) for p in open_), key=_CAUSE_ORDER.index)
        return CheckState(UNDECIDED, cause, evidence, _notes(p for p in open_ if p.cause == cause))
    return CheckState(HELD, None, evidence)


def _notes(parts: Iterable[CheckState]) -> str | None:
    notes = list(dict.fromkeys(p.note for p in parts if p.note))
    return "; ".join(notes) if notes else None


# ---------------------------------------------------------------- level and release access


def field_of(node: object, name: str, default: object = None) -> object:
    """A field of the level model or of its tree read from `levels/<id>.yaml`."""
    if isinstance(node, Mapping):
        return node.get(name, default)
    return getattr(node, name, default)


def int_of(node: object, name: str, default: int) -> int:
    value = field_of(node, name)
    return value if isinstance(value, int) else default


def level_id(level: object) -> str:
    return str(field_of(level, "id"))


def rung_of(level: object, rung: str) -> object:
    for r in field_of(level, "rungs") or ():  # type: ignore[attr-defined]
        if field_of(r, "id") == rung:
            return r
    raise IProofsError(ErrorKind.CONFIG, f"level {level_id(level)} has no rung {rung!r}")


def rung_workload(level: object, rung: str, system: str) -> str | None:
    workloads = field_of(rung_of(level, rung), "workloads") or {}
    found = field_of(workloads, system)
    return None if found is None else str(found)


def level_digest(root: Path, level: object) -> str:
    """The digest a counted run's manifest names for this level (RFC-0018 §The level file)."""
    from iproofs.level import level_digest as digest  # noqa: PLC0415

    return digest(root / "levels" / f"{level_id(level)}.yaml")


def release_run_dirs(root: Path, release: str) -> list[Path]:
    """The release's runs: `releases/<release>/release.yaml` `runs` less its superseded runs
    when the record exists, else every run directory under `results/<release>/`."""
    record = root / "releases" / release / "release.yaml"
    if record.is_file():
        doc = load_yaml(record)
        superseded = {
            str(s.get("run_id")) for s in _list(doc.get("superseded_runs")) if isinstance(s, dict)
        }
        dirs = [root / str(p) for p in _list(doc.get("runs"))]
        return [d for d in dirs if d.name not in superseded and (d / "run.json").is_file()]
    return sorted(p.parent for p in (root / "results" / release).glob("*/*/run.json"))


def _list(value: object) -> list[object]:
    return list(value) if isinstance(value, list) else []


def rel(root: Path, path: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


# ---------------------------------------------------------------- sessions (SE-1 to SE-4)


@dataclass(frozen=True, slots=True)
class Session:
    """One stored session of a row: complete or not, with the slot its manifest names."""

    run: RunView
    path: str  # the run directory as a repository path
    slot: int | None
    started: str
    complete: bool
    cause: str | None  # why the session is incomplete

    @property
    def run_id(self) -> str:
        return self.run.run_id

    def incomplete_tree(self) -> dict[str, object]:
        failure = self.run.run.get("failure")
        failure = failure if isinstance(failure, dict) else {}
        lines = failure.get("last_lines")
        last = lines[-1] if isinstance(lines, list) and lines else None
        code = failure.get("exit_code")
        return {
            "run_id": self.run_id,
            "slot": self.slot,
            "exit_code": code if isinstance(code, int) else None,
            "step": None if failure.get("step") is None else str(failure["step"]),
            "cause": self.cause or "incomplete",
            "last_line": None if last is None else str(last)[:500],
        }


@dataclass(frozen=True)
class RowSessions:
    """SE-3: per slot the first complete session by start time; every incomplete one. `all`
    holds the eligible sessions at the row's pin; `archived` the runs made at an earlier pin,
    eligible or not (`row_sessions`); `ineligible` the runs at the row's pin RFC-0014
    §Eligibility keeps out of the release (SE-3b), each with its reason codes."""

    counted: dict[int, Session]
    incomplete: list[Session]
    all: list[Session] = field(default_factory=list)
    control_runs: list[Session] = field(default_factory=list)  # CH-1b: P1 from these
    replaced: list[tuple[Session, Session, str]] = field(default_factory=list)  # SE-3a
    ineligible: list[tuple[Session, tuple[str, ...]]] = field(default_factory=list)  # SE-3b
    archived: list[Session] = field(default_factory=list)  # made at an earlier pin

    def counted_in_order(self) -> list[Session]:
        return [self.counted[k] for k in sorted(self.counted)]


def started_at(run: RunView) -> str:
    """The session's start: its first command's `started_at` (ISO, so text order is time)."""
    commands = run.manifest.get("commands")
    times = [str(c["started_at"]) for c in _list(commands)
             if isinstance(c, dict) and c.get("started_at")]  # fmt: skip
    return min(times) if times else ""


def _requests(run: RunView) -> dict[int, list[dict[str, object]]]:
    out: dict[int, list[dict[str, object]]] = {}
    for p in _list(run.run.get("proofs")):
        if isinstance(p, dict) and isinstance(p.get("request_index"), int):
            out.setdefault(int(p["request_index"]), []).append(p)
    return out


def _incomplete_cause(run: RunView, n: int) -> str | None:
    """SE-1: complete when `prove` exited 0 and every one of the N requests has accepted
    proofs; None when complete, else the cause."""
    if not run.ok:
        failure = run.run.get("failure")
        message = failure.get("message") if isinstance(failure, dict) else None
        return str(message) if message else "the session did not complete"
    requests = _requests(run)
    accepted = sum(
        1 for i in range(n)
        if requests.get(i) and all(p.get("verdict") == "accept" for p in requests[i])
    )  # fmt: skip
    if accepted != n:
        return f"{accepted} of {n} requests have accepted proofs"
    return None


@functools.cache
def _registry(schema: Path) -> SchemaRegistry:
    return SchemaRegistry.from_tree(schema)


def _listed_cards(root: Path, release: str, run: RunView) -> set[tuple[object, ...]]:
    """The claim cards a run may name (RFC-0014 §Eligibility): those `release.yaml` lists when
    the record exists; until then the card the repository holds for the run's system and
    configuration, by its digest today (a card edited after the run is not the one in force)."""
    record = root / "releases" / release / "release.yaml"
    if record.is_file():
        cards = _list(load_yaml(record).get("claim_cards"))
        return {(c.get("system"), c.get("configuration"), c.get("card_version"), c.get("digest"))
                for c in cards if isinstance(c, dict)}  # fmt: skip
    claim = run.manifest.get("claim")
    claim = claim if isinstance(claim, dict) else {}
    path = card_path(root, str(claim.get("system")), str(claim.get("configuration")))
    if path is None:
        return set()
    card = load_yaml(path)
    return {(card.get("system"), card.get("configuration"), card.get("card_version"),
             file_digest(path))}  # fmt: skip


def eligibility_reasons(root: Path, release: str, run: RunView) -> tuple[str, ...]:
    """SE-3b: the RFC-0014 reason codes that keep a run out of `release`, none when eligible."""
    cards = _listed_cards(root, release, run)
    return tuple(ineligible(run, release, cards, _registry(root / "schema")))


def row_sessions(
    root: Path, release: str, level: object, rung: str, system: str, digest: str | None = None
) -> RowSessions:
    """The row's sessions among the release's runs: the system's runs of the rung's workload
    whose manifest names this level by digest, controls excluded, ordered by start time. A run
    RFC-0014 makes ineligible for the release is kept apart with its reasons (SE-3b): it is never
    counted, never an incomplete attempt, never a replacement and never a control run.

    The row runs one pin, the image of its latest eligible session (`run_image`; the image holds
    the upstream commit and the adapter files built over it). A session made with another image
    is archived, eligible or not: kept as a record and listed in the board, never counted, never
    an attempt (as SE-5 treats a refusal at another pin), and a control run counts only at the
    counted sessions' pin (CH-1b). The pin is read from the records, so a later change of
    system.yaml leaves a release's rows as they are."""
    workload = rung_workload(level, rung, system)
    n = int_of(rung_of(level, rung), "requests_per_session", 0)
    digest = digest or level_digest(root, level)
    slots = int_of(field_of(level, "sessions"), "slots", 3)
    found = []
    controls: list[Session] = []
    kept_out: list[tuple[Session, tuple[str, ...]]] = []
    for path in release_run_dirs(root, release):
        run = RunView.read(path)
        if (run.run.get("system") != system
                or run.get("manifest", "workload", "id") != workload
                or run.get("manifest", "level", "digest") != digest):  # fmt: skip
            continue
        slot = run.get("manifest", "session", "slot")
        # a slot is one of the level's, 1 to `sessions.slots`; a bool is no slot
        valid = isinstance(slot, int) and not isinstance(slot, bool) and 1 <= slot <= slots
        slot = slot if valid and isinstance(slot, int) else None
        reasons = eligibility_reasons(root, release, run)
        if reasons:
            kept_out.append((Session(run, rel(root, path), slot, started_at(run), False, None),
                             reasons))  # fmt: skip
            continue
        if run.run.get("control") is True:  # CH-1b: a control run, never a session
            if run.ok:
                controls.append(Session(run, rel(root, path), None, started_at(run), True, None))
            continue
        cause = _incomplete_cause(run, n)
        if slot is None:
            cause = cause or f"the manifest names no session slot from 1 to {slots}"
        found.append(Session(run, rel(root, path), slot, started_at(run), cause is None, cause))
    found.sort(key=lambda s: (s.started, s.run_id))
    kept_out.sort(key=lambda x: (x[0].started, x[0].run_id))
    pin_in_force = run_image(found[-1].run) if found else None
    elsewhere = [s for s in found if run_image(s.run) != pin_in_force]
    found = [s for s in found if run_image(s.run) == pin_in_force]
    if pin_in_force is not None:  # a run at another pin is archived, eligible or not
        elsewhere += [s for s, _ in kept_out if run_image(s.run) != pin_in_force]
        kept_out = [(s, r) for s, r in kept_out if run_image(s.run) == pin_in_force]
    archived = sorted(elsewhere, key=lambda s: (s.started, s.run_id))
    counted: dict[int, Session] = {}
    for s in found:
        if s.complete and s.slot is not None and s.slot not in counted:
            counted[s.slot] = s
    pin = {_pin(s) for s in counted.values()}
    same_pin = [c for c in controls if len(pin) == 1 and _pin(c) in pin]
    replaced = _replace_for_ch4(counted, found)
    return RowSessions(
        counted, [s for s in found if not s.complete], found, same_pin, replaced=replaced,
        ineligible=kept_out, archived=archived,
    )  # fmt: skip


def run_image(run: RunView) -> object:
    """The image reference a run was made with (manifest `system.image.ref`)."""
    image = run.get("manifest", "system", "image")
    return image.get("ref") if isinstance(image, dict) else image


def _pin(s: Session) -> tuple[object, object]:
    """The image and adapter commit a run was made with (CH-1b: a control run counts only at
    the pin of the row's counted sessions)."""
    return run_image(s.run), s.run.get("manifest", "system", "adapter_commit")


# ---------------------------------------------------------------- RUN


@dataclass(frozen=True)
class P1Refusals:
    """CH-1a, from the system's system.yaml `p1_refusals`: the prover's stops that mean the
    weights are not the committed ones, and the pattern of a prove that exited 0 answering every
    request "failed" (`failed_answer.match`, its group `requests` the failed request indices)."""

    stops: tuple[str, ...] = ()
    failed_answer: re.Pattern[str] | None = None


_EXCEPTION = re.compile(r"\b\w+(Error|Exception): ")


def p1_refusals(root: Path, system: str) -> P1Refusals:
    path = root / "systems" / system / "system.yaml"
    doc = load_yaml(path) if path.is_file() else {}
    declared = doc.get("p1_refusals")
    if not isinstance(declared, dict):
        return P1Refusals()
    answer = declared.get("failed_answer")
    match = answer.get("match") if isinstance(answer, dict) else None
    return P1Refusals(tuple(str(s) for s in _list(declared.get("stops"))),
                      re.compile(str(match)) if match else None)  # fmt: skip


def _p1_refused(line: str, declared: P1Refusals, run: RunView) -> bool:
    """CH-1a: the line names a declared stop; or it is the declared failed answer (a) for
    requests whose honest proofs in the same run were all accepted (b), with no Python exception
    in it (c; a layout guard ends the prover non-zero, so it never matches the answer)."""
    if any(re.search(rf"(?<![\w-]){re.escape(s)}(?![\w-])", line) for s in declared.stops):
        return True
    found = declared.failed_answer.search(line) if declared.failed_answer else None
    if found is None or _EXCEPTION.search(line):
        return False
    indices = [int(i) for i in re.findall(r"\d+", found.groupdict().get("requests") or "")]
    honest = _requests(run)
    return bool(indices) and all(
        honest.get(i) and all(p.get("verdict") == "accept" for p in honest[i]) for i in indices
    )


def _forbidden_flags(root: Path, system: str) -> list[str]:
    path = root / "systems" / system / "system.yaml"
    doc = load_yaml(path) if path.is_file() else {}
    return [str(f) for f in _list(doc.get("forbidden_flags"))]


def _weakened(run: RunView, flags: Sequence[str]) -> list[str]:
    """The recorded tokens that match a forbidden flag, by the glob rule of gate G6 (POL-1),
    with a shell's `-c` script read as tokens too."""
    from iproofs.validate.tree import argv_tokens, forbidden_match  # noqa: PLC0415

    used = []
    for c in _list(run.manifest.get("commands")):
        argv = c.get("argv") if isinstance(c, dict) else None
        used += [t for t in argv_tokens(_list(argv)) if any(forbidden_match(t, f) for f in flags)]
    return used


def _upstream(s: Session) -> object:
    return s.run.get("manifest", "system", "upstream", "commit")


def active_commits(sessions: RowSessions) -> set[object]:
    """SE-5: the upstream commit the row runs now: its counted sessions' commit; with none
    counted, the commit of its latest session. An earlier pin's runs stay records and decide
    nothing at this one."""
    if sessions.counted:
        return {_upstream(s) for s in sessions.counted.values()}
    latest = max(sessions.all, key=lambda s: (s.started, s.run_id), default=None)
    return set() if latest is None else {_upstream(latest)}


def _other_row(root: Path, release: str, system: str, run_id: object, workload: object) -> bool:
    """True when `run_id` is a stored run of the system made for another workload (another
    rung): its refusal record is that row's, not this one's."""
    if not isinstance(workload, str) or not isinstance(run_id, str) or "/" in run_id:
        return False
    path = root / "results" / release / system / run_id / "manifest.json"
    if not path.is_file():
        return False
    manifest = json.loads(path.read_text())
    named = field_of(manifest.get("workload") if isinstance(manifest, dict) else None, "id")
    return named is not None and named != workload


def refusals(
    root: Path, release: str, system: str, sessions: RowSessions, workload: str | None = None
) -> dict[int, str]:
    """SE-5: slot -> the refusal record's repository path, for each record
    `results/<release>/<system>/refusals/slot-<k>.json` (schema `refusal/1`) made at the upstream
    commit the row runs now (`active_commits`) and whose `run_id` is an incomplete run of that
    slot at that commit. A record made at another upstream commit is a record of that pin and is
    not read here (amended 2026-11-15), nor is one whose run is of another rung's workload. A
    record at the row's commit naming another run is refused, so it cannot stand for a run it
    does not describe."""
    out: dict[int, str] = {}
    folder = root / "results" / release / system / "refusals"
    commits = active_commits(sessions)
    for path in sorted(folder.glob("slot-*.json")) if folder.is_dir() else []:
        where = rel(root, path)
        doc = json.loads(path.read_text())
        if not isinstance(doc, dict):
            raise IProofsError(ErrorKind.CONFIG, f"{where}: not a refusal record")
        made_at = (doc.get("upstream") or {}).get("commit")
        if not isinstance(made_at, str):
            raise IProofsError(ErrorKind.CONFIG, f"{where}: names no upstream commit")
        number = path.stem.removeprefix("slot-")
        if not number.isdecimal():
            raise IProofsError(ErrorKind.CONFIG, f"{where}: the file name names no slot")
        slot = int(number)
        named_slot = doc.get("slot", slot)
        if isinstance(named_slot, bool) or named_slot != slot:
            message = f"{where}: slot {named_slot!r} is not the slot its file name gives"
            raise IProofsError(ErrorKind.CONFIG, message)
        if made_at not in commits:
            continue  # a refusal at another pin: kept as a record, it decides nothing here
        ids = {s.run_id for s in sessions.incomplete if s.slot == slot and _upstream(s) in commits}
        named = doc.get("run_id")
        if named not in ids:
            if _other_row(root, release, system, named, workload):
                continue  # a refusal on another rung of the same system
            message = f"{where}: run_id {named!r} is no incomplete run of slot {slot}"
            raise IProofsError(ErrorKind.CONFIG, message)
        out[slot] = where
    return out


def check_run(
    sessions: RowSessions,
    level: object,
    flags: Sequence[str],
    refused: Mapping[int, str] | None = None,
) -> CheckState:
    """RUN: held when every slot has a complete session and no counted session used a
    weakening flag; failed on a weakening flag, a slot with `attempts_per_slot` incomplete
    runs and none complete, or a slot with a refusal record (SE-5) and none complete; else
    undecided, `not run`. Incomplete runs count as attempts at the row's current upstream
    commit only (`active_commits`)."""
    for s in sessions.counted_in_order():
        used = _weakened(s.run, flags)
        if used:
            return CheckState(FAILED, None, (f"{s.path}/manifest.json",),
                              f"{s.run_id} used {', '.join(sorted(set(used)))}")  # fmt: skip
    slots = int_of(field_of(level, "sessions"), "slots", 3)
    attempts = int_of(field_of(level, "sessions"), "attempts_per_slot", 5)
    commits = active_commits(sessions)
    for k in range(1, slots + 1):
        tried = [s for s in sessions.incomplete if s.slot == k and _upstream(s) in commits]
        if k not in sessions.counted and refused and k in refused:
            return CheckState(FAILED, None, (refused[k], *(f"{s.path}/run.json" for s in tried)),
                              f"slot {k}: the system refused the request (SE-5)")  # fmt: skip
        if k not in sessions.counted and len(tried) >= attempts:
            return CheckState(FAILED, None, tuple(f"{s.path}/run.json" for s in tried),
                              f"slot {k} has {len(tried)} incomplete runs")  # fmt: skip
    evidence = [f"{s.path}/run.json" for s in sessions.counted_in_order()]
    missing = [k for k in range(1, slots + 1) if k not in sessions.counted]
    if missing:
        slots_text = ", ".join(str(k) for k in missing)
        return _undecided(NOT_RUN, evidence, f"no complete session in slot {slots_text}")
    return _held(evidence)


# ---------------------------------------------------------------- MODEL, PROMPT, REPLY


@dataclass(frozen=True, slots=True)
class Trial:
    control: str
    position: str | None
    outcome: str
    seed_index: int
    evidence: str
    sent: str = ""  # the changed input as recorded (`mutation`), with the session it was sent in


def _position(trial: Mapping[str, object]) -> str | None:
    """C1's reply position, as the runner records it on each trial (`detail.position`); a C1
    trial without one counts at no position."""
    detail = trial.get("detail")
    position = detail.get("position") if isinstance(detail, Mapping) else None
    return str(position) if position in C1_POSITIONS else None


def _interior_ok(seed: object, trial: Mapping[str, object], output: int) -> bool:
    """CH-3: an interior trial k mutates `seeded_index(control_seed, "C1-interior", k, R - 2)
    + 1`; a trial at another index does not count."""
    from iproofs.controls import seeded_index  # noqa: PLC0415

    mutation = trial.get("mutation")
    index = mutation.get("index") if isinstance(mutation, Mapping) else None
    k = trial.get("seed_index")
    if not isinstance(index, int) or not isinstance(k, int) or not isinstance(seed, str):
        return False
    return index == seeded_index(seed, "C1-interior", k, output - 2) + 1


def control_trials(
    sessions: RowSessions, output: int, refusals: P1Refusals | None = None
) -> tuple[list[Trial], list[str], str | None]:
    """Every trial of the counted sessions' `controls.json`, with the ids of the controls
    present and the note of a perturbed commitment equal to the honest one (CH-2). A P1
    `prover_failed` trial that is not a declared refusal counts as `error` (CH-1a)."""
    declared = refusals or P1Refusals()
    trials: list[Trial] = []
    present: list[str] = []
    same_commitment = None
    runs: list[tuple[Session, frozenset[str] | None]] = [
        (s, None) for s in sessions.counted_in_order()
    ]
    runs += [(c, P1_FROM_CONTROL_RUNS) for c in sessions.control_runs]
    for s, only in runs:
        doc = s.run.controls
        if not isinstance(doc, dict):
            continue
        path = f"{s.path}/controls.json"
        perturbed = doc.get("perturbed_commitment")
        honest = s.run.get("manifest", "commitment", "commitment_id")
        if isinstance(perturbed, dict) and perturbed.get("commitment_id") == honest:
            same_commitment = "the weight change left the commitment unchanged (CH-2)"
        seed = doc.get("control_seed")
        for i, c in enumerate(_list(doc.get("controls"))):
            if not isinstance(c, dict):
                continue
            cid = str(c.get("id"))
            if only is not None and cid not in only:
                continue  # CH-1b: a control run gives P1 only
            present.append(cid)
            for t in _list(c.get("trials")):
                if not isinstance(t, dict):
                    continue
                position = _position(t) if cid == "C1" else None
                outcome = str(t.get("outcome"))
                if outcome == "prover_failed" and not _p1_refused(
                    str(t.get("raw_last_line") or ""), declared, s.run
                ):
                    outcome = "error"
                if (
                    position == "interior"
                    and outcome not in UNCOUNTED
                    and not _interior_ok(seed, t, output)
                ):
                    continue  # not the seeded interior position: it does not count
                sent = json.dumps([s.path, t.get("mutation")], sort_keys=True)
                trials.append(Trial(cid, position, outcome, int(t.get("seed_index") or 0),
                                    f"{path}#/controls/{i}", sent))  # fmt: skip
    return trials, present, same_commitment


@dataclass(frozen=True)
class RowPin:
    """The row a reproduction record must name (CH-8): its rung and the upstream commit it runs
    now (`active_commits`)."""

    rung: str
    commits: frozenset[object]


def _reproduction(root: Path, release: str, system: str, check: str, row: RowPin) -> Path | None:
    """CH-8: the record `results/<release>/<system>/reproductions/<check>.json` when it is a JSON
    object that names this row's rung (`rung`) and upstream commit (`upstream.commit`) and says
    upstream's own command accepted the changed input (`accepted: true`); else None."""
    path = root / "results" / release / system / "reproductions" / f"{check}.json"
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text())
    except ValueError:
        return None
    if not isinstance(doc, dict):
        return None
    upstream = doc.get("upstream")
    commit = upstream.get("commit") if isinstance(upstream, dict) else None
    if doc.get("accepted") is not True or doc.get("rung") != row.rung:
        return None
    return path if isinstance(commit, str) and commit in row.commits else None


def control_state(
    trials: Sequence[Trial],
    present: Sequence[str],
    control: str,
    refused: frozenset[str],
    position: str | None = None,
) -> CheckState:
    """One control at one position: failed when a counted trial was accepted, held when at
    least 3 counted trials (`void` and `error` left out, CH-1) were all refused, else
    undecided: `not run` when the control is absent or has no trial here, `not resolved`
    otherwise (trials ran and none counted, or too few were refused)."""
    mine = [t for t in trials if t.control == control and t.position == position]
    counted = [t for t in mine if t.outcome not in UNCOUNTED]
    evidence = tuple(dict.fromkeys(t.evidence for t in mine))
    where = control if position is None else f"{control} at the {position} position"
    if any(t.outcome == "accepted" for t in counted):
        return CheckState(FAILED, None, evidence, f"{where}: a trial was accepted")
    if control not in present or not mine:
        return _undecided(NOT_RUN, evidence, f"{where}: no trial stored")
    if not counted:  # the trials ran and decided nothing (RFC-0018 §The six checks)
        return _undecided(NOT_RESOLVED, evidence, f"{where}: no counted trial stored")
    if len(counted) >= COUNTED_TRIALS and all(t.outcome in refused for t in counted):
        return CheckState(HELD, None, evidence)
    held = sum(t.outcome in refused for t in counted)
    return _undecided(NOT_RESOLVED, evidence, f"{where}: {held} of {COUNTED_TRIALS} trials refused")


def _reproduced(
    state: CheckState, root: Path, release: str, system: str, check: str, row: RowPin
) -> CheckState:
    """CH-8: a failure from an accepted trial stands only with a reproduction record."""
    if state.state != FAILED:
        return state
    found = _reproduction(root, release, system, check, row)
    if found is None:
        return _undecided(NOT_REPRODUCED, state.evidence, state.note)
    return CheckState(FAILED, None, (*state.evidence, rel(root, found)), state.note)


def what_ran(
    trials: Sequence[Trial],
    parts: Sequence[tuple[str, str | None]],
    refused: Mapping[str, frozenset[str]],
) -> tuple[dict[str, object], ...]:
    """CH-1c: per control and position, the counted trials (`void` and `error` left out), how many
    of them were refused, how many of those the prover refused by making no proof (`no_proof`: a
    declared P1 stop, CH-1a; the rest reached a verifier), and how many distinct changed inputs
    they sent: a trial at a fixed change (C1 at the first and last positions, C3, P1) sends the
    same input as the others."""
    out: list[dict[str, object]] = []
    for control, position in parts:
        counted = [t for t in trials if t.control == control and t.position == position
                   and t.outcome not in UNCOUNTED]  # fmt: skip
        if not counted:
            continue
        out.append({"control": control, "position": position, "trials": len(counted),
                    "refused": sum(t.outcome in refused[control] for t in counted),
                    "no_proof": sum(t.outcome == "prover_failed" for t in counted),
                    "inputs": len({t.sent for t in counted})})  # fmt: skip
    return tuple(out)


VERIFIER_REFUSED = frozenset({"rejected"})
PROVER_REFUSED = frozenset({"rejected", "prover_failed"})  # P1: no accepted proof


def coverage_state(sessions: RowSessions, output: int) -> CheckState:
    """REPLY, first half (RFC-0017 INV-REQ-2): every request's accepted proofs claim
    `output` reply tokens between them."""
    for s in sessions.counted_in_order():
        for i, proofs in sorted(_requests(s.run).items()):
            claimed = sum(len(_list(p.get("claimed_output"))) for p in proofs)
            if claimed != output:
                return CheckState(FAILED, None, (f"{s.path}/run.json",),
                                  f"{s.run_id} request {i}: {claimed} of {output} reply tokens "
                                  "covered")  # fmt: skip
    return _held(f"{s.path}/run.json" for s in sessions.counted_in_order())


# ---------------------------------------------------------------- NO WEIGHT FILE (CH-4)


REVERIFY_RECORD = "reverify/reverify.json"  # CH-4a, beside the session's run.json
GPU_SEEN = "a GPU was visible"


def _trace_gap(trace: Mapping[str, object]) -> str | None:
    """Why one verify trace does not meet CH-4 (a) to (c), `opened` when it names a model file
    the call read, or None when it meets them."""
    files = [
        f
        for f in _list(trace.get("model_files_opened"))
        if isinstance(f, dict) and f.get("ok") is True
    ]  # a failed open read nothing
    if files:
        return "opened"
    if trace.get("tool") is None:
        return "no trace tool"
    if trace.get("gpu_visible") is not False:
        return GPU_SEEN
    if trace.get("model_files_present") is not False:
        return "model files were present"
    return None


def _reverified(s: Session) -> dict[str, str]:
    """CH-4a: proof id -> repository path of its re-verify trace, for the proofs a re-verify of
    this run (its run id and image) accepted with the same proof bytes: the sha256 the
    re-verify recorded is the one the session's manifest records for that proof."""
    path = s.run.path / REVERIFY_RECORD
    if not path.is_file():
        return {}
    doc = json.loads(path.read_text())
    image = s.run.get("manifest", "system", "image", "ref")
    if doc.get("run_id") != s.run_id or (doc.get("image") or {}).get("ref") != image:
        return {}
    digests = {str(p.get("proof_id")): p.get("digest")
               for p in _list(s.run.get("manifest", "proofs")) if isinstance(p, dict)}  # fmt: skip
    return {str(p["proof_id"]): str(p["trace"]) for p in _list(doc.get("proofs"))
            if isinstance(p, dict) and p.get("verdict") == "accept" and p.get("trace")
            and _inside_reverify(s, str(p["trace"]))
            and p.get("proof_digest") is not None
            and p.get("proof_digest") == digests.get(str(p["proof_id"]))}  # fmt: skip


def _inside_reverify(s: Session, trace: str) -> bool:
    """A re-verify trace is a file of this run's own reverify/verify-trace/, never a path
    that leads to another run's trace."""
    folder = (s.run.path / "reverify" / "verify-trace").resolve()
    return (s.run.path / trace).resolve().is_relative_to(folder)


def _session_traces(s: Session) -> tuple[list[str], list[str], list[str]]:
    """(traces that name an opened model file, gaps, evidence) of one session's verdicts: each
    verdict meets CH-4 through its own trace or, where that one does not, a re-verify of the
    same proof (CH-4a)."""
    opened: list[str] = []
    gaps: list[str] = []
    evidence = [f"{s.path}/verify-trace/"]
    again = _reverified(s)
    if again:
        evidence.append(f"{s.path}/{REVERIFY_RECORD}")
    for p in _list(s.run.run.get("proofs")):
        if not isinstance(p, dict) or p.get("verdict") is None:
            continue
        pid = str(p.get("proof_id"))
        path = s.run.path / "verify-trace" / f"{pid}.json"
        if not path.is_file():
            gaps.append(f"{s.run_id}/{pid}: no trace")
            continue
        gap = _trace_gap(json.loads(path.read_text()))
        if gap == "opened":
            opened.append(f"{s.path}/verify-trace/{pid}.json")
            continue
        if gap is not None and pid in again and (s.run.path / again[pid]).is_file():
            other = _trace_gap(json.loads((s.run.path / again[pid]).read_text()))
            if other == "opened":
                opened.append(f"{s.path}/{again[pid]}")
                continue
            gap = None if other is None else gap
        if gap is not None:
            gaps.append(f"{s.run_id}/{pid}: {gap}")
    return opened, gaps, evidence


def _replace_for_ch4(
    counted: dict[int, Session], found: Sequence[Session]
) -> list[tuple[Session, Session, str]]:
    """SE-3a: a counted session whose verdicts miss CH-4 only because a GPU was visible on its
    host (no model file opened, every trace written), and that has no re-verify, gives its slot to
    the first later complete session of the same pin (image and adapter commit) whose verdicts
    all meet CH-4. Returns (replaced, replacement, reason); `counted` is updated in place."""
    out: list[tuple[Session, Session, str]] = []
    for slot, s in sorted(counted.items()):
        opened, gaps, _ = _session_traces(s)
        if opened or not gaps or not all(g.endswith(GPU_SEEN) for g in gaps) or _reverified(s):
            continue
        pin = (s.run.get("manifest", "system", "image", "ref"),
               s.run.get("manifest", "system", "adapter_commit"))  # fmt: skip
        for t in found:
            same = (t.run.get("manifest", "system", "image", "ref"),
                    t.run.get("manifest", "system", "adapter_commit")) == pin  # fmt: skip
            if not (t.complete and t.slot == slot and t.started > s.started and same):
                continue
            t_opened, t_gaps, _ = _session_traces(t)
            if not t_opened and not t_gaps:
                counted[slot] = t
                out.append(
                    (
                        s,
                        t,
                        "its verify ran on a host with a GPU visible and its proofs "
                        f"were not kept to verify again (SE-3a); slot {slot} counts {t.run_id}",
                    )
                )
                break
    return out


def gaps_note(gaps: Sequence[str]) -> str:
    """The note of a Verify without weights check short of passing, from its gaps ("<run>/<proof>:
    <why>"): the first session's run id, why its verdicts miss CH-4 and on how many requests'
    verify calls; a visible GPU adds that none of them was verified again on a host with no GPU
    (CH-4a); then how many more sessions miss it."""
    by: dict[str, dict[str, int]] = {}
    for g in gaps:
        where, _, why = g.partition(": ")
        run = where.rpartition("/")[0] or where
        by.setdefault(run, {})
        by[run][why] = by[run].get(why, 0) + 1
    run, whys = next(iter(by.items()))
    said = []
    for why, k in whys.items():
        calls = f"{k} request's verify call" if k == 1 else f"{k} requests' verify calls"
        again = (", and none was verified again on a host with no GPU" if why == GPU_SEEN
                 else "")  # fmt: skip
        said.append(f"{why} on {calls}{again}")
    more = len(by) - 1
    tail = f"; {more} more {'session' if more == 1 else 'sessions'} too" if more else ""
    return f"{run}: {'; '.join(said)}{tail}"


def no_weight_file_state(sessions: RowSessions) -> CheckState:
    """Held when every counted verdict has a trace written by a trace tool, with no GPU
    visible, no model file present and no model file opened, its own or a re-verify's of the same
    proof (CH-4a); failed when a trace names a model file; else undecided: `not run` for a
    missing trace or no trace tool (CH-4), `not resolved` when every verdict was traced but a GPU
    or a model file was in reach (the test ran and decided nothing)."""
    if not sessions.counted:
        return _undecided(NOT_RUN, (), "no counted session")
    opened: list[str] = []
    gaps: list[str] = []
    evidence: list[str] = []
    for s in sessions.counted_in_order():
        o, g, ev = _session_traces(s)
        opened += o
        gaps += g
        evidence += ev
    if opened:
        return CheckState(FAILED, None, tuple(opened), "a verify call opened a model file")
    if gaps:
        traced = not any(g.endswith((": no trace", ": no trace tool")) for g in gaps)
        return _undecided(NOT_RESOLVED if traced else NOT_RUN, evidence, gaps_note(gaps))
    return _held(evidence)


# ---------------------------------------------------------------- FIDELITY (FI-6)


def fidelity_path(root: Path, release: str, rung: str) -> Path:
    return root / "results" / release / "fidelity" / rung / "fidelity.json"


def fidelity_state(root: Path, release: str, rung: str, system: str, digest: str) -> CheckState:
    """FIDELITY: the row's state as the rung's `fidelity.json` computed it."""
    path = fidelity_path(root, release, rung)
    if not path.is_file():
        return _undecided(NOT_RUN, (), "no fidelity.json for the rung")
    doc = json.loads(path.read_text())
    where = (rel(root, path),)
    level = doc.get("level")
    if not isinstance(level, dict) or level.get("digest") != digest:
        return _undecided(NOT_RUN, where, "fidelity.json names another level digest")
    row = (doc.get("rows") or {}).get(system)
    if not isinstance(row, dict):
        return _undecided(NOT_RUN, where, "fidelity.json has no row for the system")
    state, cause = row.get("state"), row.get("cause")
    if state in (HELD, FAILED):
        return CheckState(str(state), None, where)
    if state == UNDECIDED and cause in _CAUSE_ORDER:
        return _undecided(str(cause), where)
    return _undecided(NOT_RESOLVED, where, f"fidelity.json state {state!r}")


# ---------------------------------------------------------------- the row


def _limit(level: object, system: str, check: str) -> CheckState | None:
    """CH-5: a test the system's design makes impossible, recorded in the level file as
    `systems.<id>.limits.<check>` {words, source}: undecided, `system limit`."""
    limits = field_of(field_of(field_of(level, "systems") or {}, system) or {}, "limits") or {}
    found = field_of(limits, check)
    if found is None:
        return None
    source = field_of(found, "source")
    return _undecided(SYSTEM_LIMIT, () if source is None else (str(source),),
                      str(field_of(found, "words") or "") or None)  # fmt: skip


def row_checks(
    root: Path, release: str, level: object, rung: str, system: str
) -> dict[str, CheckState]:
    """The six checks of one row, in table order (CH-7)."""
    digest = level_digest(root, level)
    sessions = row_sessions(root, release, level, rung, system, digest)
    return checks_from(root, release, level, rung, system, sessions, digest)


def checks_from(
    root: Path,
    release: str,
    level: object,
    rung: str,
    system: str,
    sessions: RowSessions,
    digest: str,
) -> dict[str, CheckState]:
    """`row_checks` over sessions already read."""
    output = int_of(field_of(level, "request"), "output_tokens", 0)
    trials, present, same = control_trials(sessions, output, p1_refusals(root, system))

    def control(cid: str, refused: frozenset[str], position: str | None = None) -> CheckState:
        return control_state(trials, present, cid, refused, position)

    row = RowPin(rung, frozenset(active_commits(sessions)))
    model = _combine([control("P1", PROVER_REFUSED), control("C3", VERIFIER_REFUSED)])
    model = _reproduced(model, root, release, system, "model", row)
    if same is not None:  # CH-2: W' committed as W, so no trial of MODEL tested anything
        model = _undecided(NOT_RUN, model.evidence, same)
    coverage = coverage_state(sessions, output)
    positions = _combine([control("C1", VERIFIER_REFUSED, p) for p in C1_POSITIONS])
    positions = _reproduced(positions, root, release, system, "reply", row)
    reply = coverage if coverage.state == FAILED else _combine([coverage, positions])
    how = {"P1": PROVER_REFUSED, "C1": VERIFIER_REFUSED, "C2": VERIFIER_REFUSED,
           "C3": VERIFIER_REFUSED}  # fmt: skip
    model = replace(model, trials=what_ran(trials, (("P1", None), ("C3", None)), how))
    reply = replace(reply, trials=what_ran(trials, [("C1", p) for p in C1_POSITIONS], how))
    out = {
        "run": check_run(
            sessions,
            level,
            _forbidden_flags(root, system),
            refusals(root, release, system, sessions, rung_workload(level, rung, system)),
        ),
        "model": model,
        "prompt": replace(
            _reproduced(control("C2", VERIFIER_REFUSED), root, release, system, "prompt", row),
            trials=what_ran(trials, (("C2", None),), how),
        ),
        "reply": reply,
        "no_weight_file": no_weight_file_state(sessions),
        "fidelity": fidelity_state(root, release, rung, system, digest),
    }
    if not sessions.counted:  # CH-1: the checks run against counted sessions' proofs
        for name in ("model", "prompt", "reply", "no_weight_file"):
            if out[name].state != FAILED:
                out[name] = _undecided(NOT_RUN, out[name].evidence, "no counted session")
    for name in CHECKS:
        limit = _limit(level, system, name)
        if limit is not None and out[name].state != FAILED:
            out[name] = limit
    return out


def passed(checks: Mapping[str, CheckState]) -> bool:
    """A row passed when all six checks held."""
    return all(checks[name].state == HELD for name in CHECKS)
