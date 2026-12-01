"""hf-job.sh's `budgeted`: a step is not started when less than its floor is left before the
upload reserve (timeout reads 0 as no limit and refuses a negative one), and every step timed
by the budget goes through it."""

import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "docs/runbooks/hf-job.sh"

pytestmark = pytest.mark.skipif(
    shutil.which("bash") is None or shutil.which("timeout") is None, reason="needs bash, timeout"
)


def functions() -> str:
    """The script's log, left and budgeted definitions, and the floor."""
    text = SCRIPT.read_text()
    parts = [re.search(r"^log\(\) \{.*\}$", text, re.M),
             re.search(r"^left\(\) \{.*\}$", text, re.M),
             re.search(r"^STEP_FLOOR_S=\d+$", text, re.M),
             re.search(r"^budgeted\(\) \{\n.*?^\}$", text, re.M | re.S)]  # fmt: skip
    assert all(parts)
    return "\n".join(m.group(0) for m in parts if m)


def run(budget_left: int, tmp_path: Path) -> subprocess.CompletedProcess[str]:
    marker = tmp_path / "ran"
    script = (f"{functions()}\nRESERVE=900; BUDGET=$((900 + {budget_left})); START=$(date +%s)\n"
              f'budgeted touch "{marker}"\necho "rc=$?"\n')  # fmt: skip
    return subprocess.run(["bash", "-c", script], capture_output=True, text=True, check=False)


@pytest.mark.parametrize("budget_left", [-30, 0, 10])
def test_no_step_starts_below_the_floor(tmp_path: Path, budget_left: int) -> None:
    done = run(budget_left, tmp_path)
    assert "rc=124" in done.stdout
    assert "not started: touch" in done.stdout
    assert not (tmp_path / "ran").exists()


def test_a_step_runs_with_time_left(tmp_path: Path) -> None:
    done = run(3600, tmp_path)
    assert "rc=0" in done.stdout
    assert (tmp_path / "ran").exists()


def test_no_timeout_reads_the_budget_unguarded() -> None:
    text = SCRIPT.read_text()
    assert not re.search(r'timeout[^\n]*"\$\(left\)"', text)
