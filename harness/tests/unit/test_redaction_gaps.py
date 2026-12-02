"""Secrets and host identifiers the redactor used to miss: a private key's body, a JSON-quoted
token, newer token prefixes, upper-case GPU UUIDs, values escaped by JSON serialisation, a
secret's environment name in lower case, and adapter text the runner wrote unredacted."""

import dataclasses
import io
import json
from pathlib import Path

from iproofs.adapter import InProcessRunner, StepResult, image_environment
from iproofs.log import JsonlLogger
from iproofs.log.redact import Redactor
from iproofs.runner import JobSpec, Runner
from iproofs.schema import SchemaRegistry

ROOT = Path(__file__).resolve().parents[3]
REGISTRY = SchemaRegistry.from_tree(ROOT / "schema")
FAKE = ROOT / "systems/fake"
UPSTREAM = {
    "IPROOFS_FAKE_UPSTREAM": "64168df9fd0706dfd955b6795fa6f535872dff78",
    "IPROOFS_FAKE_DELAY_S": "0.02",
}
# every secret is built here, so gate G9 does not read this file as holding one
KEY_BODY = "MIIEowIBAAKCAQEA0123456789abcdefABCDEF"
PEM = "\n".join(["-----BEGIN RSA " + "PRIVATE KEY-----", KEY_BODY, "QUJDREVGR0hJSktMTU5PUA==",
                 "-----END RSA " + "PRIVATE KEY-----"])  # fmt: skip
JWT = "eyJhbGciOiJIUzI1NiJ9" + ".eyJzdWIiOiIxMjM0NTY3ODkwIn0" + ".c2lnbmF0dXJlLXZhbHVl"
PAT = "github" + "_pat_" + "11ABCDEFG0" + "a1B2c3D4e5F6g7H8i9J0k1"
ASIA = "AS" + "IA" + "ABCDEFGHIJKLMNOP"
UUID = "GP" + "U-" + "1A2B3C4D-5E6F-7A8B-9C0D-1E2F3A4B5C6D"


def r(**kw: object) -> Redactor:
    base: dict[str, object] = {"env": {}, "hostname": "box", "home": "/nowhere"}
    return Redactor.from_host(**{**base, **kw})  # type: ignore[arg-type]


def test_private_key_body_is_removed() -> None:
    out = r()(f"before\n{PEM}\nafter")
    assert KEY_BODY not in out
    assert out == "before\n<redacted:private_key>\nafter"


def test_key_cut_short_loses_its_body_too() -> None:
    out = r()("\n".join(PEM.splitlines()[:2]))
    assert KEY_BODY not in out


def test_json_quoted_token_is_removed() -> None:
    out = r()(json.dumps({"token": JWT}))
    assert "eyJ" not in out
    assert "c2lnbmF0dXJl" not in out


def test_newer_token_shapes_are_removed() -> None:
    out = r()(f"{PAT} {ASIA} {UUID}")
    assert PAT not in out
    assert ASIA not in out
    assert UUID not in out


def test_logger_redacts_values_before_serialising() -> None:
    secret = 'pa"ss\nword-0123'  # JSON escapes its quote and newline
    stream = io.StringIO()
    redact = r(env={"DB_PASSWORD": secret}, hostname="job")  # a host named like a key
    JsonlLogger(stream, redactor=redact).log("policy.warning", job="run-1", detail=secret)
    record = json.loads(stream.getvalue())
    assert record["detail"] == "<redacted:env_secret>"
    assert record["job"] == "run-1"  # the key survives a host name that equals it


def test_secret_names_in_any_case_stay_out_of_the_adapter() -> None:
    environ = "\0".join(["PATH=/usr/bin", "hf_token=x", "api_key=y", "Cookie_Jar=z",
                         "GOOGLE_APPLICATION_CREDENTIALS=/k.json", "HTTP_AUTH=u",
                         "BEARER=t"])  # fmt: skip
    assert image_environment(environ) == {"PATH": "/usr/bin"}


class SaysSecrets:
    """The fake adapter, with a host's GPU UUID in its prove warnings and verify line."""

    def __init__(self) -> None:
        self.inner = InProcessRunner(FAKE / "entrypoint", REGISTRY, env=UPSTREAM)

    def run(self, image: str, subcommand: str, io_dir: Path, **kw: object) -> StepResult:
        result = self.inner.run(image, subcommand, io_dir, **kw)  # type: ignore[arg-type]
        if result.out is None:
            return result
        if subcommand == "prove":
            out = dataclasses.replace(result.out, warnings=(f"ran on {UUID}",))
        elif subcommand == "verify":
            out = dataclasses.replace(result.out, raw_last_line=f"ok on {UUID}")
        else:
            return result
        return dataclasses.replace(result, out=out)


def test_adapter_text_in_the_run_record_is_redacted(tmp_path: Path) -> None:
    spec = JobSpec(system="fake", workload="fake-tiny-ci", workload_version=1, profile="ci-cpu",
                   repetition=1, control_suite=False, results_root=str(tmp_path),
                   release="v0.1")  # fmt: skip
    runner = Runner(SaysSecrets(), root=ROOT, registry=REGISTRY,
                    image="local/in-process@sha256:" + "0" * 64)  # fmt: skip
    run_dir = runner.run(spec)
    assert json.loads((run_dir / "run.json").read_text())["status"] == "completed"
    written = [run_dir / "run.json", run_dir / "manifest.json",
               *sorted((run_dir / "verifier").iterdir())]  # fmt: skip
    assert all(UUID not in p.read_text() for p in written)
    assert (
        "prove: ran on <redacted:gpu_uuid>"
        in json.loads((run_dir / "run.json").read_text())["warnings"]
    )
