"""H-14: the fidelity command copies /io/commands.jsonl only as a regular file of /io, so a
link planted by the image cannot make the harness copy a host file into the results."""

import os
from pathlib import Path

import pytest

from iproofs.commands.fidelity import _collect
from iproofs.errors import IProofsError


def test_a_regular_command_log_is_copied(tmp_path: Path) -> None:
    io, out = tmp_path / "io", tmp_path / "out"
    io.mkdir()
    (io / "commands.jsonl").write_text('{"argv": ["vllm", "serve"]}\n')
    _collect(io, out, "-controls")
    assert (out / "commands-controls.jsonl").read_text() == '{"argv": ["vllm", "serve"]}\n'


def test_a_linked_command_log_is_refused(tmp_path: Path) -> None:
    io, out = tmp_path / "io", tmp_path / "out"
    io.mkdir()
    secret = tmp_path / "host-file"
    secret.write_text("not the image's\n")
    os.symlink(secret, io / "commands.jsonl")
    with pytest.raises(IProofsError, match="not a regular file"):
        _collect(io, out)
    assert not (out / "commands.jsonl").exists()
