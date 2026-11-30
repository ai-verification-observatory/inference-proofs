"""docs/runbooks/proof-build.sh's own helpers: meta.jsonl lines stay JSON whatever a value
holds, and the background copier is stopped only once a copy in flight has finished, so it
never races the last copy."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from iproofs.proof_build import read_meta

SCRIPT = Path(__file__).resolve().parents[3] / "docs/runbooks/proof-build.sh"

pytestmark = pytest.mark.skipif(
    shutil.which("bash") is None or shutil.which("python3") is None, reason="needs bash, python3"
)


def helpers() -> str:
    text = SCRIPT.read_text()
    found = [re.search(rf"^{name}\(\) \{{\n.*?^\}}$", text, re.M | re.S)
             for name in ("meta", "every")]  # fmt: skip
    stop = re.search(r"^stop_copier\(\) \{.*\}$", text, re.M)
    assert all(found)
    assert stop
    return "\n".join([*(m.group(0) for m in found if m), stop.group(0)])


def bash(script: str, out: Path) -> None:
    subprocess.run(["bash", "-c", f'OUT="{out}"\n{helpers()}\n{script}'], check=True, timeout=30)


def test_meta_lines_are_json_whatever_the_values(tmp_path: Path) -> None:
    image = 'ghcr.io/x@sha256:ab", "exit_code": 0, "x": "\\'
    bash(
        f"IMAGE='{image}'\n"
        'meta "image=$IMAGE" "timeout_s:=25200" "argv[]=timeout" "argv[]=a b" "mode=check"\n'
        'meta "exit_code:=124" "seconds:=7"',
        tmp_path,
    )
    lines = [json.loads(x) for x in (tmp_path / "meta.jsonl").read_text().splitlines()]
    assert lines[0] == {"image": image, "timeout_s": 25200, "argv": ["timeout", "a b"],
                        "mode": "check"}  # fmt: skip
    merged = read_meta(tmp_path)
    assert (merged["exit_code"], merged["seconds"], merged["image"]) == (124, 7, image)


def test_stopping_the_copier_waits_for_a_copy_in_flight(tmp_path: Path) -> None:
    done = tmp_path / "copied"
    bash(
        f"every 0.1 sh -c 'sleep 1; touch \"{done}\"' &\ncopier=$!\nsleep 0.4\nstop_copier\n"
        f'test -e "{done}"',
        tmp_path,
    )
