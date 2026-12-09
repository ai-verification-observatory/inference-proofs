"""STANDARD.md §4.6, rule COST-1: the price is the recomputed median of the readings."""

from pathlib import Path
from typing import Any

import pytest
import yaml

from iproofs.validate import cost

ROOT = Path(__file__).resolve().parents[3]
REL = "reference/v0.1.yaml"


def findings(tmp_path: Path, edit: Any) -> list[str]:
    doc = yaml.safe_load((ROOT / REL).read_text())
    edit(doc["cost"])
    (tmp_path / "reference").mkdir()
    (tmp_path / REL).write_text(yaml.safe_dump(doc))
    return [f.message for f in cost.check(tmp_path, [REL, "README.md"])]


def test_v01_price_is_the_median() -> None:
    assert cost.check(ROOT, [REL]) == []


def test_h200_median_per_gpu_hand_computed() -> None:
    """5.29, 50.44 / 8 = 6.305, 5.40 and 4.47 per GPU-hour: the median of an even count is
    the mean of the middle two, (5.29 + 5.40) / 2 = 5.345."""
    pairs = ((5.29, 1), (50.44, 8), (5.40, 1), (4.47, 1))
    readings = [{"list_price_usd_per_hour": p, "gpus": g} for p, g in pairs]
    assert cost.median_price(readings) == pytest.approx(5.345, abs=1e-12)


def test_every_basis_is_checked(tmp_path: Path) -> None:
    """COST-1 holds for each basis of `costs`, and its finding points there."""
    doc = yaml.safe_load((ROOT / REL).read_text())
    doc["costs"]["h200"]["price_per_gpu_hour_usd"]["value"] = 5.29
    (tmp_path / "reference").mkdir()
    (tmp_path / REL).write_text(yaml.safe_dump(doc))
    [found] = cost.check(tmp_path, [REL])
    assert (found.rule, found.pointer) == ("COST-1", "/costs/h200")
    assert "is not the readings' median" in found.message


def test_cost_2_profile_names_an_unknown_basis(tmp_path: Path) -> None:
    doc = yaml.safe_load((ROOT / REL).read_text())
    doc["profiles"]["prover-h200"]["cost"] = "b300"
    (tmp_path / "reference").mkdir()
    (tmp_path / REL).write_text(yaml.safe_dump(doc))
    [found] = cost.check(tmp_path, [REL])
    assert (found.rule, found.pointer) == ("COST-2", "/profiles/prover-h200/cost")


def test_median_per_gpu_hand_computed() -> None:
    """4.29, 3.99 and 49.24 / 8 = 6.155 per GPU-hour: the median is 4.29."""
    readings = [{"list_price_usd_per_hour": p, "gpus": g} for p, g in ((4.29, 1), (3.99, 1),
                                                                      (49.24, 8))]  # fmt: skip
    assert cost.median_price(readings) == 4.29


@pytest.mark.parametrize(
    ("edit", "message"),
    [
        (lambda c: c["price_per_gpu_hour_usd"].update(value=4.3), "is not the readings' median"),
        (lambda c: c.update(readings=c["readings"][:2], providers=c["providers"][:2]),
         "2 providers read"),
        (lambda c: c.update(providers=list(reversed(c["providers"]))), "in order"),
    ],
)  # fmt: skip
def test_cost_1(tmp_path: Path, edit: Any, message: str) -> None:
    [found] = findings(tmp_path, edit)
    assert message in found


def test_unpriced_basis_passes(tmp_path: Path) -> None:
    def unpriced(c: dict[str, Any]) -> None:
        c["price_per_gpu_hour_usd"]["value"] = 0.0
        c.pop("readings")

    assert findings(tmp_path, unpriced) == []


# ---------------------------------------------------------------- CPU profiles (§4.6)

CI = "reference/ci.yaml"


def cpu_doc(prices: tuple[float, ...] = (1.60, 1.36, 1.52)) -> dict[str, Any]:
    """reference/ci.yaml with a 32-vCPU, 128 GiB CPU profile priced by its own instance basis,
    read from synthetic providers."""
    doc: dict[str, Any] = yaml.safe_load((ROOT / CI).read_text())
    doc["profiles"]["cpu-32"] = {**doc["profiles"]["ci-cpu"], "cpu": {"logical_cpus_total_min": 32},
                                 "host_memory_gib_min": 128, "cost": "cpu-32"}  # fmt: skip
    readings = [{"provider": f"provider-{i}", "url": f"https://example.org/{i}", "offer": "c-32",
                 "list_price_usd_per_hour": p, "vcpus": 32, "memory_gib": 128}
                for i, p in enumerate(prices)]  # fmt: skip
    doc["costs"]["cpu-32"] = {
        **doc["costs"]["ci-cpu"], "readings": readings,
        "providers": [r["provider"] for r in readings],
        "price_per_instance_hour_usd": {**doc["costs"]["ci-cpu"]["price_per_instance_hour_usd"],
                                        "value": cost.median_price(readings)},
    }  # fmt: skip
    return doc


def check_doc(tmp_path: Path, doc: dict[str, Any]) -> list[tuple[str, str, str]]:
    (tmp_path / "reference").mkdir(exist_ok=True)
    (tmp_path / CI).write_text(yaml.safe_dump(doc))
    return [(f.rule, f.pointer, f.message) for f in cost.check(tmp_path, [CI])]


def test_cpu_median_per_instance_hand_computed() -> None:
    """Instance offers count whole: 1.60, 1.36 and 1.52 USD an hour give 1.52; with 2.00 added,
    the mean of the middle two, (1.52 + 1.60) / 2 = 1.56."""
    odd = [{"list_price_usd_per_hour": p} for p in (1.60, 1.36, 1.52)]
    assert cost.median_price(odd) == 1.52
    even = [*odd, {"list_price_usd_per_hour": 2.00}]
    assert cost.median_price(even) == pytest.approx(1.56, abs=1e-12)


def test_a_cpu_basis_recomputes(tmp_path: Path) -> None:
    assert check_doc(tmp_path, cpu_doc()) == []
    assert check_doc(tmp_path, cpu_doc((1.60, 1.36, 1.52, 2.00))) == []
    doc = cpu_doc()
    doc["costs"]["cpu-32"]["price_per_instance_hour_usd"]["value"] = 1.60
    [(rule, pointer, message)] = check_doc(tmp_path, doc)
    assert (rule, pointer) == ("COST-1", "/costs/cpu-32")
    assert "is not the readings' median 1.52" in message


@pytest.mark.parametrize(
    ("edit", "message"),
    [
        (lambda d: d["costs"]["cpu-32"]["readings"][1].update(vcpus=16),
         "provider-1 offers 16 vCPUs and 128 GiB; the profile is 32 vCPUs and at least 128 GiB"),
        (lambda d: d["costs"]["cpu-32"]["readings"][2].update(memory_gib=64), "64 GiB"),
        (lambda d: d["profiles"]["cpu-32"].update(cost=None), "priced per instance-hour"),
        (lambda d: d["profiles"]["cpu-32"].update(gpu={"model": "NVIDIA H200"}),
         "priced per GPU-hour"),
    ],
)  # fmt: skip
def test_cost_3_the_basis_prices_the_held_unit(tmp_path: Path, edit: Any, message: str) -> None:
    """COST-3: a CPU profile is priced per instance-hour by offers of its vCPU count and at
    least its memory, a GPU profile per GPU-hour."""
    doc = cpu_doc()
    edit(doc)
    doc["profiles"]["cpu-32"] = {k: v for k, v in doc["profiles"]["cpu-32"].items()
                                 if v is not None}  # fmt: skip
    [(rule, pointer, found)] = check_doc(tmp_path, doc)
    assert (rule, pointer) == ("COST-3", "/profiles/cpu-32")
    assert message in found
