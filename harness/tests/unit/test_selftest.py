"""Calibration self-test (STANDARD.md §5.2): each ST check on good and bad input, with fakes."""

import json
from pathlib import Path

import pytest

from iproofs import cli, selftest
from iproofs.adapter import InProcessRunner
from iproofs.measure import (
    SamplerSummary,
    st_cgroup,
    st_cgroup_hosted,
    st_clock,
    st_jitter,
    st_nvml,
    st_oom,
    st_sampler,
    st_watch,
    summarize,
)
from iproofs.runner import JobSpec, Runner
from iproofs.schema import SchemaRegistry

ROOT = Path(__file__).resolve().parents[3]
MIB = 1024 * 1024
MS = 1_000_000


def summary(hz: float, gaps: int) -> SamplerSummary:
    return SamplerSummary(100, 20.0, hz, gaps, 0.0, 0.0, False, 1.0, 1.0, 1.0, 1.0, None, None)


class FakeGpu:
    def __init__(self, processes: int) -> None:
        self.processes = processes

    def memory_used_mib(self) -> float:
        return 1.0

    def util_pct(self) -> int:
        return 0

    def energy_mj(self) -> int | None:
        return None

    def compute_processes(self) -> int:
        return self.processes


@pytest.mark.parametrize(
    ("check", "good", "bad"),
    [
        (st_clock, [list(range(0, 100_000, 10))], [[0, 10, 5, 20]]),  # a decreasing clock
        (st_clock, [list(range(0, 100_000, 10))], [list(range(0, 10_000_000, 2_000))]),  # 2 us
        (st_sampler, [summary(19.8, 0)], [summary(8.0, 0)]),
        (st_sampler, [summary(19.8, 0)], [summary(19.8, 1)]),
        (st_jitter, [[1 * MS] * 99 + [9 * MS]], [[1 * MS] * 98 + [11 * MS] * 2]),
        (st_cgroup, [300 * MIB, 270 * MIB, 0.4], [300 * MIB, 100 * MIB, 0.4]),
        (st_cgroup, [300 * MIB, 270 * MIB, 0.4], [300 * MIB, 270 * MIB, 0.0]),
        (st_watch, [[0, 200 * MS, 405 * MS], "inotify"], [[0, 200 * MS, 405 * MS], "poll"]),
        (st_watch, [[0, 200 * MS, 405 * MS], "inotify"], [[0, 200 * MS, 450 * MS], "inotify"]),
        (st_nvml, [FakeGpu(0)], [FakeGpu(1)]),
        (st_oom, [1], [0]),
        (st_cgroup_hosted, [270 * MIB, 0.4], [100 * MIB, 0.4]),
        (st_cgroup_hosted, [270 * MIB, 0.4], [270 * MIB, 0.0]),
        (st_cgroup_hosted, [270 * MIB, 0.4], [None, None]),
    ],
)
def test_each_check(check: object, good: list[object], bad: list[object]) -> None:
    assert callable(check)
    assert check(*good).passed is True
    assert check(*bad).passed is False


def test_a_gpu_profile_with_no_gpu_fails_and_says_why(tmp_path: Path) -> None:
    checks = selftest.run_selftest(gpu_profile=True, gpu_index=None, probe_image=None,
                                   work=tmp_path)  # fmt: skip
    assert [c.name for c in checks] == list(selftest.CHECKS)
    assert [c.name for c in checks if c.passed] == ["ST-CLOCK"]
    assert all("no " in c.detail or "unavailable" in c.detail for c in checks[1:])


def test_a_cpu_profile_samples_its_cgroup_and_has_no_nvml(tmp_path: Path) -> None:
    """§4.6, §5.2: a hosted CPU profile's sampler reads the container's cgroup alone; there is
    no GPU, so no ST-NVML, and ST-SAMPLER times the cgroup reads (their pass and fail cases are
    `test_each_check`'s and `test_cadence_of_a_gpu_less_sampler`'s)."""
    cg = tmp_path / "cgroup"
    cg.mkdir()
    (cg / "memory.stat").write_text("anon 1000\n")
    (cg / "cpu.stat").write_text("usage_usec 10\n")
    checks = selftest.run_selftest(
        gpu_profile=False, gpu_index=None, probe_image=None, work=tmp_path / "work",
        sampler_s=1.0, hosted_probe=ROOT / "systems/fake/entrypoint", cgroup_root=cg,
    )  # fmt: skip
    assert [c.name for c in checks] == [
        c for c in selftest.CHECKS if c not in ("ST-NVML", "ST-OOM")
    ]
    sampler = next(c for c in checks if c.name == "ST-SAMPLER")
    assert float(sampler.detail.split()[0]) > 0, sampler.detail  # the cgroup was read


def test_cadence_of_a_gpu_less_sampler() -> None:
    """S-1, S-5 on a CPU profile: the cadence is the cgroup reads'. Reads every 50 ms over 1 s
    but none from 400 to 600 ms: 16 reads, 16 Hz, one gap of 200 ms."""
    reads = [t * 50 * MS for t in range(21) if not 400 < t * 50 < 600 and 0 < t * 50 < 1000]
    s = summarize([], 0, 1000 * MS, target_hz=20.0, baseline_mib=None, reads_ns=reads)
    assert (s.samples, s.gaps_over_150ms, s.max_gap_ms) == (16, 1, 200.0)
    assert s.achieved_hz == pytest.approx(16.0)
    assert not st_sampler(s).passed


def test_saved_result_goes_into_every_manifest(tmp_path: Path) -> None:
    record = {"passed": True, "checks": [{"name": c, "passed": True} for c in selftest.CHECKS]}
    selftest.save(tmp_path, record)
    assert selftest.saved(tmp_path) == record
    env = {"IPROOFS_FAKE_UPSTREAM": "64168df9fd0706dfd955b6795fa6f535872dff78"}
    registry = SchemaRegistry.from_tree(ROOT / "schema")
    containers = InProcessRunner(ROOT / "systems/fake/entrypoint", registry, env=env)
    runner = Runner(containers, root=ROOT, registry=registry, image="local/x@sha256:" + "0" * 64)
    spec = JobSpec("fake", "fake-tiny-ci", 1, "ci-cpu", 1, False, str(tmp_path), "v0.1")
    (run_dir,) = runner.run_many(spec, 1)
    assert json.loads((run_dir / "manifest.json").read_text())["self_test"] == record


def test_a_failed_self_test_is_a_conformance_failure(tmp_path: Path) -> None:
    selftest.save(tmp_path, {"passed": False, "checks": [{"name": "ST-OOM", "passed": False}]})
    env = {"IPROOFS_FAKE_UPSTREAM": "64168df9fd0706dfd955b6795fa6f535872dff78"}
    registry = SchemaRegistry.from_tree(ROOT / "schema")
    containers = InProcessRunner(ROOT / "systems/fake/entrypoint", registry, env=env)
    runner = Runner(containers, root=ROOT, registry=registry, image="local/x@sha256:" + "0" * 64)
    spec = JobSpec("fake", "fake-tiny-ci", 1, "ci-cpu", 1, False, str(tmp_path), "v0.1")
    (run_dir,) = runner.run_many(spec, 1)  # a test system: a warning, not a refusal
    warnings = json.loads((run_dir / "run.json").read_text())["warnings"]
    assert "conformance: ST: the host's last self-test failed" in warnings


def test_cli_exits_3_and_names_the_checks(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    argv = ["machine-record", "--selftest", "--profile", "prover-h200-hosted", "--release",
            "v1.0", "--results", str(tmp_path)]  # fmt: skip
    assert cli.main(argv) == 3
    out = capsys.readouterr()
    assert json.loads(out.out)["self_test"]["passed"] is False
    assert "ST-NVML" in out.err
    assert selftest.saved(tmp_path) is not None


ROOT = Path(__file__).resolve().parents[3]


def test_hosted_selftest_runs_the_probe_as_a_process(tmp_path: Path) -> None:
    """Hosted execution (§4.6): no probe image, the fake entrypoint as a process, ST-OOM
    not run (no memory limit can be set in the container)."""
    cg = tmp_path / "cgroup"
    cg.mkdir()
    (cg / "memory.stat").write_text("anon 1000\n")
    (cg / "cpu.stat").write_text("usage_usec 10\n")
    checks = selftest.run_selftest(
        gpu_profile=True, gpu_index=0, probe_image=None, work=tmp_path / "work",
        backend=lambda i: FakeGpu(0),
        sampler_s=0.3, hosted_probe=ROOT / "systems/fake/entrypoint", cgroup_root=cg,
    )  # fmt: skip
    names = [c.name for c in checks]
    assert names == [c for c in selftest.CHECKS if c != "ST-OOM"]
    cgroup = next(c for c in checks if c.name == "ST-CGROUP")
    assert not cgroup.passed  # a static cgroup file never rises
    assert cgroup.detail.startswith("hosted:")


class RisingReader:
    """anon rises 300 MiB after the first read; CPU time grows."""

    def __init__(self) -> None:
        self.reads = 0

    def memory_peak(self) -> int | None:
        return None

    def memory_anon(self) -> int | None:
        self.reads += 1
        return 1000 if self.reads == 1 else 1000 + 300 * MIB

    def cpu_usage_usec(self) -> int | None:
        self.reads += 1
        return self.reads * 100_000

    def oom_kills(self) -> int | None:
        return 0


def test_hosted_cgroup_check_reads_the_rise(tmp_path: Path) -> None:
    check = selftest._hosted_cgroup(ROOT / "systems/fake/entrypoint", tmp_path, RisingReader())
    assert check.passed, check.detail
