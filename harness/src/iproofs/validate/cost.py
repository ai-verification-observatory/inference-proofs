"""STANDARD.md §4.6 and §13 (the price recomputed from its providers), gate G2.

COST-1: a set price is the median list price of at least three named providers' readings,
recomputed here so it is never typed by hand: per GPU-hour on a GPU basis (an offer for `g` GPUs
counts as its price / `g`), per instance-hour on an instance basis. It holds for `cost` and for
every basis of `costs`. COST-2: a profile's `cost` names a basis of `costs`. COST-3: a CPU
profile (`gpu: null`) is priced per instance-hour, by readings of an instance with its vCPU count
and at least its memory; a GPU profile per GPU-hour."""

import math
import re
import statistics
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

import yaml

from iproofs.errors import ErrorKind
from iproofs.model import GPU_PRICE, INSTANCE_PRICE
from iproofs.validate import Finding

MIN_PROVIDERS = 3


def median_price(readings: list[dict[str, Any]]) -> float:
    """Median of the readings' list prices, each divided by its GPU count on a GPU basis, in USD
    per GPU-hour or per instance-hour; the median of an even count is the mean of the two
    middle readings."""
    return float(
        statistics.median(r["list_price_usd_per_hour"] / r.get("gpus", 1) for r in readings)
    )


def bases(doc: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    """(JSON pointer, basis) for `cost` and every basis of `costs` (§4.6)."""
    found = [("/cost", doc.get("cost") or {})]
    found += [(f"/costs/{k}", v or {}) for k, v in sorted((doc.get("costs") or {}).items())]
    return found


def _price(cost: Mapping[str, Any]) -> object:
    return (cost.get(INSTANCE_PRICE) or cost.get(GPU_PRICE) or {}).get("value")


def _problem(cost: dict[str, Any]) -> str | None:
    value = _price(cost)
    readings = cost.get("readings") or []
    if value is None or value == 0:
        return None  # unpriced (0 is a basis not yet priced): the board prints no price, with why
    if not isinstance(value, int | float) or value < 0:
        return f"price {value!r} is not a USD per held unit-hour at or above zero"
    providers = [r["provider"] for r in readings]
    if len(set(providers)) < MIN_PROVIDERS:
        return f"{len(set(providers))} providers read; §4.6 needs at least {MIN_PROVIDERS}"
    if cost.get("providers") != providers:
        return "`providers` must name the readings' providers, in order"
    if not math.isclose(value, median_price(readings), rel_tol=0, abs_tol=1e-9):
        return f"price {value} is not the readings' median {median_price(readings)}"
    return None


def _held_problem(profile: Mapping[str, Any], cost: Mapping[str, Any]) -> str | None:
    """COST-3: the basis prices the profile's held unit (§2, §4.6)."""
    if profile.get("kind") != "prover":
        return None
    if profile.get("gpu") is not None:
        return None if GPU_PRICE in cost else "a GPU profile is priced per GPU-hour"
    if INSTANCE_PRICE not in cost:
        return "a CPU profile is priced per instance-hour"
    vcpus = (profile.get("cpu") or {}).get("logical_cpus_total_min")
    memory = profile.get("host_memory_gib_min")
    for r in cost.get("readings") or []:
        if r.get("vcpus") != vcpus or not isinstance(memory, int) or r["memory_gib"] < memory:
            return (f"{r.get('provider')} offers {r.get('vcpus')} vCPUs and "
                    f"{r.get('memory_gib')} GiB; the profile is {vcpus} vCPUs and at least "
                    f"{memory} GiB")  # fmt: skip
    return None


def check(root: Path, files: Iterable[str]) -> list[Finding]:
    found = []
    for rel in files:
        if not re.fullmatch(r"reference/[^/]+\.yaml", rel) or rel.endswith("-plan.yaml"):
            continue  # a rung plan prices nothing (STANDARD.md §10)
        doc = yaml.safe_load((root / rel).read_text()) or {}
        for where, cost in bases(doc):
            if (problem := _problem(cost)) is not None:
                found.append(Finding("G2", rel, "COST-1", problem, ErrorKind.CONFIG, where,
                                     hint="STANDARD.md §4.6"))  # fmt: skip
        named = doc.get("costs") or {}
        for pid, profile in sorted((doc.get("profiles") or {}).items()):
            if not isinstance(profile, dict):
                continue
            basis = profile.get("cost")
            if basis is not None and basis not in named:
                found.append(Finding("G2", rel, "COST-2", f"profile {pid} names cost basis "
                                     f"{basis!r}, which `costs` does not define", ErrorKind.CONFIG,
                                     f"/profiles/{pid}/cost", hint="STANDARD.md §4.6"))  # fmt: skip
                continue
            cost = named[basis] if basis is not None else doc.get("cost") or {}
            if (problem := _held_problem(profile, cost)) is not None:
                found.append(Finding("G2", rel, "COST-3", f"profile {pid}: {problem}",
                                     ErrorKind.CONFIG, f"/profiles/{pid}",
                                     hint="STANDARD.md §4.6"))  # fmt: skip
    return found
