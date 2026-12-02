"""POL-2 (RFC-0013) and RFC-0009 §Configurations: a control job enters no configuration of a
release index, whatever release.yaml lists."""

from pathlib import Path

from iproofs.release import RunView, _configurations


def test_control_run_makes_no_configuration() -> None:
    run = {"run_id": "2026-11-20-fake-w-ci-cpu-1", "control": True, "system": "fake"}
    manifest = {"control": True, "claim": {"configuration": "default"},
                "workload": {"id": "w", "version": 1}, "profile": {"prover": "ci-cpu"}}  # fmt: skip
    runs = {str(run["run_id"]): RunView(Path("."), run, manifest, None)}
    configurations, controls, contexts = _configurations(runs, {}, None)  # type: ignore[arg-type]
    assert (configurations, controls, contexts) == ([], [], [])
