"""The Level 1 board (STANDARD.md §4, §9): `releases/<release>/board.json`, schema `board/2`.

`build_board` reads stored records only (the release's runs, the rungs' `fidelity.json` and
`teacher-forced.json`, the baseline runs, the claim cards and `reference/<release>.yaml`) and
returns a `board/2` tree; it writes nothing and reads no clock, so the same records give the same
bytes. Every row carries the twenty figures of §4.2 or lists the ones it lacks, with the reason
(§4.1). The order rule (§9) is a set of pure functions over `RowSummary` values.
"""

import json
import statistics
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from iproofs import __version__
from iproofs.checks import (
    CHECKS,
    HELD,
    REVERIFY_RECORD,
    RowSessions,
    Session,
    checks_from,
    fidelity_path,
    field_of,
    int_of,
    level_id,
    rel,
    release_run_dirs,
    row_identity,
    row_sessions,
    started_at,
)
from iproofs.derive import (
    QuantityTree,
    generation_seconds,
    held_seconds,
    one_time_mark,
    one_time_seconds,
    phases_within,
    pooled_per_reply,
    served_rate,
    usd,
    whole_phases,
)
from iproofs.errors import ErrorKind, IProofsError
from iproofs.fidelity import run_slots as fidelity_run_slots
from iproofs.fidelity import with_steps as fidelity_with_steps
from iproofs.glyph import (
    HOLLOW,
    NOT_READ,
    Coverage,
    faithful_model,
    glyph,
    load_proof_build,
    load_properties,
    statement_petals,
)
from iproofs.level import constant_digests, constants_match, level_digest, level_file
from iproofs.model import card_path
from iproofs.proof_build import record_path
from iproofs.provenance import file_digest
from iproofs.quantity import TIME_UNITS, Grade, NullReason, Scope, SourceKind, Unit
from iproofs.runview import RunView
from iproofs.serialize import load_yaml
from iproofs.setups import SETUP_RECORD, SETUPS, record_problems

# The constants a serving run used and must share with the level to be the baseline (§3.1)
BASELINE_CONSTANTS = ("request", "prompts", "baseline")
# §11.4: what a record made before STANDARD.md cannot give; the board adds the commit
NOT_RECORDED = "not recorded before STANDARD.md"
NOT_STATED = "not stated"  # §4.4: the publisher's silence, printed as such
MARKS, ADAPTER = "marks", "adapter"  # §4.3: where a generation part comes from
NOT_ON_VERIFIER_HOST = "not measured on verifier-cpu-hosted"  # §4.2 #13
NOT_READ_AT_PIN = "not read at the pin"  # §4.2 #20
GPU_HOUR, INSTANCE_HOUR = "USD/gpu_hour", "USD/instance_hour"

# ---------------------------------------------------------------- order rule (§9)


@dataclass(frozen=True, slots=True)
class RowSummary:
    """What §9 reads of one row: whether it passed the six checks and carries every required
    figure, its pooled total multiple and each counted session's own."""

    system: str
    passed: bool
    complete: bool
    total: float | None = None
    sessions: tuple[float, ...] = ()

    @property
    def ranked(self) -> bool:
        """§4.1, §9: a row that passed the six checks with every figure of §4.2."""
        return self.passed and self.complete and self.total is not None and bool(self.sessions)


def placed_above(a: RowSummary, b: RowSummary, margin: float) -> bool:
    """§9: A above B when A's pooled total multiple is at most (1 - margin) times B's and A's
    highest session multiple is below B's lowest."""
    if a.total is None or b.total is None or not a.sessions or not b.sessions:
        return False
    return a.total <= (1 - margin) * b.total and max(a.sessions) < min(b.sessions)


def positions(rows: Sequence[RowSummary], margin: float) -> dict[str, int]:
    """§9: each ranked row's position, 1 plus the number of ranked rows placed above it."""
    ranked = [r for r in rows if r.ranked]
    return {
        r.system: 1 + sum(placed_above(o, r, margin) for o in ranked if o is not r) for r in ranked
    }


def order(rows: Sequence[RowSummary], margin: float) -> list[tuple[RowSummary, int | None]]:
    """§9: ranked rows by position (equal positions alphabetical), then every other row
    alphabetical. Pairs (row, position or None)."""
    at = positions(rows, margin)
    ranked = sorted((r for r in rows if r.ranked), key=lambda r: (at[r.system], r.system))
    rest = sorted((r for r in rows if not r.ranked), key=lambda r: r.system)
    return [(r, at.get(r.system)) for r in (*ranked, *rest)]


# ---------------------------------------------------------------- quantities


def _quantity(
    value: float | None,
    unit: Unit,
    scope: Scope | None,
    formula: str,
    inputs: Sequence[str],
    note: str | None = None,
    reason: NullReason = NullReason.MISSING_INPUT,
) -> QuantityTree:
    """A quantity the board computes from record fields that are not quantities (release times,
    events, metrics), with its inputs as pointers. A null one carries why in `note`."""
    out: QuantityTree = {
        "value": value,
        "unit": str(unit),
        "scope": None if scope is None else str(scope),
        "grade": str(Grade.DERIVED),
        "source": {
            "kind": str(SourceKind.DERIVATION),
            "ref": f"derive:{formula}@{__version__}",
            "inputs": list(inputs) or ["(no input)"],
        },
        "null_reason": None if value is not None else str(reason),
    }
    if note:
        out["note"] = note[:500]
    return out


def _stats(n: int, mean: float, low: float, high: float, median: float,
           stdev: float | None = None) -> dict[str, object]:  # fmt: skip
    return {"n": n, "n_failed": 0, "mean": mean, "stdev": stdev, "min": low, "max": high,
            "median": median}  # fmt: skip


def _mean(values: Sequence[float | None], unit: Unit, scope: Scope | None, formula: str,
          inputs: Sequence[str], cause: str) -> QuantityTree:  # fmt: skip
    """The mean over counted sessions with its range, or null with `cause` when a session has
    no value or there is no session."""
    if not values or any(v is None for v in values):
        return _quantity(None, unit, scope, formula, inputs, cause)
    xs = [float(v) for v in values if v is not None]
    out = _quantity(statistics.mean(xs), unit, scope, formula, inputs)
    out["stats"] = _stats(len(xs), statistics.mean(xs), min(xs), max(xs), statistics.median(xs),
                          statistics.stdev(xs) if len(xs) >= 2 else None)  # fmt: skip
    return out


def _pooled(pairs: Sequence[tuple[float | None, int]], unit: Unit, formula: str,
            inputs: Sequence[str], cause: str) -> QuantityTree:  # fmt: skip
    """§4.2 #1: a cost pooled over the counted sessions (summed held seconds over summed
    replies), its range and median each session's own; null with `cause` when a session lacks
    it."""
    if not pairs or any(v is None for v, _ in pairs):
        return _quantity(None, unit, Scope.PROVE_SESSION, formula, inputs, cause)
    p = pooled_per_reply([(float(v), r) for v, r in pairs if v is not None])
    out = _quantity(p.value, unit, Scope.PROVE_SESSION, formula, inputs)
    out["stats"] = _stats(p.n, p.value, p.low, p.high, p.median)
    return out


def _map(q: QuantityTree, f: Callable[[float], float], unit: Unit, formula: str,
         inputs: Sequence[str], cause: str | None,
         decreasing: bool = False) -> QuantityTree:  # fmt: skip
    """`f` of a pooled or mean figure and of its range, at the figure's own scope: a price, a
    division by the baseline or the request's tokens over it. Null when `q` is, or with
    `cause` when the other operand is missing. `decreasing` swaps the range's ends."""
    v, scope = q.get("value"), q.get("scope")
    if not isinstance(v, int | float) or cause is not None:
        why = cause if cause is not None else str(q.get("note") or q.get("null_reason"))
        return _quantity(None, unit, None if scope is None else Scope(str(scope)), formula,
                         inputs, why)  # fmt: skip
    out = _quantity(f(float(v)), unit, None if scope is None else Scope(str(scope)), formula,
                    inputs)  # fmt: skip
    stats = q.get("stats")
    if isinstance(stats, dict):
        low, high = f(float(stats["min"])), f(float(stats["max"]))
        if low != high and decreasing != (low > high):
            raise IProofsError(ErrorKind.INTERNAL, f"{formula}: the range runs the wrong way")
        out["stats"] = _stats(int(stats["n"]), f(float(v)), min(low, high), max(low, high),
                              f(float(stats["median"])))  # fmt: skip
    return out


# ---------------------------------------------------------------- price (§4.6)


@dataclass(frozen=True, slots=True)
class Price:
    """§4.6: the rate a profile's held hardware is priced at, from `reference/<release>.yaml`:
    per bound GPU-hour on a GPU profile, per instance-hour on a CPU profile. `rate` is None with
    `cause` when the file holds no price for the profile."""

    profile: str
    gpu: bool
    rate: float | None
    basis: str | None
    date: str | None
    ref: str
    cause: str | None = None

    @property
    def unit(self) -> str:
        return GPU_HOUR if self.gpu else INSTANCE_HOUR

    def block(self) -> dict[str, object]:
        return {"profile": self.profile, "rate": self.rate, "unit": self.unit,
                "basis": self.basis, "date": self.date, "source": self.ref,
                "cause": self.cause}  # fmt: skip


def price_of(root: Path, release: str, profile: str) -> Price:
    """§4.6: the price of `profile`: `profiles.<profile>.cost` names a basis of `costs`, else the
    file's `cost`; a profile with no GPU is a CPU profile, priced per instance-hour."""
    rel_path = f"reference/{release}.yaml"
    path = root / rel_path
    tree = load_yaml(path) if path.is_file() else {}
    found = (tree.get("profiles") or {}).get(profile)  # type: ignore[attr-defined]
    at = f"{rel_path}#/profiles/{profile}"
    if not isinstance(found, Mapping):
        return Price(profile, True, None, None, None, at, f"{rel_path} has no profile {profile}")
    if found.get("gpu") is None:
        return Price(profile, False, None, None, None, at,
                     f"{rel_path} holds no instance price for the CPU profile "
                     f"{profile}")  # fmt: skip
    basis = found.get("cost")
    entry = (tree.get("costs") or {}).get(basis) if basis else tree.get("cost")  # type: ignore[attr-defined]
    ref = f"{rel_path}#/costs/{basis}" if basis else f"{rel_path}#/cost"
    q = entry.get("price_per_gpu_hour_usd") if isinstance(entry, Mapping) else None
    rate = q.get("value") if isinstance(q, Mapping) else None
    if not isinstance(rate, int | float) or isinstance(rate, bool) or rate <= 0:
        return Price(profile, True, None, None, None, ref, f"{ref} holds no price per GPU-hour")
    date = entry.get("date") if isinstance(entry, Mapping) else None
    return Price(profile, True, float(rate), str(basis or "cost"),
                 None if date is None else str(date), f"{ref}/price_per_gpu_hour_usd")  # fmt: skip


class Prices:
    """The profiles' prices of one release, each read once."""

    def __init__(self, root: Path, release: str) -> None:
        self.root, self.release = root, release
        self._found: dict[str, Price] = {}

    def __call__(self, profile: str) -> Price:
        if profile not in self._found:
            self._found[profile] = price_of(self.root, self.release, profile)
        return self._found[profile]


# ---------------------------------------------------------------- sessions' figures (§4.2, §4.3)


def bound_gpus(run: RunView) -> int | None:
    """The GPUs the session bound: `machine.gpu.bound_indices`, a single `bound_index`, else
    run.json `inputs.gpu_count`."""
    gpu = run.get("manifest", "machine", "gpu")
    if isinstance(gpu, dict):
        indices = gpu.get("bound_indices")
        if isinstance(indices, list) and indices:
            return len(indices)
        if isinstance(gpu.get("bound_index"), int):
            return 1
    count = run.get("run", "inputs", "gpu_count", "value")
    return count if isinstance(count, int) and count > 0 else None


def reply_times(run: RunView) -> list[int]:
    """Each request's reply release: the last release among its proofs (a request proved in
    several proofs releases its reply with its last one)."""
    by_request: dict[object, int] = {}
    proofs = run.run.get("proofs")
    for i, p in enumerate(proofs if isinstance(proofs, list) else []):
        t = p.get("release_mono_ns") if isinstance(p, dict) else None
        if isinstance(t, int):
            key = p.get("request_index", f"proof-{i}")
            by_request[key] = max(t, by_request.get(key, t))
    return sorted(by_request.values())


def _event(run: RunView, name: str) -> int | None:
    events = run.run.get("events")
    for e in events if isinstance(events, list) else []:
        if isinstance(e, dict) and e.get("event") == name and isinstance(e.get("mono_ns"), int):
            return int(e["mono_ns"])
    return None


def _profile(run: RunView) -> str | None:
    found = run.get("manifest", "profile", "prover")
    return found if isinstance(found, str) and found else None


def _legacy(run: RunView) -> bool:
    """§11.4: a record made before STANDARD.md (its manifest names no prover identity)."""
    return not isinstance(run.manifest.get("identity"), dict)


@dataclass(frozen=True, slots=True)
class Setup:
    """A stored setup a session reused (§4.2 #7): its record, the profile it held and its own
    held seconds, and what the session's restore of it took."""

    id: str
    record: str
    profile: str
    seconds: float
    restore_seconds: float


def _setup_of(run: RunView, root: Path) -> Setup | str | None:
    """The setup a session reused (run.json `setup`), its record read from
    `<results>/<release>/<system>/_setups/<setup id>/setup.json` beside the session and checked
    against the digest the session recorded; None when the session reused none, or why the
    record cannot give its figures. A record whose digest is not the one the session names
    stops the board."""
    ref = run.run.get("setup")
    if not isinstance(ref, dict):
        return None
    sid = str(ref.get("setup_id"))
    path = run.path.parent / SETUPS / sid / SETUP_RECORD
    if not path.is_file():
        return f"the setup record {sid} is not stored"
    got = file_digest(path)
    if got != ref.get("record_digest"):
        raise IProofsError(ErrorKind.INTEGRITY, f"{path}: digest {got}; the session "
                           f"{run.run_id} names {ref.get('record_digest')}")  # fmt: skip
    doc = json.loads(path.read_text())
    problems = record_problems(doc)
    if problems:
        raise IProofsError(ErrorKind.INTEGRITY, f"{path}: {problems[0]}")
    spent = (doc.get("gpu_seconds") or {}).get("value")
    profile = (doc.get("profile") or {}).get("prover")
    restore = (ref.get("restore_seconds") or {}).get("value")
    if not isinstance(spent, int | float) or not isinstance(profile, str):
        return f"the setup record {sid} holds no held seconds or no profile"
    if not isinstance(restore, int | float):
        return f"the session {run.run_id} records no restore time of its setup"
    return Setup(sid, rel(root, path), profile, float(spent), float(restore))


def _adapter_split(run: RunView, phase: str) -> tuple[float | None, str | None,
                                                      dict[str, object] | None]:  # fmt: skip
    """§4.3: the seconds the adapter reports for its generation phase `phase` of `prove`, once
    the whole prove phases it reports sum to the harness-timed prove call within 1 %:
    (seconds, None, check); else (None, why, check or None)."""
    found = run.get("run", "adapter_phases", "prove")
    phases = {str(k): float(v["value"]) for k, v in found.items()
              if isinstance(v, dict) and isinstance(v.get("value"), int | float)} \
        if isinstance(found, dict) else {}  # fmt: skip
    if phase not in phases:
        return None, f"the adapter reports no {phase} phase of prove", None
    call = run.get("run", "metrics", "prove_call_seconds", "value")
    if not isinstance(call, int | float):
        return None, "no harness-timed prove call", None
    whole = whole_phases(phases)
    within = phases_within(whole, float(call))
    check: dict[str, object] = {"run_id": run.run_id, "phases_seconds": sum(whole.values()),
                                "prove_call_seconds": float(call), "within": within}  # fmt: skip
    if not within:
        return None, (f"the adapter's prove phases sum to {sum(whole.values()):.1f} s, the "
                      f"prove call took {float(call):.1f} s"), check  # fmt: skip
    return phases[phase], None, check


@dataclass(frozen=True, slots=True)
class SessionFigures:
    """§4.2 for one counted session of N = `replies`, on `units` held units (bound GPUs on a
    GPU profile, one instance on a CPU profile). Held seconds are summed over the units. A None
    says the record cannot give the figure; the matching cause says why."""

    session: Session
    units: int | None
    replies: int
    held: float | None  # #1: from the start of prove to the last reply
    generation: float | None  # #2
    split: str | None  # MARKS or ADAPTER
    cause: str | None  # why `held` or `generation` is None
    check: dict[str, object] | None  # the adapter phases' sum against the prove call
    one_time: float | None  # #7: the session's own part, held seconds
    setup: Setup | None
    one_time_cause: str | None

    @property
    def per_reply(self) -> float | None:
        return None if self.held is None else self.held / self.replies

    @property
    def one_time_seconds(self) -> float | None:
        if self.one_time is None:
            return None
        return self.one_time + (self.setup.seconds if self.setup else 0.0)

    def one_time_usd(self, prices: Callable[[str], Price], profile: str) -> float | None:
        rate = prices(profile).rate
        if self.one_time is None or rate is None:
            return None
        if self.setup is None:
            return usd(self.one_time, rate)
        setup_rate = prices(self.setup.profile).rate
        if setup_rate is None:
            return None
        return usd(self.one_time, rate) + usd(self.setup.seconds, setup_rate)


def session_figures(s: Session, n: int, *, units: int | None, phase: str | None,
                    root: Path) -> SessionFigures:  # fmt: skip
    """§4.2 #1, #2 and #7 for one session of the rung's N = `n` replies; `phase` is the prove
    phase `system.yaml` names as the generation (§4.3), None where the adapter marks it."""
    times = reply_times(s.run)
    prove, commit = _event(s.run, "prove.start"), _event(s.run, "commit.start")
    held: float | None = None
    generation: float | None = None
    split = cause = None
    check: dict[str, object] | None = None
    marks, missing = generation_seconds(s.run.run.get("marks"))
    if units is None:
        cause = "no bound GPU recorded"
    elif prove is None or not times or max(times) < prove:
        cause = "no prove start or no reply released after it"
    else:
        held = held_seconds(prove, times, units)
        if missing is not None:
            cause = missing
        elif marks is not None:
            generation, split = marks * units, MARKS
        elif phase is not None:
            seconds, cause, check = _adapter_split(s.run, phase)
            if seconds is not None:
                generation, split = seconds * units, ADAPTER
        else:
            cause = "no generation marks and no generation_phase in system.yaml"
    setup = _setup_of(s.run, root)
    own: float | None = None
    one_cause: str | None = None
    if isinstance(setup, str):
        one_cause, setup = setup, None
    if units is None or prove is None or commit is None:
        one_cause = one_cause or "no commit or prove start recorded"
    elif one_cause is None:
        own = one_time_seconds(commit, prove, units, setup.restore_seconds if setup else 0.0)
    return SessionFigures(s, units, n, held, generation, split, cause, check, own, setup,
                          one_cause)  # fmt: skip


# ---------------------------------------------------------------- level inputs


def _load_level(root: Path, level: object) -> object:
    if not isinstance(level, str):
        return level
    from iproofs.level import load_level  # noqa: PLC0415

    return load_level(root, level)


# ---------------------------------------------------------------- baseline (§4.5)


def _baseline_ok(root: Path, run: RunView, serving: str) -> bool:
    """A serving run fit to be a rung's baseline (§4.5): not a control, and the serving weights
    pinned by `workloads/serving/<serving>.yaml`, by digest."""
    path = root / "workloads" / "serving" / f"{serving}.yaml"
    model = load_yaml(path).get("model") if path.is_file() else None
    want = model.get("digest") if isinstance(model, dict) else None
    return (
        run.run.get("control") is False
        and isinstance(want, str)
        and run.get("manifest", "serving_model", "digest") == want
    )


@dataclass(frozen=True, slots=True)
class Baseline:
    """§4.5 as the rows read it: `seconds` and `usd` per reply, each None with `cause`."""

    seconds: float | None
    usd: float | None
    cause: str | None


def _baseline(
    root: Path, runs: Sequence[RunView], level: object, rung: object, index: str,
    prices: Callable[[str], Price], tokens: int,
) -> tuple[dict[str, object], Baseline, list[RunView]]:  # fmt: skip
    """The rung's baseline block (§4.2 #9, #11), what the rows read of it, and the runs read.
    The first run by start time of the rung's serving record under the level's constants that
    has a full load is used."""
    from iproofs.baseline import full_load  # noqa: PLC0415

    serving = str(field_of(rung, "serving"))
    mine = [r for r in runs
            if r.get("manifest", "serving_model", "id") == serving
            and not constants_match(root, level, str(field_of(rung, "id")),
                                    r.get("manifest", "level"), BASELINE_CONSTANTS)
            and _baseline_ok(root, r, serving)]  # fmt: skip
    mine.sort(key=lambda r: (started_at(r), r.run_id))
    ref = f"{index}/baseline/seconds_per_reply"
    tokens_ref = f"levels/{level_id(level)}.yaml#/request/output_tokens"
    cause = "no baseline run stored"
    found = None
    for r in mine:
        result = full_load(r.path, level)  # type: ignore[arg-type]
        if isinstance(result, str):
            cause = result
            continue
        found = (r, result)
        break
    if found is None:
        null = _quantity(None, Unit.GPU_S_PER_REQUEST, Scope.SERVE_FULL_LOAD, "D-L1-BASELINE",
                         [f"levels/{level_id(level)}.yaml#/rungs"], cause)  # fmt: skip
        block: dict[str, object] = {
            "serving": serving, "run_id": None, "profile": None, "gpus": None,
            "concurrency": None, "gpu_model": None, "ladder": [], "cause": cause,
            "price": None, "seconds_per_reply": null,
            "usd_per_reply": _map(null, float, Unit.USD_PER_REQUEST, "D-L1-USD", [ref], cause),
            "served_tokens_per_second": _map(null, float, Unit.TOKEN_PER_GPU_S,
                                             "D-L1-SERVED-RATE", [ref, tokens_ref], cause),
        }  # fmt: skip
        return block, Baseline(None, None, cause), mine
    run, load = found
    q = dict(load.gpu_seconds_per_reply)
    price = prices(load.profile)
    b = q.get("value")
    model = run.get("manifest", "machine", "gpu", "model")
    timed = int_of(field_of(level, "baseline"), "timed_batches", 0)
    note = (f"one serving run at full load: {timed:,} timed batches of {load.concurrency:,} "
            f"replies on {load.gpus:,} GPU(s); one rate over the batches' span, "
            "no range")  # fmt: skip
    rate = price.rate
    cost = _map(q, lambda v: usd(v, rate) if rate else 0.0, Unit.USD_PER_REQUEST, "D-L1-USD",
                [ref, price.ref], price.cause)  # fmt: skip
    served = _map(q, lambda v: served_rate(tokens, v), Unit.TOKEN_PER_GPU_S,
                  "D-L1-SERVED-RATE", [ref, tokens_ref],
                  None if tokens else "no request tokens")  # fmt: skip
    if served.get("value") is not None:
        served["note"] = note
    block = {
        "serving": serving, "run_id": run.run_id, "profile": load.profile, "gpus": load.gpus,
        "concurrency": load.concurrency,
        "gpu_model": str(model) if isinstance(model, str) and model else None,
        "ladder": [{"concurrency": c, "replies_per_gpu_second": dict(r)} for c, r in load.ladder],
        "cause": None, "price": price.block(), "seconds_per_reply": q,
        "usd_per_reply": cost, "served_tokens_per_second": served,
    }  # fmt: skip
    value = cost.get("value")
    return (
        block,
        Baseline(
            float(b) if isinstance(b, int | float) else None,
            float(value) if isinstance(value, int | float) else None,
            None if isinstance(value, int | float) else str(cost.get("note")),
        ),
        mine,
    )


# ---------------------------------------------------------------- fidelity


def _fidelity(
    root: Path, release: str, rung: str
) -> tuple[dict[str, object], dict[str, object] | None]:
    """The rung's fidelity block and its `fidelity.json`, None when not stored."""
    path = fidelity_path(root, release, rung)
    if not path.is_file():
        none: dict[str, object] = {"path": None, "bar": None, "controls": [],
                                    "cause": "no fidelity.json stored"}  # fmt: skip
        return none, None
    doc = json.loads(path.read_text())
    controls = [{"id": str(c.get("id")), "kind": str(c.get("kind")),
                 "status": "ok" if c.get("status") == "ok" else "failed",
                 "mean_prefix": c.get("mean_prefix"), "kl": c.get("kl")}
                for c in doc.get("controls") or [] if isinstance(c, dict)]  # fmt: skip
    bar = doc.get("bar")
    records = _run_records(path.parent)
    slots, slots_cause = fidelity_run_slots(records)
    block: dict[str, object] = {
        "path": rel(root, path),
        "bar": {"control": str(bar["control"]), "mean_prefix": bar["mean_prefix"]}
        if isinstance(bar, dict) else None,
        "controls": controls,
        "cause": None if isinstance(bar, dict) else "no damaged control that every honest "
        "control scores above",
        # each part of the fidelity run, its engine and the slot count it stores
        "runs": [{"part": r.get("part"), "engine": (r.get("engine") or {}).get("tool"),
                  "slots": r.get("slots")} for r in records],
        "slots": slots,
        "slots_cause": slots_cause,
    }  # fmt: skip
    return block, doc if isinstance(doc, dict) else None


def _run_records(folder: Path) -> list[dict[str, Any]]:
    """The rung's fidelity run records: `fidelity-run.json`, then each part's."""
    paths = [folder / "fidelity-run.json", *sorted(folder.glob("fidelity-run-*.json"))]
    return [json.loads(p.read_text()) for p in paths if p.is_file()]


def _proved_replies(sessions: RowSessions, level: object, n: int) -> list[list[int]] | None:
    """A row's proved replies in prompt order, from its counted sessions; None unless each of
    the level's slots has a session of n accepted replies."""
    from iproofs.fidelity import row_replies, session_replies  # noqa: PLC0415

    by_slot = {}
    for slot, session in sessions.counted.items():
        found = session_replies(session.run.run)
        if found is not None:
            by_slot[slot] = found
    return row_replies(by_slot, int_of(field_of(level, "sessions"), "slots", 0), n)


def _teacher_forced(
    root: Path, release: str, rung: str, proved: Mapping[str, list[list[int]] | None]
) -> dict[str, object] | None:
    """The rung's top-token block from `teacher-forced.json` (§7.4), its scores recomputed from
    the stored top tokens, and each row's count of proved tokens from `proved`, its proved
    replies; None when not stored. No check or position reads it."""
    from iproofs.teacher_forced import board_block, scoring_file  # noqa: PLC0415

    base = fidelity_path(root, release, rung).parent
    folder = root / "results" / release / "teacher-forced" / rung
    path = scoring_file(folder, "teacher-forced")  # the scoring in force
    if not path.is_file():
        return None
    doc = json.loads(path.read_text())
    reference = [json.loads(x) for x in (base / "reference.jsonl").read_text().splitlines() if x]
    tops = {p.stem: p for p in (folder / "top").glob("*.jsonl")}
    named = (doc.get("kl") or {}).get("values")  # the values this scoring was computed from
    values = root / str(named) if named else folder / "kl.json"
    kl = json.loads(values.read_text()) if values.is_file() else None
    try:
        return board_block(doc, rel(root, path), tops, reference, kl, proved)
    except (ValueError, KeyError) as e:
        raise IProofsError(ErrorKind.INTEGRITY, str(e)) from e


def _row_fidelity(row: object) -> dict[str, object] | None:
    if not isinstance(row, dict):
        return None
    scores = row.get("scores")
    return {
        "n": len(scores) if isinstance(scores, list) else 0,
        "mean_prefix": row.get("mean_prefix"),
        "p_above_bar": row.get("p_above_bar"),
        "p_below_bar": row.get("p_below_bar"),
        "kl": row.get("kl"),
        "kl_note": row.get("kl_note"),
    }


def _top_token(block: Mapping[str, object] | None, system: str) -> dict[str, object] | None:
    """§4.2 #16 from the rung's top-token block: the share of positions where the system's top
    token is the reference reply's, its interval and n; None when the row is not scored."""
    rows = block.get("rows") if block else None
    found = rows.get(system) if isinstance(rows, Mapping) else None
    if not isinstance(found, Mapping) or found.get("percent") is None:
        return None
    return {"percent": found["percent"], "percent_interval": found.get("percent_interval"),
            "n": found.get("n"), "definition": "reference-reply"}  # fmt: skip


# ---------------------------------------------------------------- statements (§4.4)


def _card(root: Path, system: str, configuration: object) -> Mapping[str, Any] | None:
    if not isinstance(configuration, str):
        return None
    path = card_path(root, system, configuration)
    found = load_yaml(path) if path is not None else None
    return found if isinstance(found, Mapping) else None


def _at_pin(card: Mapping[str, Any] | None, commit: object) -> Mapping[str, Any] | None:
    """The claim card when it was read at the row's upstream commit (§4.4)."""
    upstream = card.get("upstream") if card else None
    return card if isinstance(upstream, Mapping) and upstream.get("commit") == commit else None


def _security(card: Mapping[str, Any] | None) -> dict[str, object] | None:
    """§4.2 #19: the publisher's words on soundness at the pin, the claim card's
    `security.level` ("not stated" where the publisher is silent) and its source; None without
    a card read at the pin."""
    if card is None:
        return None
    source = (card.get("sources") or {}).get("security.level")
    return {
        "words": str(card["security"]["level"]),
        "source": source if isinstance(source, str) else None,
    }


def _precision(card: Mapping[str, Any] | None, root: Path,
               workload: str) -> dict[str, object] | str | None:  # fmt: skip
    """§4.2 #20: the proved precision the claim card states at the pin ("not stated" where the
    card records the publisher's silence), else the bits computed where the workload's format
    fixes them, else None (not read at the pin)."""
    stated = card.get("precision") if card else None
    if stated == NOT_STATED:
        return NOT_STATED
    if isinstance(stated, Mapping):
        return {"scope": stated["scope"], "bits": stated["bits"], "source": stated["source"]}
    bits = _key(root / "workloads" / f"{workload}.yaml", "precision", "weight_bits")
    if isinstance(bits, Mapping) and bits.get("basis") == "computed":
        return {"scope": bits.get("covers"), "bits": bits.get("bits"),
                "source": f"workloads/{workload}.yaml#/precision/weight_bits"}  # fmt: skip
    return None


# ---------------------------------------------------------------- the required figures (§4.1)

# §4.2 by number: the row's keys that hold the figure ("baseline." keys are the rung's)
REQUIRED: tuple[tuple[int, str, tuple[str, ...]], ...] = (
    (1, "cost of a further reply", ("held_seconds_per_reply", "usd_per_reply")),
    (2, "generation part", ("generation_seconds_per_reply", "generation_usd_per_reply")),
    (3, "proving part", ("proving_seconds_per_reply", "proving_usd_per_reply")),
    (4, "total multiple", ("total_multiple",)),
    (5, "proving multiple", ("proving_multiple",)),
    (6, "proving batch", ("proving_batch",)),
    (7, "one-time work", ("one_time_usd", "one_time_seconds")),
    (8, "one-time mark", ("one_time_mark_replies",)),
    (9, "baseline", ("baseline.seconds_per_reply", "baseline.usd_per_reply")),
    (10, "proved rate", ("proved_tokens_per_second",)),
    (11, "served rate", ("baseline.served_tokens_per_second",)),
    (12, "device use", ("device.gpu_util_mean", "device.gpu_memory_peak",
                        "device.cpu_seconds_per_reply", "device.cpus_busy_mean",
                        "device.host_memory_peak", "device.cpu_model")),
    (13, "verify time per reply", ("verify_seconds_per_reply",)),
    (14, "proof size per reply", ("proof_bytes_per_reply",)),
    (15, "matched leading tokens", ("fidelity",)),
    (16, "top-token agreement", ("top_token",)),
    (17, "the six checks", ("checks",)),
    (18, "the five criteria", ("glyph",)),
    (19, "stated security level", ("security",)),
    (20, "proved precision", ("proved_precision",)),
)  # fmt: skip
# why a figure that is not a quantity is missing
_MISSING = {
    "proving_batch": "the workload states no shape.batch_size",
    "device.cpu_model": "the manifest records no CPU model",
    "fidelity": "no matched leading tokens scored for this row",
    "top_token": "no top-token agreement scored for this row",
    "checks": "no check state",
    "security": "no claim card read at the pin",
    "proved_precision": NOT_READ_AT_PIN,
}


def _missing(key: str, value: object) -> str | None:  # noqa: PLR0911 (one return per kind)
    """Why the figure at `key` is missing, None when it is present (§4.1)."""
    if key == "glyph":
        hollow = [p["id"] for p in value or () if isinstance(p, Mapping)  # type: ignore[attr-defined]
                  and p.get("state") == HOLLOW and p.get("cause") == NOT_READ]  # fmt: skip
        return f"{', '.join(hollow)} not read at the pin" if hollow else None
    if key == "proving_batch":
        return None if isinstance(value, Mapping) and value.get("replies") else _MISSING[key]
    if key == "fidelity":
        return None if isinstance(value, Mapping) and value.get("mean_prefix") is not None \
            else _MISSING[key]  # fmt: skip
    if key in _MISSING:
        return None if value else _MISSING[key]
    if not isinstance(value, Mapping):
        return "not computed"
    if value.get("value") is not None or value.get("null_reason") == NullReason.NOT_APPLICABLE:
        return None
    return str(value.get("note") or value.get("null_reason"))


def incomplete(
    row: Mapping[str, object], baseline: Mapping[str, object]
) -> list[dict[str, object]]:
    """§4.1: each figure of §4.2 the row lacks, with the reason of its first missing part."""
    out: list[dict[str, object]] = []
    for figure, name, keys in REQUIRED:
        for key in keys:
            head, _, tail = key.partition(".")
            node: object = baseline if head == "baseline" else row.get(head)
            value = node.get(tail) if tail and isinstance(node, Mapping) else node
            why = _missing(key, value)
            if why is not None:
                out.append({"figure": figure, "name": name, "reason": why})
                break
    return out


# ---------------------------------------------------------------- one row


@dataclass
class _Row:
    system: str
    workload: str
    configuration: str | None
    commit: str | None
    sessions: RowSessions
    profile: str | None
    phase: str | None  # system.yaml `generation_phase` (§4.3)
    figures: list[SessionFigures]
    checks: dict[str, dict[str, object]]
    passed: bool
    petals: list[dict[str, object]]
    card: Mapping[str, Any] | None


def _metric(f: SessionFigures, name: str) -> float | None:
    q = f.session.run.get("run", "metrics", name, "value")
    return float(q) if isinstance(q, int | float) and not isinstance(q, bool) else None


class _RowTree:
    """The row's §4.2 figures as `board/2` holds them, each null with its cause where the
    records cannot give it."""

    def __init__(self, row: _Row, index: str, baseline: Baseline, prices: Callable[[str], Price],
                 *, tokens: int, tokens_ref: str, share: float, standard: str) -> None:  # fmt: skip
        self.row, self.index, self.baseline, self.prices = row, index, baseline, prices
        self.tokens, self.tokens_ref, self.share = tokens, tokens_ref, share
        self.not_recorded = f"{NOT_RECORDED} {standard}"
        self.price = prices(row.profile) if row.profile else None
        gpu = self.price is None or self.price.gpu
        self.per_reply = Unit.GPU_S_PER_REQUEST if gpu else Unit.INSTANCE_S_PER_REQUEST
        self.once = Unit.GPU_S if gpu else Unit.INSTANCE_S
        self.rate_unit = Unit.TOKEN_PER_GPU_S if gpu else Unit.TOKEN_PER_INSTANCE_S
        self.gpu = gpu

    def _at(self, name: str) -> str:
        return f"{self.index}/{name}"

    def _runs(self, pointer: str) -> list[str]:
        return [f"{f.session.path}/{pointer}" for f in self.row.figures]

    def _price_cause(self) -> str | None:
        if self.price is None:
            return "no profile recorded"
        return self.price.cause

    def _usd(self, q: QuantityTree, name: str) -> QuantityTree:
        rate = self.price.rate if self.price else None
        return _map(q, lambda v: usd(v, rate or 0.0), Unit.USD_PER_REQUEST, "D-L1-USD",
                    [self._at(name), self.price.ref if self.price else "(no profile)"],
                    self._price_cause())  # fmt: skip

    def _over_baseline(self, q: QuantityTree, name: str, formula: str) -> QuantityTree:
        b = self.baseline.usd
        cause = None if b else (self.baseline.cause or "no baseline")
        return _map(q, lambda v: v / (b or 1.0), Unit.RATIO, formula,
                    [self._at(name), f"{self.index.rsplit('/rows/', 1)[0]}/baseline/usd_per_reply"],
                    cause)  # fmt: skip

    def costs(self) -> dict[str, object]:
        """§4.2 #1 to #5, #10."""
        figs = self.row.figures
        causes = sorted({f"slot {f.session.slot}: {f.cause}" for f in figs if f.cause})
        why = "; ".join(causes) or "no counted session"
        times = [*self._runs("run.json#/events"), *self._runs("run.json#/proofs")]
        held = _pooled([(f.held, f.replies) for f in figs], self.per_reply, "D-L1-FURTHER",
                       times, why)  # fmt: skip
        splits = {f.split for f in figs}
        source = splits.pop() if len(splits) == 1 and None not in splits else None
        formula = "D-L1-FURTHER-GENERATION-ADAPTER" if source == ADAPTER \
            else "D-L1-FURTHER-GENERATION"  # fmt: skip
        parts = self._runs("run.json#/marks" if source == MARKS else "run.json#/adapter_phases")
        mixed = None if source or not figs or causes else "sessions split their generation apart"
        generation = _pooled([(f.generation if source else None, f.replies) for f in figs],
                             self.per_reply, formula, [*times, *parts], mixed or why)  # fmt: skip
        proving = _pooled([(None if f.held is None or f.generation is None or not source
                            else f.held - f.generation, f.replies) for f in figs],
                          self.per_reply, formula.replace("GENERATION", "PROVING"),
                          [*times, *parts], mixed or why)  # fmt: skip
        cost = self._usd(held, "held_seconds_per_reply")
        proving_usd = self._usd(proving, "proving_seconds_per_reply")
        out: dict[str, object] = {
            "held_seconds_per_reply": held,
            "usd_per_reply": cost,
            "generation_seconds_per_reply": generation,
            "generation_usd_per_reply": self._usd(generation, "generation_seconds_per_reply"),
            "split": {"source": source,
                      "phase": self.row.phase if source == ADAPTER else None,
                      "sessions": [f.check for f in figs if f.check is not None],
                      "cause": None if source else mixed or why},
            "proving_seconds_per_reply": proving,
            "proving_usd_per_reply": proving_usd,
            "total_multiple": self._over_baseline(cost, "usd_per_reply", "D-L1-MULTIPLE"),
            "proving_multiple": self._over_baseline(proving_usd, "proving_usd_per_reply",
                                                    "D-L1-PROVING-MULTIPLE"),
            "proved_tokens_per_second": _map(
                held, lambda v: served_rate(self.tokens, v), self.rate_unit,
                "D-L1-FURTHER-TOKENS", [self._at("held_seconds_per_reply"), self.tokens_ref],
                None if self.tokens else "no request tokens", decreasing=True),
        }  # fmt: skip
        return out

    def one_time(self, cost: QuantityTree) -> dict[str, object]:
        """§4.2 #7, #8."""
        figs, profile = self.row.figures, self.row.profile
        causes = sorted({f"slot {f.session.slot}: {f.one_time_cause}" for f in figs
                         if f.one_time_cause})  # fmt: skip
        why = "; ".join(causes) or "no counted session"
        events = self._runs("run.json#/events")
        setups = {f.setup.id: f.setup for f in figs if f.setup is not None}
        refs = [*events, *(s.record for s in setups.values())]
        seconds = _mean([f.one_time_seconds for f in figs], self.once, Scope.COMMIT,
                        "D-L1-ONE-TIME-SECONDS", refs, why)  # fmt: skip
        priced = [f.one_time_usd(self.prices, profile) if profile else None for f in figs]
        unpriced = self._price_cause() or next(
            (c for s in setups.values() if (c := self.prices(s.profile).cause)), None
        )
        money = _mean(priced, Unit.USD, Scope.COMMIT, "D-L1-ONE-TIME",
                      [*refs, self.price.ref if self.price else "(no profile)"],
                      why if causes else unpriced or why)  # fmt: skip
        f_usd, c_usd = money.get("value"), cost.get("value")
        mark_cause = None if isinstance(f_usd, int | float) and isinstance(c_usd, int | float) \
            and c_usd > 0 else "no one-time work or no cost per reply in USD"  # fmt: skip
        mark = _quantity(
            None if mark_cause else one_time_mark(float(f_usd), float(c_usd), self.share),  # type: ignore[arg-type]
            Unit.COUNT, None, "D-L1-ONE-TIME-MARK",
            [self._at("one_time_usd"), self._at("usd_per_reply")], mark_cause)  # fmt: skip
        return {
            "one_time_usd": money,
            "one_time_seconds": seconds,
            "one_time_setups": [
                {"id": s.id, "record": s.record, "profile": s.profile, "seconds": s.seconds,
                 "usd": None if (r := self.prices(s.profile).rate) is None
                 else usd(s.seconds, r)}
                for s in sorted(setups.values(), key=lambda s: s.id)],
            "one_time_mark_replies": mark,
        }  # fmt: skip

    def _metric_mean(self, values: Sequence[float | None], unit: Unit, formula: str,
                     pointer: str) -> QuantityTree:  # fmt: skip
        figs = self.row.figures
        legacy = [
            f for f, v in zip(figs, values, strict=True) if v is None and _legacy(f.session.run)
        ]
        why = self.not_recorded if legacy else "not recorded"
        # a time unit carries its scope (the prove call); the others are samples over it
        scope = Scope.PROVE_SESSION if unit in TIME_UNITS else None
        return _mean(values, unit, scope, formula, self._runs(pointer), why)

    def device(self) -> dict[str, object]:
        """§4.2 #12, during `prove`."""
        figs = self.row.figures
        call = [_metric(f, "prove_call_seconds") for f in figs]
        cpu = [_metric(f, "prove_cpu_seconds") for f in figs]
        host = [_metric(f, "prove_host_memory_peak_anon") for f in figs]
        models = {str(m) for f in figs
                  if isinstance(m := f.session.run.get("manifest", "machine", "cpu", "model"),
                                str)}  # fmt: skip
        out: dict[str, object] = {}
        for key, metric, unit in (
            ("gpu_util_mean", "prove_gpu_util_mean", Unit.PERCENT),
            ("gpu_memory_peak", "prove_gpu_memory_peak", Unit.MIB),
        ):
            if self.gpu:
                out[key] = self._metric_mean([_metric(f, metric) for f in figs], unit, "D-STAT",
                                             f"run.json#/metrics/{metric}")  # fmt: skip
            else:
                out[key] = _quantity(None, unit, None, "D-STAT", self._runs("manifest.json"),
                                     "a CPU profile holds no GPU",
                                     NullReason.NOT_APPLICABLE)  # fmt: skip
        out["cpu_seconds_per_reply"] = self._metric_mean(
            [None if c is None else c / f.replies for c, f in zip(cpu, figs, strict=True)],
            Unit.CPU_S_PER_REQUEST,
            "D-L1-CPU-PER-REPLY",
            "run.json#/metrics/prove_cpu_seconds",
        )
        out["cpus_busy_mean"] = self._metric_mean(
            [None if c is None or not t else c / t for c, t in zip(cpu, call, strict=True)],
            Unit.COUNT,
            "D-L1-CPUS-BUSY",
            "run.json#/metrics/prove_cpu_seconds",
        )
        out["host_memory_peak"] = self._metric_mean(
            [None if h is None else h / 2**30 for h in host],
            Unit.GIB,
            "D-L1-HOST-MEMORY",
            "run.json#/metrics/prove_host_memory_peak_anon",
        )
        out["cpu_model"] = ", ".join(sorted(models)) if figs and models else None
        return out  # fmt: skip

    def verify(self) -> QuantityTree:
        """§4.2 #13: verify seconds per reply from each session's re-verify, when it ran hosted,
        with no GPU, on a host apart from the prover's (verifier-cpu-hosted, §4.6, §6.4)."""
        values: list[float | None] = []
        causes: list[str] = []
        for f in self.row.figures:
            value, cause = _reverify_seconds(f.session)
            values.append(value)
            if cause:
                causes.append(f"slot {f.session.slot}: {cause}")
        return _mean(values, Unit.S_PER_REQUEST, Scope.VERIFY, "D-L1-VERIFY-PER-REPLY",
                     self._runs(REVERIFY_RECORD),
                     "; ".join(causes) or "no counted session")  # fmt: skip

    def sessions(self) -> list[dict[str, object]]:
        """Each counted session's own figures, per reply and once."""
        b, rate = self.baseline.usd, self.price.rate if self.price else None
        out: list[dict[str, object]] = []
        for f in self.row.figures:
            spent = None if f.per_reply is None or rate is None else usd(f.per_reply, rate)
            out.append({
                "slot": f.session.slot, "run_id": f.session.run_id, "units": f.units,
                "held_seconds_per_reply": f.per_reply,
                "generation_seconds_per_reply": None if f.generation is None
                else f.generation / f.replies,
                "usd_per_reply": spent,
                "total_multiple": None if spent is None or not b else spent / b,
                "one_time_seconds": f.one_time_seconds,
                "one_time_usd": f.one_time_usd(self.prices, self.row.profile)
                if self.row.profile else None,
                "cause": f.cause,
            })  # fmt: skip
        return out


def _reverify_seconds(s: Session) -> tuple[float | None, str | None]:
    """§4.2 #13 for one session: its re-verify's summed seconds over the requests its proofs
    cover, or why there is none."""
    path = s.run.path / REVERIFY_RECORD
    if not path.is_file():
        return None, NOT_ON_VERIFIER_HOST
    doc = json.loads(path.read_text())
    machine = (doc.get("host") or {}).get("machine") or {}
    if doc.get("run_id") != s.run_id:
        return None, "the re-verify names another run"
    if ((machine.get("container") or {}).get("execution") != "hosted" or machine.get("gpu")
            or machine.get("verifier_host") != "separate"):  # fmt: skip
        return None, NOT_ON_VERIFIER_HOST
    timed = {str(p.get("proof_id")): p.get("seconds") for p in doc.get("proofs") or ()
             if isinstance(p, dict)}  # fmt: skip
    proofs = [p for p in s.run.run.get("proofs") or () if isinstance(p, dict)]  # type: ignore[attr-defined]
    seconds = [timed.get(str(p.get("proof_id"))) for p in proofs]
    if not proofs or any(not isinstance(x, int | float) for x in seconds):
        return None, f"the re-verify times {sum(isinstance(x, int | float) for x in seconds)} " \
            f"of the session's {len(proofs)} proofs"  # fmt: skip
    requests = {p.get("request_index") for p in proofs}
    return sum(float(x) for x in seconds if isinstance(x, int | float)) / len(requests), None


def _row_tree(  # noqa: PLR0913 (the row's context, all keyword-only)
    row: _Row,
    *,
    index: str,
    position: int | None,
    baseline: Baseline,
    baseline_block: Mapping[str, object],
    prices: Callable[[str], Price],
    fidelity_rows: Mapping[str, object],
    top_token: Mapping[str, object] | None,
    tokens: int,
    tokens_ref: str,
    share: float,
    standard: str,
    root: Path,
) -> dict[str, object]:
    t = _RowTree(row, index, baseline, prices, tokens=tokens, tokens_ref=tokens_ref,
                 share=share, standard=standard)  # fmt: skip
    costs = t.costs()
    cost = costs["usd_per_reply"]
    assert isinstance(cost, dict)
    card = _at_pin(row.card, row.commit)
    batch = _batch_size(root, row.workload)
    tree: dict[str, object] = {
        "system": row.system,
        "workload": row.workload,
        "configuration": row.configuration,
        "commit": row.commit,
        "identity": row_identity(root, row.system),
        "profile": row.profile,
        "price": t.price.block() if t.price else None,
        "checks": row.checks,
        "passed": row.passed,
        "position": position,
        "incomplete": [],
        "glyph": row.petals,
        **costs,
        "proving_batch": {"replies": batch,
                          "source": f"workloads/{row.workload}.yaml#/shape/batch_size"},
        **t.one_time(cost),
        "device": t.device(),
        "verify_seconds_per_reply": t.verify(),
        "proof_bytes_per_reply": _mean(
            [_metric(f, "proof_bytes_per_request") for f in row.figures], Unit.B_PER_REQUEST,
            None, "D-BPR", t._runs("run.json#/metrics/proof_bytes_per_request"), "not recorded"),
        "fidelity": _row_fidelity(fidelity_rows.get(row.system)),
        "top_token": _top_token(top_token, row.system),
        "security": _security(card),
        "proved_precision": _precision(card, root, row.workload),
        "sessions": t.sessions(),
        "incomplete_sessions": [
            *(s.incomplete_tree() for s in row.sessions.incomplete),
            *({"run_id": s.run_id, "slot": s.slot, "exit_code": None, "step": None,
               "cause": "kept out of the release: " + ", ".join(reasons), "last_line": None}
              for s, reasons in row.sessions.ineligible)],
        "archived_sessions": [{"run_id": s.run_id, "slot": s.slot}
                              for s in row.sessions.archived],
    }  # fmt: skip
    tree["incomplete"] = incomplete(tree, baseline_block)
    return tree


def _summary(row: _Row, tree: Mapping[str, object]) -> RowSummary:
    total = tree.get("total_multiple")
    value = total.get("value") if isinstance(total, Mapping) else None
    own = [s.get("total_multiple") for s in tree.get("sessions") or ()]  # type: ignore[attr-defined]
    return RowSummary(row.system, row.passed, not tree.get("incomplete"),
                      float(value) if isinstance(value, int | float) else None,
                      tuple(float(v) for v in own if isinstance(v, int | float))
                      if own and all(isinstance(v, int | float) for v in own) else ())  # fmt: skip


# ---------------------------------------------------------------- the board


def _with_steps(
    root: Path, release: str, level: object, rung: object, doc: dict[str, object] | None
) -> dict[str, object] | None:
    """A `fidelity.json` scored before the step tests existed gets them computed from its own
    stored scores (stored records are never written again)."""
    if doc is None or "steps" in doc:
        return doc
    randomness = beacon_randomness(root, level_id(level))
    if randomness is None:
        return doc  # no beacon record: the petal reads "no step tests stored"
    folder = fidelity_path(root, release, str(field_of(rung, "id"))).parent
    slots, slots_cause = fidelity_run_slots(_run_records(folder))
    controls: Sequence[object] = field_of(rung, "controls") or ()  # type: ignore[assignment]
    specs = [{k: field_of(c, k) for k in ("id", "kind", "recipe", "type")} for c in controls]
    return fidelity_with_steps(doc, specs, slots, randomness, slots_cause)


def _system_yaml(root: Path, system: str, *keys: str) -> object:
    return _key(root / "systems" / system / "system.yaml", *keys)


def _rows(root: Path, release: str, level: object, rung: object, n: int,
          fidelity_doc: Mapping[str, object] | None, prices: Prices) -> list[_Row]:  # fmt: skip
    """The rung's rows: each system run on it, its sessions, checks, petals and the figures of
    its counted sessions."""
    rung_id = str(field_of(rung, "id"))
    alpha = field_of(field_of(level, "fidelity"), "alpha")
    rows = []
    for system, workload in sorted(_workloads(rung).items()):
        sessions = row_sessions(root, release, level, rung_id, system)
        kept_out = [s for s, _ in sessions.ineligible]
        if not sessions.all and not sessions.archived and not kept_out:
            continue  # not run: no row
        states = checks_from(root, release, level, rung_id, system, sessions)
        counted = sessions.counted_in_order()
        first = (counted or sessions.all or sessions.archived or kept_out)[0]
        commit = first.run.get("manifest", "system", "upstream", "commit")
        commit = commit if isinstance(commit, str) and len(commit) == 40 else None
        configuration = first.run.get("manifest", "claim", "configuration")
        configuration = None if configuration is None else str(configuration)
        coverage = Coverage(_granularity(root, system), _batch_size(root, workload))
        props = load_properties(root, system)
        build = load_proof_build(root, release, system)
        petals = statement_petals(
            props, {k: v.state for k, v in states.items()}, commit, coverage, build,
            record_path(release, system) if build is not None else None,
        )  # fmt: skip
        fid = states["fidelity"]
        petals["faithful_model"] = faithful_model(
            fid.state, fid.cause, fidelity_doc, system, _policy(root, system, configuration),
            float(alpha) if isinstance(alpha, int | float) else None,
            str(field_of(field_of(rung, "reference"), "dtype")), _weight_bits(root, workload),
        )  # fmt: skip
        profile = _profile(first.run)
        named = _system_yaml(root, system, "generation_phase")
        phase = named if isinstance(named, str) else None
        gpu = profile is None or prices(profile).gpu
        figures = [session_figures(s, n, units=bound_gpus(s.run) if gpu else 1, phase=phase,
                                   root=root) for s in counted]  # fmt: skip
        rows.append(_Row(system, workload, configuration, commit, sessions, profile, phase,
                         figures,
                         {name: states[name].tree() for name in CHECKS},
                         all(states[name].state == HELD for name in CHECKS), glyph(petals),
                         _card(root, system, configuration)))  # fmt: skip
    return rows


def build_board(root: Path, release: str, level: object, *, standard: str) -> dict[str, object]:
    """§4, §9: the `board/2` tree of `release` under `level` (a level model, its tree, or its
    id); `standard` is the commit of STANDARD.md in force."""
    level = _load_level(root, level)
    margin = field_of(field_of(level, "order"), "margin")
    share = field_of(level, "one_time_share")
    if not isinstance(margin, int | float) or not isinstance(share, int | float):
        raise IProofsError(ErrorKind.CONFIG, f"level {level_id(level)} has no order.margin or "
                           "one_time_share")  # fmt: skip
    prices = Prices(root, release)
    runs = [RunView.read(p) for p in release_run_dirs(root, release)]
    tokens = int_of(field_of(level, "request"), "output_tokens", 0)
    tokens_ref = f"levels/{level_id(level)}.yaml#/request/output_tokens"
    dates: set[str] = set()
    rungs_out = []
    rung_list: Sequence[object] = field_of(level, "rungs") or ()  # type: ignore[assignment]
    for ri, rung in enumerate(rung_list):
        rung_id = str(field_of(rung, "id"))
        n = int_of(rung, "requests_per_session", 0)
        base = f"releases/{release}/board.json#/rungs/{ri}"
        baseline_block, baseline, read = _baseline(root, runs, level, rung, base, prices, tokens)
        dates |= {r.run_id[:10] for r in read}
        fidelity_block, fidelity_doc = _fidelity(root, release, rung_id)
        fidelity_doc = _with_steps(root, release, level, rung, fidelity_doc)
        fidelity_rows = fidelity_doc.get("rows") if fidelity_doc else None
        fidelity_rows = fidelity_rows if isinstance(fidelity_rows, dict) else {}
        rows = _rows(root, release, level, rung, n, fidelity_doc, prices)
        for r in rows:
            s = r.sessions
            dates |= {x.run_id[:10] for x in (*s.all, *s.archived, *(x for x, _ in s.ineligible))}
        teacher_forced = _teacher_forced(
            root, release, rung_id, {r.system: _proved_replies(r.sessions, level, n) for r in rows}
        )

        def tree(row: _Row, j: int, position: int | None) -> dict[str, object]:
            return _row_tree(row, index=f"{base}/rows/{j}", position=position,  # noqa: B023
                             baseline=baseline, baseline_block=baseline_block,  # noqa: B023
                             prices=prices, fidelity_rows=fidelity_rows,  # noqa: B023
                             top_token=teacher_forced, tokens=tokens,  # noqa: B023
                             tokens_ref=tokens_ref, share=float(share), standard=standard,
                             root=root)  # fmt: skip

        drafts = {r.system: tree(r, j, None) for j, r in enumerate(rows)}
        ordered = order([_summary(r, drafts[r.system]) for r in rows], float(margin))
        by_system = {r.system: r for r in rows}
        rung_out: dict[str, object] = {
            "id": rung_id,
            "model": str(field_of(rung, "model")),
            "publisher": str(field_of(rung, "publisher")),
            "parameters_total": int_of(rung, "parameters_total", 0),
            "parameters_active": int_of(rung, "parameters_active", 0),
            "requests_per_session": n,
            "constants": constant_digests(root, level, rung_id),
            "systems_run": len(rows),
            "baseline": baseline_block,
            "fidelity": fidelity_block,
            "rows": [tree(by_system[s.system], j, p) for j, (s, p) in enumerate(ordered)],
        }
        if teacher_forced is not None:  # printed figures only; absent while not scored
            rung_out["teacher_forced"] = teacher_forced
        rungs_out.append(rung_out)
    request = field_of(level, "request")
    return {
        "schema": "board/2",
        "release": release,
        "date": max(dates) if dates else None,
        "standard": standard,
        "level": {"id": level_id(level),
                  "digest": level_digest(level_file(root, level_id(level)))},
        "request": {
            "prompt_tokens": int_of(request, "prompt_tokens", 0),
            "output_tokens": int_of(request, "output_tokens", 0),
            "decoding": str(field_of(request, "decoding")),
        },
        "rungs": rungs_out,
    }  # fmt: skip


def _key(path: Path, *keys: str) -> object:
    """`keys` in the YAML file at `path`, None when the file or a key is missing."""
    found: object = load_yaml(path) if path.is_file() else None
    for k in keys:
        found = found.get(k) if isinstance(found, Mapping) else None
    return found


def _granularity(root: Path, system: str) -> str | None:
    """How much one proof covers (`proofs.granularity` of system.yaml), the glyph's Coverage."""
    found = _system_yaml(root, system, "proofs", "granularity")
    return found if isinstance(found, str) else None


def _weight_bits(root: Path, workload: str) -> float | None:
    """The proved copy's weight bits (`precision.weight_bits.bits` of the workload): a printed
    sentence of the Fidelity petal reads it, no step does."""
    found = _key(root / "workloads" / f"{workload}.yaml", "precision", "weight_bits", "bits")
    return float(found) if isinstance(found, int | float) and not isinstance(found, bool) else None


def _batch_size(root: Path, workload: str) -> int | None:
    """The replies of one batch (`shape.batch_size` of the workload): §4.2 #6 and the glyph's
    Coverage."""
    found = _key(root / "workloads" / f"{workload}.yaml", "shape", "batch_size")
    return found if isinstance(found, int) and not isinstance(found, bool) else None


def _policy(root: Path, system: str, configuration: object) -> str | None:
    """The claim card's `coverage.policy.kind` for the row's configuration."""
    if not isinstance(configuration, str):
        return None
    card = card_path(root, system, configuration)
    found = None if card is None else _key(card, "coverage", "policy", "kind")
    return found if isinstance(found, str) else None


def beacon_randomness(root: Path, level: str) -> str | None:
    """The beacon round's randomness that seeds the step tests (`levels/<id>-beacon.json`)."""
    path = root / "levels" / f"{level}-beacon.json"
    if not path.is_file():
        return None
    found = json.loads(path.read_text()).get("randomness")
    return str(found) if isinstance(found, str) else None


def _workloads(rung: object) -> dict[str, str]:
    found = field_of(rung, "workloads")
    return {str(k): str(v) for k, v in found.items()} if isinstance(found, Mapping) else {}


def board_path(root: Path, release: str) -> Path:
    return root / "releases" / release / "board.json"
