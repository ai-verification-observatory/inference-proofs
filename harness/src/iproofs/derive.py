"""Derived metrics and statistics from stored raw quantities (RFC-0004).

INV-ARCH-5: every function here is pure: no clock, no file writes, no network.
"""

import math
import statistics
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path

from iproofs import __version__
from iproofs.errors import ErrorKind, IProofsError
from iproofs.model import Shape
from iproofs.quantity import Grade, NullReason, Scope, SourceKind, Tier, Unit
from iproofs.serialize import load_yaml

QuantityTree = dict[str, object]

# Call steps whose `<step>.start` and `<step>.end` events bound a `<step>_seconds` metric.
CALL_SCOPES = {"info": Scope.SETUP, "setup": Scope.SETUP, "commit": Scope.COMMIT}


def span_seconds(start_ns: int, end_ns: int) -> float:
    """RFC-0011 C-2: seconds between two monotonic events."""
    return (end_ns - start_ns) / 1e9


def measured(
    value: float | None, unit: Unit, scope: Scope | None, ref: str, null_reason: NullReason | None
) -> QuantityTree:
    """A harness-measured quantity as stored in run.json (tier reported, INV-QTY-4)."""
    return {
        "value": value,
        "unit": str(unit),
        "scope": None if scope is None else str(scope),
        "grade": str(Grade.MEASURED),
        "tier": str(Tier.REPORTED),
        "source": {"kind": str(SourceKind.HARNESS), "ref": ref},
        "null_reason": None if null_reason is None else str(null_reason),
    }


# RFC-0004 INV-SCOPE-5: the steady-scope rule of the amendment of 2026-11-09, recorded in every
# manifest (`workload.steady_rule`); a run without it keeps the first-proof boundary (APP-1)
STEADY_RULE = "batch-membership"


def steady_start(
    releases: Sequence[int], batch_size: int, request_indices: Sequence[int | None] | None
) -> int | NullReason:
    """INV-SCOPE-5: where `prove.steady` starts. With batch size b > 1 it is the last release
    among the first batch (requests with `request_index` < b), whatever the release order; for
    b = 1 it is r_1, as before the amendment of 2026-11-09. A NullReason when the scope does not
    exist: fewer than two batches released, b > 1 and a release without `request_index`, or no
    later-batch request released after the start."""
    if batch_size <= 1:
        return min(releases) if len(releases) >= 2 else NullReason.FEWER_THAN_TWO_PROOFS
    indices = list(request_indices or [])
    if len(indices) != len(releases) or any(i is None for i in indices):
        return NullReason.MISSING_INPUT
    first = [t for t, i in zip(releases, indices, strict=True) if i is not None and i < batch_size]
    if not first:
        return NullReason.FEWER_THAN_TWO_PROOFS
    start = max(first)
    later = [t for t, i in zip(releases, indices, strict=True)
             if i is not None and i >= batch_size and t > start]  # fmt: skip
    return start if later else NullReason.FEWER_THAN_TWO_PROOFS


def released_before_start(
    releases: Sequence[int], batch_size: int, request_indices: Sequence[int | None] | None
) -> int:
    """INV-SCOPE-5: later-batch requests (`request_index` >= b) released at or before the steady
    start. Their work lies before the window, so they leave the steady tokens; the runner
    records how many in a warning. 0 for b = 1 or when the start does not exist."""
    start = steady_start(releases, batch_size, request_indices)
    if batch_size <= 1 or isinstance(start, NullReason):
        return 0
    return sum(1 for t, i in zip(releases, request_indices or [], strict=True)
               if i is not None and i >= batch_size and t <= start)  # fmt: skip


def scope_seconds(
    events: Mapping[str, int],
    releases: Sequence[int],
    *,
    observable: bool,
    run_json: str,
    batch_size: int = 1,
    request_indices: Sequence[int | None] | None = None,
) -> dict[str, QuantityTree]:
    """Seconds per timing scope from call events and proof release times (RFC-0004 §Timing scopes).

    `events` maps event names such as `commit.start` to monotonic ns; `releases` holds the
    release times r_1..r_k; `observable` is the release watcher's verdict (INV-SCOPE-3).
    `request_indices` holds each release's `request_index`, in the order of `releases`, and
    `batch_size` the run's batch size: the steady scope starts at the first batch's last
    release (INV-SCOPE-5).
    """
    ref = f"{run_json}#/events"
    out: dict[str, QuantityTree] = {}
    for step, scope in CALL_SCOPES.items():
        if f"{step}.start" in events and f"{step}.end" in events:
            secs = span_seconds(events[f"{step}.start"], events[f"{step}.end"])
            out[f"{step}_seconds"] = measured(secs, Unit.S, scope, ref, None)
    if "prove.start" in events and "prove.end" in events:
        call = span_seconds(events["prove.start"], events["prove.end"])
        out["prove_call_seconds"] = measured(call, Unit.S, Scope.PROVE_SESSION, ref, None)
    if not releases or "prove.start" not in events:
        return out
    r = sorted(releases)
    r_1, r_k = r[0], r[-1]
    order = [events.get("commit.start"), events["prove.start"], r_1, r_k]
    known = [t for t in order if t is not None]
    if known != sorted(known):  # INV-SCOPE-4
        raise IProofsError(
            ErrorKind.INTERNAL,
            f"INV-SCOPE-4 violated: commit start, prove start, r_1, r_k = {order}",
        )
    session = span_seconds(events["prove.start"], r_k)
    out["prove_session_seconds"] = measured(session, Unit.S, Scope.PROVE_SESSION, ref, None)
    if "commit.start" in events:
        whole = span_seconds(events["commit.start"], r_k)
        out["whole_wall_seconds"] = measured(whole, Unit.S, Scope.WHOLE_WALL, ref, None)
    if not observable:  # INV-SCOPE-3
        steady = measured(
            None, Unit.S, Scope.PROVE_STEADY, ref, NullReason.NOT_EXTERNALLY_OBSERVABLE
        )
    elif isinstance(start := steady_start(releases, batch_size, request_indices), NullReason):
        steady = measured(None, Unit.S, Scope.PROVE_STEADY, ref, start)  # INV-SCOPE-2, -5
    else:
        steady = measured(span_seconds(start, r_k), Unit.S, Scope.PROVE_STEADY, ref, None)
    out["prove_steady_seconds"] = steady
    return out


# ---------------------------------------------------------------- repetition-level formulas

RATE_SCOPES = (Scope.PROVE_STEADY, Scope.PROVE_SESSION, Scope.WHOLE_WALL)
_SECONDS = {
    Scope.PROVE_STEADY: "prove_steady_seconds",
    Scope.PROVE_SESSION: "prove_session_seconds",
    Scope.WHOLE_WALL: "whole_wall_seconds",
}
_TIER_ORDER = [str(t) for t in (Tier.REPORTED, Tier.PEER_REVIEWED, Tier.REPRODUCED)]

Input = tuple[str, Mapping[str, object] | None]  # (JSON pointer, quantity or None if absent)


class _Null(Exception):
    """A formula input is null, missing or a zero denominator: the result is null."""

    def __init__(self, reason: NullReason) -> None:
        self.reason = reason


def _value(q: Mapping[str, object] | None) -> float:
    if q is None:
        raise _Null(NullReason.MISSING_INPUT)
    if q["value"] is None:
        raise _Null(NullReason(str(q["null_reason"])))
    v = q["value"]
    assert isinstance(v, int | float)
    return float(v)


def nonzero(x: float) -> float:
    """A zero denominator gives a null result, never NaN or infinity (TC-NULL-DIV)."""
    if x == 0:
        raise _Null(NullReason.NOT_APPLICABLE)
    return x


def derived(
    formula: str,
    version: str,
    unit: Unit,
    scope: Scope | None,
    inputs: Sequence[Input],
    compute: Callable[[list[float]], float],
) -> QuantityTree:
    """Evaluate `compute` on the input values in order; null with a reason when it cannot."""
    present = [q for _, q in inputs if q is not None]
    for q in present:
        source = q["source"]
        assert isinstance(source, Mapping)
        if source["kind"] == SourceKind.ADAPTER:  # INV-GRADE-2
            raise IProofsError(
                ErrorKind.INTERNAL, f"{formula}: adapter-reported input cannot feed a formula"
            )
        if q.get("grade") == Grade.EXTERNAL and formula != "P-CAMPAIGN":  # INV-MAP-1
            raise IProofsError(
                ErrorKind.INTERNAL,
                f"{formula}: an external figure cannot feed a formula over measured inputs",
            )
    try:
        value: float | None = compute([_value(q) for _, q in inputs])
        reason: NullReason | None = None
    except _Null as null:
        value, reason = None, null.reason
    tiers = [str(q["tier"]) for q in present] or [str(Tier.REPORTED)]
    out: QuantityTree = {
        "value": value,
        "unit": str(unit),
        "scope": None if scope is None else str(scope),
        "grade": str(Grade.DERIVED),
        "tier": min(tiers, key=_TIER_ORDER.index),  # INV-DERIVE-4
        "source": {
            "kind": str(SourceKind.DERIVATION),
            "ref": f"derive:{formula}@{version}",
            "inputs": [ref for ref, _ in inputs],
        },
        "null_reason": None if reason is None else str(reason),
    }
    flags: dict[str, bool] = {}
    for q in present:  # INV-QTY-9: quality flags are the OR of the inputs
        quality = q.get("quality")
        if isinstance(quality, Mapping):
            for flag, on in quality.items():
                flags[str(flag)] = flags.get(str(flag), False) or bool(on)
    if flags:
        out["quality"] = flags
    return out


def _ratio(x: list[float], gpus: int) -> float:
    return nonzero(x[0]) / nonzero(x[1])


def _over(x: list[float], gpus: int) -> float:
    return x[0] / nonzero(x[1])


def _amortised(h: int) -> Callable[[list[float], int], float]:
    def f(x: list[float], gpus: int) -> float:
        return x[0] / nonzero(nonzero(x[1]) / nonzero(x[2]) * h)

    return f


def _cost(x: list[float], gpus: int) -> float:
    """D-COST-1K-S: inputs (D-SPT-S, price, gpu_count); a run stored before run.json carried
    `inputs.gpu_count` names two inputs, and its GPU count is the profile's (`gpus`)."""
    return x[0] * 1000 * (x[2] if len(x) > 2 else gpus) * x[1] / 3600


# Formula id -> evaluation over input values in `source.inputs` order (RFC-0004 catalogue).
COMPUTE: dict[str, Callable[[list[float], int], float]] = {
    "D-RATE-S": _ratio,
    "D-SPT-S": _ratio,
    "D-COST-1K-S": _cost,
    "D-GSPT-S": lambda x, gpus: x[0] * nonzero(x[1]),
    "D-APT-S": lambda x, gpus: x[0] * x[1],
    "D-SPAB-S": lambda x, gpus: x[0] / nonzero(x[1] * x[2]),
    "D-BPAB": lambda x, gpus: x[0] / nonzero(x[1] * x[2]),
    "D-VSPAB": lambda x, gpus: x[0] / nonzero(x[1] * x[2]),
    "D-COMMIT-AMORT-H1": _amortised(1),
    "D-COMMIT-AMORT-H1000": _amortised(1000),
    "D-BPT": _over,
    "D-VSPT": _over,
    "D-VSPT-1T": _over,
    "D-TPP": _ratio,
    # RFC-0017 §Per-request figures: a per-token figure times the tokens one request covers
    "D-TPR": _ratio,
    "D-GSPR-S": lambda x, gpus: x[0] * x[1] * x[2] / nonzero(x[3]),
    "D-COST-REQ-S": lambda x, gpus: x[0] / 1000 * x[1] / nonzero(x[2]),
    "D-BPR": _over,
    "D-VSPR": _over,
}


def derive_repetition(  # noqa: PLR0913 (one keyword per formula input outside run.json)
    metrics: Mapping[str, QuantityTree],
    *,
    run_json: str,
    harness_version: str,
    gpus: int,
    price: Input,
    active_parameters: Input,
    weight_bits: Input,
    first_proof_tokens: Input,
    reference: bool = False,
    gpu_count: Input | None = None,
) -> dict[str, QuantityTree]:
    """Every repetition-level formula of RFC-0004 over one repetition's recorded metrics.

    `price`, `active_parameters`, `weight_bits` and `first_proof_tokens` are (pointer,
    quantity) pairs from the reference file, run.json `inputs` (the workload record's
    `model.parameters` and `precision.weight_bits` as copied at run time, RFC-0003 WB-4) and
    run.json `proofs[0]`; a quantity of None is a missing input. `gpu_count` is run.json
    `inputs.gpu_count`, the profile's GPU count (INV-DERIVE-8), input of D-GSPT-S and
    D-COST-1K-S; without it (a CPU-only test profile) D-COST-1K-S takes `gpus` and there is no
    D-GSPT-S. Each formula is evaluated
    left to right as written in the RFC table (INV-DERIVE-5). `reference` is true for a
    `kind: reference` system (RFC-0015), whose D-TPP and D-SPAB-S are null (INV-DERIVE-6,
    INV-DERIVE-7).
    """
    out: dict[str, QuantityTree] = {}

    def metric(name: str) -> Input:
        return (f"{run_json}#/metrics/{name}", metrics.get(name) or out.get(name))

    def put(name: str, formula: str, unit: Unit, scope: Scope | None, inputs: list[Input]) -> None:
        compute = COMPUTE[formula]
        out[name] = derived(
            formula, harness_version, unit, scope, inputs, lambda x: compute(x, gpus)
        )

    # RFC-0017 INV-REQ-1: every request of a workload covers the same number of tokens, so a
    # per-request figure is the per-token one times tokens covered over requests
    covered, requests = metric("tokens_covered_total"), metric("requests_count")
    for scope in RATE_SCOPES:
        sec = metric(_SECONDS[scope])
        tok = metric(
            "tokens_covered_steady" if scope is Scope.PROVE_STEADY else "tokens_covered_total"
        )
        put(f"rate_{scope}", "D-RATE-S", Unit.TOKEN_PER_S, scope, [tok, sec])
        put(f"seconds_per_token_{scope}", "D-SPT-S", Unit.S_PER_TOKEN, scope, [sec, tok])
        put(
            f"cost_per_1k_tokens_{scope}",
            "D-COST-1K-S",
            Unit.USD_PER_1K_TOKEN,
            scope,
            [metric(f"seconds_per_token_{scope}"), price, *([gpu_count] if gpu_count else [])],
        )
        if gpu_count is not None:  # a CPU-only test profile has no GPU count (INV-DERIVE-8)
            put(
                f"gpu_seconds_per_token_{scope}",
                "D-GSPT-S",
                Unit.GPU_S_PER_TOKEN,
                scope,
                [metric(f"seconds_per_token_{scope}"), gpu_count],
            )
        if gpu_count is not None:  # as D-GSPT-S: no GPU count, no GPU-seconds
            put(
                f"gpu_seconds_per_request_{scope}",
                "D-GSPR-S",
                Unit.GPU_S_PER_REQUEST,
                scope,
                [metric(f"seconds_per_token_{scope}"), gpu_count, covered, requests],
            )
        put(
            f"cost_per_request_{scope}",
            "D-COST-REQ-S",
            Unit.USD_PER_REQUEST,
            scope,
            [metric(f"cost_per_1k_tokens_{scope}"), covered, requests],
        )
        put(
            f"active_param_tokens_per_second_{scope}",
            "D-APT-S",
            Unit.PARAM_TOKEN_PER_S,
            scope,
            [metric(f"rate_{scope}"), active_parameters],
        )
        put(
            f"seconds_per_active_weight_bit_token_{scope}",
            "D-SPAB-S",
            Unit.S_PER_BIT_TOKEN,
            scope,
            [metric(f"seconds_per_token_{scope}"), active_parameters, weight_bits],
        )
    commit = [metric("commit_seconds"), metric("tokens_covered_total"), metric("requests_count")]
    for h in (1, 1000):
        put(
            f"commit_seconds_per_token_h{h}",
            f"D-COMMIT-AMORT-H{h}",
            Unit.S_PER_TOKEN,
            Scope.COMMIT,
            commit,
        )
    total = metric("tokens_covered_total")
    put(
        "proof_bytes_per_token",
        "D-BPT",
        Unit.B_PER_TOKEN,
        None,
        [metric("proof_bytes_total"), total],
    )
    put(
        "verify_seconds_per_token",
        "D-VSPT",
        Unit.S_PER_TOKEN,
        Scope.VERIFY,
        [metric("verify_seconds_total"), total],
    )
    put(
        "verify_single_thread_seconds_per_token",
        "D-VSPT-1T",
        Unit.S_PER_TOKEN,
        Scope.VERIFY_SINGLE_THREAD,
        [metric("verify_single_thread_seconds"), first_proof_tokens],
    )
    put("tokens_covered_per_proof", "D-TPP", Unit.TOKEN, None, [total, metric("proofs_count")])
    put("tokens_covered_per_request", "D-TPR", Unit.TOKEN_PER_REQUEST, None, [total, requests])
    put(
        "proof_bytes_per_request",
        "D-BPR",
        Unit.B_PER_REQUEST,
        None,
        [metric("proof_bytes_total"), requests],
    )
    put(
        "verify_seconds_per_request",
        "D-VSPR",
        Unit.S_PER_REQUEST,
        Scope.VERIFY,
        [metric("verify_seconds_total"), requests],
    )
    # proof size and check time on the D-SPAB-S basis: per token covered, per bit of active
    # weights (D-BPT and D-VSPT divide by tokens covered, as D-SPT-S does)
    put(
        "proof_bytes_per_active_weight_bit_token",
        "D-BPAB",
        Unit.B_PER_BIT_TOKEN,
        None,
        [metric("proof_bytes_per_token"), active_parameters, weight_bits],
    )
    put(
        "verify_seconds_per_active_weight_bit_token",
        "D-VSPAB",
        Unit.S_PER_BIT_TOKEN,
        Scope.VERIFY,
        [metric("verify_seconds_per_token"), active_parameters, weight_bits],
    )
    if reference:  # INV-DERIVE-6, INV-DERIVE-7: a reference row proves nothing (REF-2)
        for name, q in out.items():
            if formula_of(q)[0] in PROVER_ONLY:
                out[name] = _nulled(q, NullReason.NOT_APPLICABLE)
    return out


# Formulas that describe proving: null with `not_applicable` on a `kind: reference` row.
PROVER_ONLY = frozenset({"D-TPP", "D-SPAB-S", "D-BPAB", "D-VSPAB"})

# RFC-0004 Q3: formulas a release freeze evaluates for a run stored before they existed.
FREEZE_FORMULAS = frozenset(
    {
        "D-TPP",
        "D-SPAB-S",
        "D-GSPT-S",
        "D-BPAB",
        "D-VSPAB",
        # RFC-0017: every run of v0.1 was stored before the per-request formulas
        "D-TPR",
        "D-GSPR-S",
        "D-COST-REQ-S",
        "D-BPR",
        "D-VSPR",
    }
)


def freeze_values(
    metrics: Mapping[str, QuantityTree],
    *,
    run_json: str,
    harness_version: str,
    active_parameters: Input,
    weight_bits: Input,
    reference: bool,
    gpu_count: Input | None = None,
) -> dict[str, QuantityTree]:
    """RFC-0004 Q3: the FREEZE_FORMULAS values a stored run lacks, from its recorded metrics
    (pointers into its unchanged run.json), the workload record and, for D-GSPT-S, the profile's
    GPU count in the reference file at the release commit (`gpu_count`). A value whose run.json
    input the run does not hold is null with `missing_input`."""
    out = derive_repetition(
        metrics,
        run_json=run_json,
        harness_version=harness_version,
        gpus=0,
        price=("", None),
        active_parameters=active_parameters,
        weight_bits=weight_bits,
        first_proof_tokens=("", None),
        reference=reference,
        gpu_count=gpu_count,
    )
    stored = f"{run_json}#/metrics/"
    late = {}
    for name, q in out.items():
        if name in metrics or formula_of(q)[0] not in FREEZE_FORMULAS:
            continue
        source = q["source"]
        assert isinstance(source, Mapping)
        held = [
            ref.removeprefix(stored) in metrics
            for ref in source["inputs"]
            if ref.startswith(stored)
        ]
        late[name] = q if all(held) else _nulled(q, NullReason.MISSING_INPUT)
    return late


# ---------------------------------------------------------------- configuration statistics

MIN_REPETITIONS = 3

# Formula registry: every id a derived quantity may name in `source.ref` (INV-QTY-6).
FORMULAS = {
    "D-RATE-S": "T(S) / sec(S)",
    "D-SPT-S": "sec(S) / T(S)",
    "D-COST-1K-S": "D-SPT-S * 1000 * gpus * price / 3600 (gpus: inputs.gpu_count)",
    "D-GSPT-S": "D-SPT-S * gpus (gpus: inputs.gpu_count, the profile's gpu.count)",
    "D-COMMIT-AMORT-H1": "commit_seconds / (tokens_covered_total / requests_count * 1)",
    "D-COMMIT-AMORT-H1000": "commit_seconds / (tokens_covered_total / requests_count * 1000)",
    "D-APT-S": "D-RATE-S * active_parameters_per_token",
    "D-SPAB-S": "D-SPT-S / (active_parameters_per_token * weight_bits)",
    "D-BPT": "proof_bytes_total / tokens_covered_total",
    "D-BPAB": "D-BPT / (active_parameters_per_token * weight_bits)",
    "D-VSPAB": "D-VSPT / (active_parameters_per_token * weight_bits)",
    "D-VSPT": "verify_seconds_total / tokens_covered_total",
    "D-VSPT-1T": "first-proof single-thread verify seconds / first-proof tokens",
    "D-TPP": "tokens_covered_total / proofs_count",
    "D-TPR": "tokens_covered_total / requests_count",
    "D-GSPR-S": "D-SPT-S * gpus * tokens_covered_total / requests_count (gpus: inputs.gpu_count)",
    "D-COST-REQ-S": "D-COST-1K-S / 1000 * tokens_covered_total / requests_count",
    "D-BPR": "proof_bytes_total / requests_count",
    "D-VSPR": "verify_seconds_total / requests_count",
    "D-STAT": "over successful repetitions in repetition order: statistics.mean, "
    "statistics.stdev (n - 1, null when n < 2), min, max, statistics.median",
    "D-OVERHEAD-S": "mean(system gpu_seconds_per_token_<S>) / mean(production-serving "
    "gpu_seconds_per_token_<S>, matched load)",
    "D-OVERHEAD-HIGH-S": "mean(system gpu_seconds_per_token_<S>) / mean(production-serving "
    "gpu_seconds_per_token_<S>, high load)",
    "D-OVERHEAD-WARM": "mean(system gpu_seconds_per_token_prove.session) / "
    "mean(production-serving gpu_seconds_per_token_prove.steady, matched load): the prover's "
    "start-up included, serving warm",
    "D-AGREE": "agreement_positions / (agreement_positions + disagreement_positions), "
    "summed over paired ref-recompute runs",
    "D-PROVIDER-SPREAD": "largest provider mean rate_<S> / smallest provider mean rate_<S>",
    # RFC-0018 §Cost (Level 1 boards)
    "D-L1-SESSION": "CO-1: mean over counted sessions of (r_N - commit.start) * gpus / N",
    "D-L1-STEADY": "CO-3: mean over counted sessions of m = (t_G - t_1) * gpus / (n_2 + ... "
    "+ n_G) + (generation.end - generation.start) * gpus / N when both marks exist",
    "D-L1-BASELINE-RATE": "CO-4: r_c = timed replies / (timed span * gpus) at concurrency c",
    "D-L1-BASELINE": "CO-4: 1 / r_c at full load, the lowest c with r_c >= (1 - plateau) * max r",
    "D-L1-GENERATION": "CO-7: mean over counted sessions of the generation phase's GPU-seconds "
    "(between the AD-4 marks) / N",
    "D-L1-PROVING": "CO-7: mean over counted sessions of m - the generation phase's "
    "GPU-seconds / N",
    "D-L1-COMMIT-PROVING": "CO-7: mean over counted sessions of the session cost per reply "
    "(CO-1) - the generation phase's GPU-seconds / N",
    "D-L1-COMMIT": "CO-7 (amended 2026-11-15): mean over counted sessions of (commit.end - "
    "commit.start) * gpus / N",
    "D-L1-SESSION-PROVING": "CO-7 (amended 2026-11-15): mean over counted sessions of the session "
    "cost per reply (CO-1) - the commit part - the generation phase's GPU-seconds / N (0 with "
    "no phase of its own)",
    "D-L1-GENERATION-TOKEN": "CO-7 (amended 2026-11-15): mean over counted sessions of the "
    "generation phase's GPU-seconds / N / the request's reply tokens",
    "D-L1-REPLY-TOKENS": "CO-8: the request's output_tokens / the mean over counted sessions of "
    "the session cost per reply (CO-1); range output_tokens / max and / min",
    "D-L1-SERVED-TOKENS": "CO-8 (amended 2026-11-16): the request's output_tokens / the serving "
    "baseline's GPU-seconds per reply at full load (CO-4)",
    "D-L1-MULTIPLE": "CO-5: row GPU-seconds per reply / baseline GPU-seconds per reply",
    "D-L1-USD": "GPU-seconds per reply * price per GPU-hour / 3600",
    # RFC-0018 CO-9 (adopted 2026-11-26, Q55): the cost of a further reply and the one-time work
    "D-L1-FURTHER": "CO-9: sum over counted sessions of (r_N - prove.start) * gpus / sum of "
    "their N (pooled); range over each session's own value",
    "D-L1-FURTHER-GENERATION": "CO-9: sum over counted sessions of the generation phase's "
    "GPU-seconds (between the AD-4 marks) / sum of their N",
    "D-L1-FURTHER-GENERATION-ADAPTER": "CO-9: sum over counted sessions of the adapter-reported "
    "generation phase (adapter_phases.prove.<phase>, source adapter) * gpus / sum of their N; "
    "only when each session's reported prove phases sum to its harness-timed prove call within "
    "the tolerance",
    "D-L1-FURTHER-PROVING": "CO-9: D-L1-FURTHER - D-L1-FURTHER-GENERATION, pooled the same way",
    "D-L1-FURTHER-PROVING-ADAPTER": "CO-9: D-L1-FURTHER - D-L1-FURTHER-GENERATION-ADAPTER, "
    "pooled the same way",
    "D-L1-FURTHER-TOKENS": "CO-8 (amended 2026-11-26, Q55): the request's output_tokens / "
    "D-L1-FURTHER; range output_tokens / the largest and / the smallest session value",
    "D-L1-ONE-TIME": "CO-9: mean over counted sessions of (prove.start - commit.start) * gpus, "
    "plus, for a session that reused a setup, the setup record's gpu_seconds and the restore's "
    "seconds * gpus",
    "D-L1-ONE-TIME-MARK": "CO-9: ceil(19 * D-L1-ONE-TIME / D-L1-FURTHER), the fewest replies "
    "at which the one-time work is at most 5 % of the total",
    # RFC-0018 CO-10 (proposed 2026-11-27, Q56): the prompt side and the reply side, diagnostics
    "D-L1-BASELINE-REPLY": "CO-10: D-L1-BASELINE of the rung's request - D-L1-BASELINE of its "
    "request A (512 + 1), each at its own full load; null when the first is not the larger",
    "D-L1-PROMPT-SHARE": "CO-10: D-L1-BASELINE of request A / D-L1-BASELINE of the rung's "
    "request, the weight w of the prompt side in the total multiple",
    "D-L1-PROMPT-GENERATION": "CO-10: sum over counted sessions of (the generation's reported "
    "prompt part * gpus + (D-L1-FURTHER-GENERATION's GPU-seconds - both reported parts * gpus) "
    "* P / (P + R)) / sum of their N",
    "D-L1-REPLY-GENERATION": "CO-10: as D-L1-PROMPT-GENERATION with the reply part and R / (P + R)",
    "D-L1-PROMPT-PROVING": "CO-10: sum over counted sessions of (the reported prompt parts of the "
    "other prove phases * gpus + (D-L1-FURTHER-PROVING's GPU-seconds - every reported part * "
    "gpus) * P / (P + R)) / sum of their N",
    "D-L1-REPLY-PROVING": "CO-10: as D-L1-PROMPT-PROVING with the reply parts and R / (P + R)",
    "D-L1-PROMPT": "CO-10: D-L1-PROMPT-GENERATION + D-L1-PROMPT-PROVING, pooled the same way",
    "D-L1-REPLY": "CO-10: D-L1-REPLY-GENERATION + D-L1-REPLY-PROVING, pooled the same way",
    "D-L1-PROMPT-MULTIPLE": "CO-10: a prompt-side cost / D-L1-BASELINE of request A",
    "D-L1-REPLY-MULTIPLE": "CO-10: a reply-side cost / D-L1-BASELINE-REPLY",
}


def insufficient_repetitions(n: int) -> bool:
    """Fewer than three successful repetitions: published with the label, never hidden."""
    return n < MIN_REPETITIONS


def statistic(inputs: Sequence[Input], failed: Sequence[str], version: str) -> QuantityTree:
    """D-STAT over one metric's per-repetition values, ordered by repetition (INV-DERIVE-1).

    `inputs` holds one (pointer, quantity) per successful repetition and `failed` one pointer
    per failed repetition (its run.json failure record). Null values are left out of n. With
    no value at all the result is null: `step_failed` when every repetition failed
    (INV-QTY-8), otherwise the inputs' own null reason as a plain quantity.
    """
    present = [q for _, q in inputs if q is not None]
    units = {str(q["unit"]) for q in present}
    scopes = {q["scope"] for q in present}
    if len(units) > 1 or len(scopes) > 1:
        raise IProofsError(
            ErrorKind.INTERNAL, f"D-STAT over mixed units {units} or scopes {scopes}"
        )
    unit = Unit(units.pop()) if units else Unit.COUNT
    scope_value = scopes.pop() if scopes else None
    scope = None if scope_value is None else Scope(str(scope_value))
    values = [float(v) for q in present if isinstance(v := q["value"], int | float)]
    if not values and present:  # every input is null: derived() returns their null reason
        return derived("D-STAT", version, unit, scope, inputs, lambda _: 0.0)
    n = len(values)
    if n == 0:
        if not failed:
            raise IProofsError(ErrorKind.INTERNAL, "D-STAT over no repetition at all")
        out = derived("D-STAT", version, unit, scope, [(r, None) for r in failed], lambda _: 0.0)
        out["null_reason"] = str(NullReason.STEP_FAILED)
        out["stats"] = {
            "n": 0,
            "n_failed": len(failed),
            "mean": None,
            "stdev": None,
            "min": None,
            "max": None,
            "median": None,
        }
        return out
    mean = statistics.mean(values)
    stats = {
        "n": n,
        "n_failed": len(failed),
        "mean": mean,
        "stdev": statistics.stdev(values) if n >= 2 else None,
        "min": min(values),
        "max": max(values),
        "median": statistics.median(values),  # RFC-0017 ST-1
    }
    valued = [(ref, q) for ref, q in inputs if q is not None and q["value"] is not None]
    out = derived("D-STAT", version, unit, scope, valued, lambda _: mean)
    out["stats"] = stats
    return out


# ---------------------------------------------------------------- tokens covered


def tokens_per_proof(
    kind: str, shape: Shape, declared: int | None, proof_id: str
) -> tuple[int, int]:
    """(prompt, output) positions one proof binds (RFC-0004 §Tokens covered, INV-TOK-1).

    `kind` is `system.yaml` `proofs.tokens_covered`; `declared` is the adapter's per-proof
    count from out.json, if it sent one. A count that disagrees with the harness count, or
    that the shape cannot hold, is an `adapter` error at step `prove` (INV-ADAPTER-7).
    """
    if kind == "window":
        counted = (shape.prompt_tokens, 0)
    elif kind == "prompt_plus_output":
        counted = (shape.prompt_tokens, shape.output_tokens)
    elif kind == "declared_per_proof":
        limit = shape.prompt_tokens + shape.output_tokens
        if declared is None or not 1 <= declared <= limit:
            raise IProofsError(
                ErrorKind.ADAPTER,
                f"proof {proof_id}: declared tokens_covered {declared} outside 1..{limit}",
                step="prove",
            )
        prompt = min(declared, shape.prompt_tokens)
        return prompt, declared - prompt
    else:
        raise IProofsError(ErrorKind.CONFIG, f"unknown proofs.tokens_covered {kind!r}")
    if declared is not None and declared != sum(counted):
        raise IProofsError(
            ErrorKind.ADAPTER,
            f"proof {proof_id}: adapter tokens_covered {declared} != harness count {sum(counted)}",
            step="prove",
        )
    return counted


def tokens_metrics(
    per_proof: Sequence[tuple[int, int]],
    run_json: str,
    *,
    batch_size: int = 1,
    request_indices: Sequence[int | None] | None = None,
    releases: Sequence[int] | None = None,
) -> dict[str, QuantityTree]:
    """tokens_covered_total, _prompt, _output and _steady, in release order. Steady holds the
    requests after the first batch (INV-SCOPE-5): proofs 2..k for batch size 1; for b > 1 the
    requests with `request_index` >= b released after the steady start (`releases`, the release
    times in the same order), so a later-batch request released before the window is not
    counted in it. Null `missing_input` when a request has no index or the times are absent."""
    ref = f"{run_json}#/proofs"
    total = sum(p + o for p, o in per_proof)
    steady: int | None = sum(p + o for p, o in per_proof[1:])
    if batch_size > 1:
        indices = list(request_indices or [])
        times = list(releases or [])
        start = steady_start(times, batch_size, indices) if len(times) == len(per_proof) else None
        if (len(indices) != len(per_proof) or any(i is None for i in indices)
                or start is None or start is NullReason.MISSING_INPUT):  # fmt: skip
            steady = None
        elif isinstance(start, NullReason):
            steady = 0
        else:
            steady = sum(p + o for (p, o), i, t in zip(per_proof, indices, times, strict=True)
                         if i is not None and i >= batch_size and t > start)  # fmt: skip
    values = {
        "tokens_covered_total": total,
        "tokens_covered_prompt": sum(p for p, _ in per_proof),
        "tokens_covered_output": sum(o for _, o in per_proof),
        "tokens_covered_steady": steady,
    }
    return {
        name: measured(
            v, Unit.TOKEN, None, ref, None if v is not None else NullReason.MISSING_INPUT
        )
        for name, v in values.items()
    }


def honest_verdict_failure(verdicts: Mapping[str, str]) -> IProofsError | None:
    """INV-TOK-2: a repetition with any honest proof not accepted fails at `verify`."""
    bad = {pid: v for pid, v in sorted(verdicts.items()) if v != "accept"}
    if not bad:
        return None
    return IProofsError(
        ErrorKind.ADAPTER, f"INV-TOK-2: honest proofs not accepted: {bad}", step="verify"
    )


# ---------------------------------------------------------------- recompute (gate G4)


class UnknownFormula(Exception):
    """A derived quantity names a formula id that is not in the registry (DER-2)."""


def formula_of(q: Mapping[str, object]) -> tuple[str, str]:
    """(formula id, harness version) from `source.ref` = `derive:<id>@<version>`."""
    source = q["source"]
    assert isinstance(source, Mapping)
    ref = str(source["ref"])
    if not ref.startswith("derive:") or "@" not in ref:
        raise UnknownFormula(ref)
    formula, version = ref.removeprefix("derive:").split("@", 1)
    return formula, version


def recompute(
    q: Mapping[str, object], inputs: Sequence[Input], gpus: int, *, reference: bool = False
) -> QuantityTree:
    """Re-evaluate a stored derived quantity from its resolved inputs, in stored order.
    `reference` is true for a run of a `kind: reference` system (INV-DERIVE-6, INV-DERIVE-7)."""
    formula, version = formula_of(q)
    scope = None if q["scope"] is None else Scope(str(q["scope"]))
    if formula == "D-STAT":
        stats = q.get("stats")
        if isinstance(stats, Mapping) and stats["n"] == 0:
            fresh = statistic([], [ref for ref, _ in inputs], version)
        else:
            n_failed = int(stats["n_failed"]) if isinstance(stats, Mapping) else 0
            fresh = statistic(inputs, [f"failed:{i}" for i in range(n_failed)], version)
        fresh_stats = fresh.get("stats")
        if isinstance(stats, Mapping) and "median" not in stats and isinstance(fresh_stats, dict):
            fresh_stats.pop("median", None)  # a statistic stored before RFC-0017 ST-1
        return fresh
    if formula not in COMPUTE:
        raise UnknownFormula(formula)
    compute = COMPUTE[formula]
    out = derived(formula, version, Unit(str(q["unit"])), scope, inputs, lambda x: compute(x, gpus))
    if reference and formula in PROVER_ONLY:  # INV-DERIVE-6, INV-DERIVE-7
        return _nulled(out, NullReason.NOT_APPLICABLE)
    return out


# ---------------------------------------------------------------- run-campaign budget (spec 08)

CAMPAIGN_REPETITIONS = 3  # the RFC-0004 minimum


def project_campaign(
    release: str, root: Path, repetitions: int = CAMPAIGN_REPETITIONS
) -> dict[str, object]:
    """docs/spec/08 §Run-campaign compute budget, formula P-CAMPAIGN, per configuration:
    repetitions x whole_wall + one perturbed-weights commit (C3) + two prover-side control
    proves (P1, P2) + the reference row's session, all from `external` figures. Grade
    `projected`; a missing input makes it null with `missing_input` and is listed. Setup,
    counted once per image per host, is not in any configuration's figure."""
    figures = _external_figures(root)
    out = []
    for system, workload in sorted({(s, w) for s, w, _ in figures if not s.startswith("ref-")}):
        ref = _reference_for(figures, workload)
        wanted = [(system, "whole_wall_seconds"), (system, "commit_seconds"),
                  (system, "prove_session_seconds"), (ref, "prove_session_seconds")]  # fmt: skip
        inputs = [
            figures.get((s_, workload, m), (f"{s_}:{workload}:{m} (missing)", None))
            for s_, m in wanted
        ]
        total = derived("P-CAMPAIGN", __version__, Unit.S, Scope.WHOLE_WALL, inputs,
                        lambda v: repetitions * v[0] + v[1] + 2 * v[2] + v[3])  # fmt: skip
        total["grade"] = str(Grade.PROJECTED)
        verify = figures.get((system, workload, "verify_single_thread_seconds"))
        out.append({
            "system": system,
            "workload": workload,
            "campaign_gpu_seconds": total,
            "missing": [ref.removesuffix(" (missing)") for ref, q in inputs if q is None],
            # verifier-side controls C1 to C8 run on CPU; shown apart, from the verify figure
            "verify_seconds_per_proof_external": verify[1] if verify else None,
        })  # fmt: skip
    return {"release": release, "repetitions": repetitions, "configurations": out}


def _external_figures(root: Path) -> dict[tuple[str, str, str], Input]:
    """(system, workload, metric) -> (pointer, quantity) over systems/*/external.yaml."""
    found: dict[tuple[str, str, str], Input] = {}
    for path in sorted(root.glob("systems/*/external.yaml")):
        doc = load_yaml(path)
        system = str(doc.get("system"))
        figures = doc.get("figures")
        for i, f in enumerate(figures if isinstance(figures, list) else []):
            if isinstance(f, dict) and f.get("workload"):
                rel = path.relative_to(root).as_posix()
                key = (system, str(f["workload"]), str(f["metric"]))
                found.setdefault(key, (f"{rel}#/figures/{i}/quantity", f["quantity"]))
    return found


def _reference_for(figures: Mapping[tuple[str, str, str], Input], workload: str) -> str:
    """The reference system with figures for this workload (ref-serve first), or ref-serve."""
    systems = sorted({s for (s, w, _) in figures if w == workload and s.startswith("ref-")})
    return "ref-serve" if "ref-serve" in systems or not systems else systems[0]


# ---------------------------------------------------------------- release rows (RFC-0004, RFC-0015)


def _nulled(out: QuantityTree, reason: NullReason) -> QuantityTree:
    return {**out, "value": None, "null_reason": str(reason)}


# ---------------------------------------------------------------- Level 1 cost (RFC-0018)

TOO_FEW_GROUPS = "too few groups"
UNEVEN_GROUPS = "uneven groups"
MISSING_MARK = "missing generation mark"
MARKS_OUT_OF_ORDER = "generation marks out of order"


@dataclass(frozen=True, slots=True)
class Group:
    """CO-2: proofs released within the group gap of the previous release. `time_ns` is t_g,
    the group's last release; `first_ns` its first."""

    size: int
    first_ns: int
    time_ns: int


def release_groups(times_ns: Sequence[int], gap_s: float) -> list[Group]:
    """CO-2: the release times, sorted, cut wherever a release comes more than `gap_s` seconds
    after the previous one."""
    ordered = sorted(times_ns)
    if not ordered:
        return []
    groups: list[list[int]] = [[ordered[0]]]
    for before, t in pairwise(ordered):
        if (t - before) / 1e9 <= gap_s:
            groups[-1].append(t)
        else:
            groups.append([t])
    return [Group(len(g), g[0], g[-1]) for g in groups]


def _constant(level: object, section: str, name: str) -> float:
    """A constant of the level file: `level.<section>.<name>`, from the level model or a tree
    read from `levels/<id>.yaml`; a section passed alone also works."""
    if isinstance(level, Mapping):
        node = level.get(section, level)
    else:
        node = getattr(level, section, level)
    value = node.get(name) if isinstance(node, Mapping) else getattr(node, name, None)
    if not isinstance(value, int | float):
        raise IProofsError(ErrorKind.CONFIG, f"level has no {section}.{name}")
    return float(value)


def later_group_seconds(groups: Sequence[Group]) -> list[float]:
    """CO-3: each later group's seconds per reply, (t_g - t_{g-1}) / n_g, for g = 2..G."""
    return [(g.time_ns - prev.time_ns) / 1e9 / g.size for prev, g in pairwise(groups)]


def generation_seconds(marks: object) -> tuple[float | None, str | None]:
    """CO-3, AD-4: (seconds between the `generation.start` and `generation.end` marks, None);
    (None, None) when the run has neither mark (no phase of its own); (None, MISSING_MARK)
    when it has only one; (None, MARKS_OUT_OF_ORDER) when the end comes before the start."""
    found = {str(m.get("name")): m.get("mono_ns") for m in marks if isinstance(m, Mapping)} \
        if isinstance(marks, list) else {}  # fmt: skip
    start, end = found.get("generation.start"), found.get("generation.end")
    if start is None and end is None:
        return None, None
    if not isinstance(start, int) or not isinstance(end, int) or bool in (type(start), type(end)):
        return None, MISSING_MARK
    if end < start:
        return None, MARKS_OUT_OF_ORDER
    return (end - start) / 1e9, None


def steady_per_reply(
    groups: Sequence[Group], gpus: int, level: object, generation_s: float | None = None
) -> tuple[float | None, str | None]:
    """CO-3: (m, None) with m = (t_G - t_1) x gpus / (n_2 + ... + n_G) in GPU-seconds per
    further reply, plus generation_s x gpus / N when the adapter generated the replies in a
    phase of its own (N, the session's replies, is n_1 + ... + n_G); or (None, cause) when the
    session has no steady state: `too few groups` below `steady.min_later_groups` later groups,
    `uneven groups` when a later group's seconds per reply lies more than `steady.tolerance`
    from their median."""
    min_later = _constant(level, "steady", "min_later_groups")
    tolerance = _constant(level, "steady", "tolerance")
    if len(groups) - 1 < min_later:
        return None, TOO_FEW_GROUPS
    per_reply = later_group_seconds(groups)
    median = statistics.median(per_reply)
    if any(abs(x - median) > tolerance * median for x in per_reply):
        return None, UNEVEN_GROUPS
    later = sum(g.size for g in groups[1:])
    m = (groups[-1].time_ns - groups[0].time_ns) / 1e9 * gpus / later
    if generation_s is not None:
        m += generation_s * gpus / sum(g.size for g in groups)
    return m, None


def session_per_reply(commit_start_ns: int, times_ns: Sequence[int], n: int, gpus: int) -> float:
    """CO-1: GPU-seconds from the start of `commit` to the release of the last of the session's
    N proofs, over N. Generation is inside it wherever it happens."""
    if n < 1 or not times_ns:
        raise IProofsError(ErrorKind.INTERNAL, "CO-1 over a session with no released proof")
    return (max(times_ns) - commit_start_ns) / 1e9 * gpus / n


@dataclass(frozen=True)
class ReplyTokenRate:
    """CO-8: reply tokens per GPU-second over whole sessions, with its range and n."""

    value: float
    low: float
    high: float
    n: int


def reply_tokens_per_gpu_second(per_reply: Sequence[float], tokens: int) -> ReplyTokenRate:
    """CO-8 (adopted 2026-11-16): the request's reply tokens over the mean of the counted
    sessions' GPU-seconds per reply (CO-1, whole sessions); its range is the tokens over the
    largest and over the smallest session value, and n the sessions. A rate of the mean, not a
    mean of rates, so it is the same figure the session cost per reply is."""
    if not per_reply or tokens < 1 or any(v <= 0 for v in per_reply):
        raise IProofsError(ErrorKind.INTERNAL, "CO-8 needs sessions with a positive GPU time "
                           "per reply and a request with reply tokens")  # fmt: skip
    return ReplyTokenRate(tokens / statistics.mean(per_reply), tokens / max(per_reply),
                          tokens / min(per_reply), len(per_reply))  # fmt: skip


@dataclass(frozen=True)
class Pooled:
    """A cost pooled over counted sessions (CO-9): the sessions' summed GPU-seconds over their
    summed replies, with each session's own per-reply value for the range and n."""

    value: float
    low: float
    high: float
    median: float
    n: int


def pooled_per_reply(sessions: Sequence[tuple[float, int]]) -> Pooled:
    """CO-9 (adopted 2026-11-26): `sessions` holds (GPU-seconds, replies) per counted session.
    The figure sums the costs before dividing (a cost of the pool, never a mean of ratios); the
    range and the median are over each session's own GPU-seconds over its replies."""
    if not sessions or any(r < 1 or s < 0 for s, r in sessions):
        raise IProofsError(ErrorKind.INTERNAL, "CO-9 pools sessions of at least one reply and "
                           "no negative GPU time")  # fmt: skip
    own = [s / r for s, r in sessions]
    total = sum(s for s, _ in sessions) / sum(r for _, r in sessions)
    return Pooled(total, min(own), max(own), statistics.median(own), len(sessions))


def further_reply_gpu_seconds(prove_start_ns: int, times_ns: Sequence[int], gpus: int) -> float:
    """CO-9: the GPU-seconds a session held from the start of `prove` to the release of its
    last reply, the work every reply needs once the one-time work exists (generation included
    wherever it happens). Not yet divided by the session's replies: `pooled_per_reply` does."""
    if not times_ns or max(times_ns) < prove_start_ns:
        raise IProofsError(ErrorKind.INTERNAL, "CO-9 over a session with no reply released "
                           "after prove started")  # fmt: skip
    return (max(times_ns) - prove_start_ns) / 1e9 * gpus


def one_time_gpu_seconds(
    commit_start_ns: int,
    prove_start_ns: int,
    gpus: int,
    setup_gpu_seconds: float | None = None,
    restore_seconds: float | None = None,
) -> float:
    """CO-9: the one-time work a session's replies reuse: the GPU-seconds from the start of
    `commit` to the start of `prove` (the commit call, and the harness taking its files), plus,
    for a session that reused a setup, the setup run's own GPU-seconds and the restore of its
    state (`restore_seconds` x gpus)."""
    if prove_start_ns < commit_start_ns:
        raise IProofsError(ErrorKind.INTERNAL, "CO-9: prove started before commit")
    spent = (prove_start_ns - commit_start_ns) / 1e9 * gpus
    return spent + (setup_gpu_seconds or 0.0) + (restore_seconds or 0.0) * gpus


# CO-9: the one-time work's mark is the fewest replies after which it is at most 5 % of the
# total, F / (F + N c) <= 0.05, so N >= 19 F / c with 19 = (1 - 0.05) / 0.05 (an integer here,
# never the float quotient)
ONE_TIME_SHARE_PERCENT = 5
ONE_TIME_MARK_FACTOR = (100 - ONE_TIME_SHARE_PERCENT) // ONE_TIME_SHARE_PERCENT


def one_time_mark(one_time: float, further_reply: float) -> int:
    """CO-9: ceil(19 x F / c), the replies after which the one-time work F is at most 5 % of
    the total, with c the cost of a further reply."""
    if one_time < 0 or further_reply <= 0:
        raise IProofsError(ErrorKind.INTERNAL, "CO-9's mark needs a positive cost per reply")
    return math.ceil(ONE_TIME_MARK_FACTOR * one_time / further_reply)


# CO-9: a system with no AD-4 phase of its own splits its further reply by the phases its
# adapter reports, only when the prove phases it reports sum to the harness-timed prove call
# within this share of the call
ADAPTER_PHASE_TOLERANCE = 0.01


def phases_within(phases: Mapping[str, float], call_seconds: float,
                  tolerance: float = ADAPTER_PHASE_TOLERANCE) -> bool:  # fmt: skip
    """CO-9: whether an adapter's reported prove phases sum to the harness-timed prove call
    within `tolerance` of the call, the condition under which the board splits a further
    reply by them."""
    if call_seconds <= 0 or not phases:
        return False
    return abs(sum(phases.values()) - call_seconds) <= tolerance * call_seconds


# ---------------------------------------------------------------- CO-10: prompt and reply sides

# RFC-0018 CO-10 (proposed 2026-11-27, Q56): an adapter phase named `<phase>__<part>` reports a
# part of the phase `<phase>` it also reports; CO-9's sum against the prove call counts whole
# phases only. The parts `__prompt` and `__reply` are a phase's work on each side of the request.
PART = "__"
SIDES = ("prompt", "reply")


def whole_phases(phases: Mapping[str, float]) -> dict[str, float]:
    """CO-10: the reported phases that are not a part of another (no `__` in the name)."""
    return {k: v for k, v in phases.items() if PART not in k}


def phase_parts(phases: Mapping[str, float], phase: str) -> dict[str, float]:
    """CO-10: the parts the adapter reports of `phase` (`<phase>__<part>`), by part name."""
    head = phase + PART
    return {k[len(head) :]: v for k, v in phases.items() if k.startswith(head) and k != head}


def apportion(total: float, core: tuple[float, float],
              positions: tuple[int, int]) -> tuple[float, float]:  # fmt: skip
    """CO-10: `total` GPU-seconds as (prompt side, reply side): each side's measured `core`, and
    the rest, work done once for both sides, apportioned by the positions proved on each side.
    A rest below zero by at most the phase tolerance of `total` (rounding of the reported parts)
    is zero; a larger one is refused, as is a side with no position."""
    p, r = positions
    if p < 1 or r < 1 or total < 0 or min(core) < 0:
        raise IProofsError(ErrorKind.INTERNAL, "CO-10 apportions a cost by positive positions")
    rest = total - core[0] - core[1]
    if rest < 0:
        if -rest > ADAPTER_PHASE_TOLERANCE * total:
            raise IProofsError(ErrorKind.INTERNAL, f"CO-10: the measured parts ({sum(core):.3f}) "
                               f"exceed the cost they split ({total:.3f})")  # fmt: skip
        rest = 0.0
    return core[0] + rest * p / (p + r), core[1] + rest * r / (p + r)


def reply_side_baseline(prompt_side: float, whole: float) -> float:
    """CO-10: the serving baseline's reply side, the rung's request less its request A, each at
    its own full load (s_B - s_A); refused when s_B is not larger."""
    if whole <= prompt_side or prompt_side <= 0:
        raise IProofsError(ErrorKind.INTERNAL, "CO-10 needs 0 < s_A < s_B")
    return whole - prompt_side


def side_multiples(prompt_cost: float, reply_cost: float, prompt_side: float,
                   whole: float) -> tuple[float, float]:  # fmt: skip
    """CO-10: (prompt cost / s_A, reply cost / (s_B - s_A)). With w = s_A / s_B the row's
    multiple over s_B is w x the first + (1 - w) x the second."""
    return prompt_cost / prompt_side, reply_cost / reply_side_baseline(prompt_side, whole)


def served_reply_tokens_per_gpu_second(tokens: int, gpu_seconds_per_reply: float) -> float:
    """CO-8 (amended 2026-11-16): the serving baseline's reply tokens per GPU-second, the
    request's reply tokens over the baseline's GPU-seconds per reply at full load (CO-4). Over a
    row's own rate (`reply_tokens_per_gpu_second`) it is the row's whole sessions' multiple:
    (T / b) / (T / s) = s / b."""
    if tokens < 1 or gpu_seconds_per_reply <= 0:
        raise IProofsError(ErrorKind.INTERNAL, "CO-8 needs a baseline with a positive GPU time "
                           "per reply and a request with reply tokens")  # fmt: skip
    return tokens / gpu_seconds_per_reply


def overhead_formula(scope: Scope, *, high: bool = False, warm: bool = False) -> str:
    """The formula id of an overhead quantity (RFC-0004 catalogue): D-OVERHEAD-WARM for the
    prover's session over serving's steady scope, D-OVERHEAD-HIGH-S at high load, else
    D-OVERHEAD-S."""
    if warm:
        return "D-OVERHEAD-WARM"
    return "D-OVERHEAD-HIGH-S" if high else "D-OVERHEAD-S"


def overhead(
    system: Sequence[Input],
    serving: Sequence[Input],
    scope: Scope,
    *,
    high: bool = False,
    warm: bool = False,
    reason: NullReason | None = None,
    version: str,
) -> QuantityTree:
    """D-OVERHEAD-S (or D-OVERHEAD-HIGH-S with `high`): the mean of the system's per-repetition
    `gpu_seconds_per_token_<S>` over the mean of production serving's (RFC-0004 INV-DERIVE-2,
    -8, -9). With `warm` it is D-OVERHEAD-WARM
    (INV-DERIVE-11): `system` holds the prover's `prove.session` values, `serving` production
    serving's `prove.steady` values, and the quantity's scope is the prover's, `prove.session`
    (the serving scope is the formula's). `system` and `serving` hold one (pointer,
    quantity) per successful repetition; the result carries `pairs` {n_system, n_serving, min,
    max}, the range over every pair of repetitions. `reason` is the join's null reason (no
    paired configuration, another profile), applied after the system's own null reason,
    which goes first (SASH's steady scope)."""
    formula = overhead_formula(scope, high=high, warm=warm)
    n = len(system)

    def ratio(x: list[float]) -> float:
        return statistics.mean(x[:n]) / nonzero(statistics.mean(x[n:]))

    sys_vals = [_maybe(q) for _, q in system]
    serve_vals = [_maybe(q) for _, q in serving]
    sys_null = next((q for _, q in system if q is not None and q["value"] is None), None)
    if not system or sys_null is not None:
        why = NullReason(str(sys_null["null_reason"])) if sys_null else NullReason.MISSING_INPUT
        out = derived(formula, version, Unit.RATIO, scope, [*system, *serving], lambda _: 0.0)
        out = _nulled(out, why)
    elif reason is not None or not serving:
        out = derived(formula, version, Unit.RATIO, scope, [*system, *serving], lambda _: 0.0)
        out = _nulled(out, reason or NullReason.MISSING_INPUT)
    else:
        out = derived(formula, version, Unit.RATIO, scope, [*system, *serving], ratio)
    xs = [v for v in sys_vals if v is not None]
    ys = [v for v in serve_vals if v is not None]
    fine = out["value"] is not None and xs and ys and min(ys) > 0
    out["pairs"] = {
        "n_system": len(xs),
        "n_serving": len(ys),
        "min": min(xs) / max(ys) if fine else None,
        "max": max(xs) / min(ys) if fine else None,
    }
    return out


def _maybe(q: Mapping[str, object] | None) -> float | None:
    v = None if q is None else q.get("value")
    return float(v) if isinstance(v, int | float) else None


def agreement_rate(
    agree: Sequence[Input], disagree: Sequence[Input], *, version: str
) -> QuantityTree:
    """D-AGREE (RFC-0015 RC-5): agreement positions over compared positions, summed over the
    paired ref-recompute runs."""
    n = len(agree)
    return derived("D-AGREE", version, Unit.RATIO, None, [*agree, *disagree],
                   lambda x: sum(x[:n]) / nonzero(sum(x)))  # fmt: skip


def provider_spread(
    by_provider: Mapping[str, Sequence[Input]], scope: Scope, version: str
) -> QuantityTree:
    """D-PROVIDER-SPREAD (RFC-0006 R4): the largest provider's mean `rate_<S>` over the
    smallest, inputs grouped by provider in name order; `not_applicable` under two providers."""
    names = sorted(p for p, inputs in by_provider.items() if inputs)  # those with an input
    sizes = [len(by_provider[p]) for p in names]

    def spread(x: list[float]) -> float:
        means, start = [], 0
        for size in sizes:
            means.append(statistics.mean(x[start : start + size]))
            start += size
        return max(means) / nonzero(min(means))

    inputs = [i for p in names for i in by_provider[p]]
    out = derived("D-PROVIDER-SPREAD", version, Unit.RATIO, scope, inputs, spread)
    return out if len(names) >= 2 else _nulled(out, NullReason.NOT_APPLICABLE)
