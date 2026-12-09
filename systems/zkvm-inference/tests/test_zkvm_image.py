"""zkvm-inference adapter image on CPU: the Dockerfile rules, the pins, and `info`, in process."""

from pathlib import Path
from types import ModuleType

import pytest
import yaml
from zkvm_fixtures import SYSTEM, load, run_step

from iproofs.provenance import dockerfile_problems

COMMIT = "b428baf966918c88d967ab99ba1d1b359343deef"


@pytest.fixture
def adapter(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    return load(tmp_path, monkeypatch)


def test_dockerfile_rules() -> None:
    lock = (SYSTEM / "inputs.lock").read_text()
    assert dockerfile_problems((SYSTEM / "Dockerfile").read_text(), lock) == []


def test_upstream_pinned_and_checked() -> None:
    """INV-ADAPTER-2: the fetch stage adds the pin and checks it with `git rev-parse HEAD`;
    B4: nothing after the fetch stage edits upstream source; the programs are placed by upstream's
    own script and the built command must name the recorded program."""
    dockerfile = (SYSTEM / "Dockerfile").read_text()
    assert f"zkvm-inference.git#{COMMIT}" in dockerfile
    assert f'test "$(git -C /src rev-parse HEAD)" = {COMMIT}' in dockerfile
    build = dockerfile.split("FROM fetch", 1)[1]
    assert "patch" not in build
    assert "sed -i" not in build
    assert "scripts/place-programs.sh" in build
    assert "SP1_SKIP_PROGRAM_BUILD=true" in build
    assert "intgpt2-sp1 program | grep -q" in build
    assert "strace=" in dockerfile  # STANDARD.md §6.4


def test_one_pin_everywhere(adapter: ModuleType) -> None:
    system = yaml.safe_load((SYSTEM / "system.yaml").read_text())
    claim = yaml.safe_load((SYSTEM / "claim.yaml").read_text())
    properties = yaml.safe_load((SYSTEM / "properties.yaml").read_text())
    lock = (SYSTEM / "inputs.lock").read_text()
    assert system["upstream"]["commit"] == claim["upstream"]["commit"] == COMMIT
    assert properties["upstream"]["commit"] == adapter.UPSTREAM_COMMIT == COMMIT
    assert f"zkvm-inference.git#{COMMIT}" in lock
    assert set(system["forbidden_flags"]) == set(claim["forbidden_flags"])


def test_info(adapter: ModuleType, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("IPROOFS_ADAPTER_COMMIT", "a" * 40)
    monkeypatch.setenv("IPROOFS_ADAPTER_DIRTY", "false")
    out = run_step(adapter, "info")
    assert (out["system"], out["upstream_commit"]) == ("zkvm-inference", COMMIT)
    assert out["workloads"] == ["l1-gpt2-p512-o512"]
    assert out["profile"] == "prover-h200-hosted"
    assert out["optional_subcommands"] == ["perturb", "score"]
    assert (out["adapter_commit"], out["adapter_dirty"]) == ("a" * 40, False)
    names = [i["name"] for i in out["image_inputs"]]
    assert names == ["zkvm-inference", "rust-1.99.0", "protoc-29.4", "sp1-gpu-server-6.10.0",
                     "numpy-2.5.5", "safetensors-0.8.0"]  # fmt: skip
