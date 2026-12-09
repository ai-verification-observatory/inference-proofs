"""CPU profiles (STANDARD.md §2, §4.6): a job on a profile with no GPU holds the instance. It is
priced per instance-hour, its prover gets every CPU, it verifies nothing, and it binds no GPU."""

import json
from pathlib import Path
from typing import Any

import pytest

from iproofs import cli, provenance, runner, validate
from iproofs.adapter import InProcessRunner
from iproofs.derive import recompute
from iproofs.errors import IProofsError
from iproofs.model import load_reference
from iproofs.provenance import Host
from iproofs.runner import InstanceEnvironment, JobSpec, Runner, bound_roles
from iproofs.schema import SchemaRegistry

ROOT = Path(__file__).resolve().parents[3]
REGISTRY = SchemaRegistry.from_tree(ROOT / "schema")
FIXTURE = ROOT / "harness/tests/fixtures/host"
ENV = {"IPROOFS_FAKE_UPSTREAM": "64168df9fd0706dfd955b6795fa6f535872dff78"}
RATE = 7.2  # USD an instance-hour: an instance-second costs 0.002 USD


def test_ci_cpu_is_priced_per_instance_hour() -> None:
    assert load_reference("ci", ROOT, REGISTRY).price_pointer("ci-cpu") == (
        "/costs/ci-cpu/price_per_instance_hour_usd"
    )


def test_a_run_on_a_cpu_profile_costs_one_instance(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """D-COST-1K-S on a CPU profile multiplies the price by one held unit, the instance, not by
    the profile's zero GPUs; G4 recomputes the same value from the price's pointer."""
    price = {"value": RATE, "unit": "USD/instance_hour", "scope": None, "grade": "asserted",
             "source": {"kind": "reference_file", "ref": "reference/ci.yaml#/costs/ci-cpu"},
             "null_reason": None}  # fmt: skip
    monkeypatch.setattr(runner, "_price_tree", lambda path, pointer: price)
    containers = InProcessRunner(ROOT / "systems/fake/entrypoint", REGISTRY, env=ENV)
    run = Runner(containers, root=ROOT, registry=REGISTRY, image="local/x@sha256:" + "0" * 64)
    spec = JobSpec("fake", "fake-tiny-ci", 1, "ci-cpu", 1, False, str(tmp_path), "v0.1")
    doc = json.loads((run.run(spec) / "run.json").read_text())
    q: dict[str, Any] = doc["metrics"]["cost_per_1k_tokens_prove.session"]
    per_token = doc["metrics"]["seconds_per_token_prove.session"]
    assert q["value"] == pytest.approx(per_token["value"] * 1000 * 1 * RATE / 3600)
    pointers = q["source"]["inputs"]
    assert pointers[1].endswith("#/costs/ci-cpu/price_per_instance_hour_usd")
    units = validate._gpus(ROOT, pointers, "ci-cpu", lambda ref: None)
    inputs = [(pointers[0], per_token), (pointers[1], price)]
    assert recompute(q, inputs, units)["value"] == pytest.approx(q["value"])


def test_the_instance_binds_every_cpu_to_the_prover_and_no_verifier() -> None:
    """The fixture host's four CPUs all go to the prover; the host runs no verify (§6.4)."""
    host = Host(FIXTURE, run=lambda _: None)
    env = InstanceEnvironment(host)
    every = ",".join(str(c.id) for c in provenance.read_topology(FIXTURE).cpus)
    assert env.cpus("prover")[0] == every
    assert (env.gpu(), bound_roles(env)) == (None, ("prover",))
    with pytest.raises(IProofsError, match="runs no verify"):
        env.cpus("verifier")


def test_a_cpu_profile_binds_no_gpu() -> None:
    with pytest.raises(IProofsError, match="ci-cpu is a CPU profile: it binds no GPU"):
        cli._environment(ROOT, REGISTRY, "v1.0", "ci-cpu", 0, True)
    assert cli._environment(ROOT, REGISTRY, "v1.0", "ci-cpu", None, False) is None


def test_a_job_on_the_instance_proves_on_every_cpu_and_verifies_nothing(tmp_path: Path) -> None:
    """A job outside a level on a CPU profile's instance: the machine record binds the prover
    to every CPU and no verifier, and the verify step is skipped (§6.4)."""
    containers = InProcessRunner(ROOT / "systems/fake/entrypoint", REGISTRY, env=ENV)
    env = InstanceEnvironment(Host(FIXTURE, run=lambda _: None))
    run = Runner(containers, root=ROOT, registry=REGISTRY, env=env,
                 image="local/x@sha256:" + "0" * 64)  # fmt: skip
    spec = JobSpec("fake", "fake-tiny-ci", 1, "ci-cpu", 1, False, str(tmp_path), "v0.1")
    run_dir = run.run(spec)
    doc = json.loads((run_dir / "run.json").read_text())
    cpu = json.loads((run_dir / "manifest.json").read_text())["machine"]["cpu"]
    assert doc["status"] == "completed"
    assert cpu["bound_prover"] == [c.id for c in provenance.read_topology(FIXTURE).cpus]
    assert cpu["bound_verifier"] == []
    assert {p.get("verdict") for p in doc["proofs"]} == {None}
