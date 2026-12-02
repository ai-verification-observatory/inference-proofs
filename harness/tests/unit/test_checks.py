"""RFC-0018 §The six checks: states from synthetic stored records (CH-1 to CH-8)."""

import json
from pathlib import Path
from typing import Any

import pytest

from fixtures.board import (
    REJECT,
    RELEASE,
    RUNG,
    SYSTEM,
    Tree,
    controls,
    fidelity,
    fidelity_row,
    session,
    three_sessions,
    trace,
)
from iproofs.checks import CHECKS, CheckState, passed, row_checks, row_sessions


@pytest.fixture
def tree(tmp_path: Path) -> Tree:
    return Tree(tmp_path)


def checks(tree: Tree) -> dict[str, CheckState]:
    return row_checks(tree.root, RELEASE, tree.level, RUNG, SYSTEM)


def states(tree: Tree) -> dict[str, tuple[str, str | None]]:
    return {k: (v.state, v.cause) for k, v in checks(tree).items()}


def test_all_six_held(tree: Tree) -> None:
    three_sessions(tree)
    fidelity(tree, {SYSTEM: fidelity_row()})
    found = checks(tree)
    assert list(found) == list(CHECKS)
    assert {k: v.state for k, v in found.items()} == dict.fromkeys(CHECKS, "held")
    assert passed(found)


# ---------------------------------------------------------------- RUN and sessions (SE-3)


def test_run_missing_slot_is_not_run(tree: Tree) -> None:
    session(tree, 1, 1, control_doc=controls())
    session(tree, 2, 2)
    assert states(tree)["run"] == ("undecided", "not run")


def test_run_five_incomplete_runs_in_a_slot_fail(tree: Tree) -> None:
    three_sessions(tree, day=2)
    failure = {"exit_code": 1, "step": "prove", "message": "prove exited 1", "kind": "adapter",
               "last_lines": ["oom"], "at": "2026-12-01T00:00:00Z"}  # fmt: skip
    for k in range(4, 9):
        session(tree, 3, k, failure=failure)
    # slot 3 has a complete session (day 2) besides the five failures: RUN holds
    assert states(tree)["run"][0] == "held"
    tree2 = Tree(tree.root / "second")
    session(tree2, 1, 1, control_doc=controls())
    session(tree2, 2, 2)
    for k in range(4, 9):
        session(tree2, 3, k, failure=failure)
    assert states(tree2)["run"] == ("failed", None)
    sessions = row_sessions(tree2.root, RELEASE, tree2.level, RUNG, SYSTEM)
    assert [s.incomplete_tree()["exit_code"] for s in sessions.incomplete] == [1] * 5


def test_run_refusal_record_fails_the_slot_at_once(tree: Tree) -> None:
    """SE-5: one incomplete run with a refusal record makes RUN failed; a record naming a run
    that is not an incomplete run of its slot is refused."""
    failure = {"exit_code": 1, "step": "prove", "message": "prove exited 1", "kind": "adapter",
               "last_lines": ["AssertionError: no fit"], "at": "2026-12-01T00:00:00Z"}  # fmt: skip
    session(tree, 1, 1, failure=failure)
    assert states(tree)["run"] == ("undecided", "not run")
    run_id = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM).incomplete[0].run_id
    folder = tree.root / "results" / RELEASE / SYSTEM / "refusals"
    folder.mkdir(parents=True)
    at_pin = {"commit": "a" * 40}  # the sessions' upstream commit
    (folder / "slot-1.json").write_text(json.dumps({"run_id": run_id, "upstream": at_pin}))
    found = checks(tree)["run"]
    assert (found.state, found.cause) == ("failed", None)
    assert found.evidence[0] == f"results/{RELEASE}/{SYSTEM}/refusals/slot-1.json"
    (folder / "slot-1.json").write_text(json.dumps({"run_id": "another-run", "upstream": at_pin}))
    with pytest.raises(Exception, match="no incomplete run of slot 1"):
        checks(tree)


def test_a_refusal_at_another_upstream_commit_decides_nothing(tree: Tree) -> None:
    """SE-5 (amended 2026-11-15): a refusal record made at another upstream commit (SASH's at
    eb95bfa, whose run was never imported) is a record of that pin; the row at its own commit
    is decided by its own sessions."""
    three_sessions(tree)
    fidelity(tree, {SYSTEM: fidelity_row()})
    folder = tree.root / "results" / RELEASE / SYSTEM / "refusals"
    folder.mkdir(parents=True)
    record = {"run_id": "2026-11-11-sash-not-imported", "upstream": {"commit": "e" * 40}}
    (folder / "slot-1.json").write_text(json.dumps(record))
    assert states(tree)["run"] == ("held", None)
    (folder / "slot-1.json").write_text(json.dumps({"run_id": "x"}))
    with pytest.raises(Exception, match="names no upstream commit"):
        checks(tree)


def test_run_weakening_flag_fails(tree: Tree) -> None:
    three_sessions(tree, argv=["--unsound-skip-argmax"])
    fidelity(tree, {SYSTEM: fidelity_row()})
    assert states(tree)["run"] == ("failed", None)


def test_first_complete_session_by_start_time_counts(tree: Tree) -> None:
    """Slot 1 has an incomplete run, then two complete ones: the earlier complete one counts."""
    three_sessions(tree, day=3)
    session(tree, 1, 7, day=1, n=5, claimed=512, failure={"exit_code": 2, "message": "cap"})
    session(tree, 1, 8, day=2)
    sessions = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert sessions.counted[1].run_id.endswith("hosted-8")
    assert [s.run_id[-1] for s in sessions.incomplete] == ["7"]
    assert sessions.incomplete[0].incomplete_tree()["cause"] == "cap"


def test_other_level_digest_is_not_a_session(tree: Tree) -> None:
    three_sessions(tree, digest="sha256:" + "00" * 32)
    assert not row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM).all


def test_missing_request_makes_a_session_incomplete(tree: Tree) -> None:
    three_sessions(tree, groups=((100, 1), (110, 1), (120, 1), (130, 1)))
    sessions = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert not sessions.counted
    assert sessions.incomplete[0].cause == "4 of 5 requests have accepted proofs"


# ---------------------------------------------------------------- MODEL, PROMPT, REPLY


def test_void_trials_are_rerun_not_counted(tree: Tree) -> None:
    """C3 with one void and three refusals holds; with one void and two refusals it is not
    resolved (3 counted trials are needed, CH-1)."""
    three_sessions(tree, control_doc=controls(c3=("void", REJECT, REJECT, REJECT)))
    assert states(tree)["model"] == ("held", None)
    other = Tree(tree.root / "second")
    three_sessions(other, control_doc=controls(c3=("void", REJECT, REJECT)))
    assert states(other)["model"] == ("undecided", "not resolved")


def test_accepted_trial_needs_a_reproduction(tree: Tree) -> None:
    """CH-8: P1 accepted is `not reproduced` until results/<release>/<system>/reproductions/
    model.json exists, then `failed`."""
    three_sessions(tree, control_doc=controls(p1=(REJECT, "accepted", REJECT)))
    assert states(tree)["model"] == ("undecided", "not reproduced")
    record = tree.root / "results" / RELEASE / SYSTEM / "reproductions" / "model.json"
    record.parent.mkdir(parents=True)
    record.write_text(
        json.dumps({"accepted": True, "rung": RUNG, "upstream": {"commit": "a" * 40}})
    )
    found = checks(tree)["model"]
    assert (found.state, found.cause) == ("failed", None)
    assert f"results/{RELEASE}/{SYSTEM}/reproductions/model.json" in found.evidence


def test_unchanged_commitment_leaves_model_not_run(tree: Tree) -> None:
    """CH-2: W' committed to the honest commitment, so MODEL tested nothing."""
    three_sessions(tree, control_doc=controls(perturbed="honest", p1=("accepted",) * 3))
    assert states(tree)["model"] == ("undecided", "not run")


def test_prompt_control_absent_is_not_run(tree: Tree) -> None:
    three_sessions(tree, control_doc=controls(omit=("C2",)))
    assert states(tree)["prompt"] == ("undecided", "not run")


def test_reply_interior_position_must_be_the_seeded_one(tree: Tree) -> None:
    """CH-3: an interior trial at another index does not count."""
    three_sessions(tree, control_doc=controls(interior_index=5))
    assert states(tree)["reply"] == ("undecided", "not run")


def test_reply_last_position_accepted_is_not_reproduced(tree: Tree) -> None:
    three_sessions(tree, control_doc=controls(last=(REJECT, REJECT, "accepted")))
    assert states(tree)["reply"] == ("undecided", "not reproduced")


def test_reply_short_coverage_fails(tree: Tree) -> None:
    """RFC-0017 INV-REQ-2: a request whose proofs claim 511 of 512 reply tokens."""
    three_sessions(tree, claimed=511)
    assert states(tree)["reply"] == ("failed", None)


# ---------------------------------------------------------------- NO WEIGHT FILE (CH-4)


def test_trace_naming_a_model_file_fails(tree: Tree) -> None:
    three_sessions(tree, traces=trace(opened=["/models/model.gguf"]))
    assert states(tree)["no_weight_file"] == ("failed", None)


@pytest.mark.parametrize(
    ("doc", "cause"),
    [(trace(tool=None), "not run"), (trace(gpu=True), "not resolved"),
     (trace(present=True), "not resolved")],
    ids=["tool", "gpu", "files"],
)  # fmt: skip
def test_trace_conditions_unmet(tree: Tree, doc: dict[str, object], cause: str) -> None:
    """CH-4: no trace tool is `not run`; a traced verify with a GPU or a model file in reach ran
    and decided nothing, `not resolved`."""
    three_sessions(tree, traces=doc)
    assert states(tree)["no_weight_file"] == ("undecided", cause)


def test_missing_trace_is_not_run(tree: Tree) -> None:
    paths = three_sessions(tree)
    (paths[1] / "verify-trace" / "req-3.json").unlink()
    assert states(tree)["no_weight_file"] == ("undecided", "not run")


# ---------------------------------------------------------------- FIDELITY and CH-5


def test_fidelity_from_the_rung_file(tree: Tree) -> None:
    three_sessions(tree)
    assert states(tree)["fidelity"] == ("undecided", "not run")
    fidelity(tree, {SYSTEM: fidelity_row("failed")})
    assert states(tree)["fidelity"] == ("failed", None)
    fidelity(tree, {SYSTEM: fidelity_row("undecided", "not resolved")}, bar=False)
    assert states(tree)["fidelity"] == ("undecided", "not resolved")


def test_system_limit_from_the_level_file(tree: Tree) -> None:
    """CH-5: a limit recorded under systems.<id>.limits.<check> makes the check undecided,
    `system limit`, with the publisher's sentence; the row cannot pass."""
    three_sessions(tree)
    fidelity(tree, {SYSTEM: fidelity_row()})
    systems = tree.level["systems"]
    assert isinstance(systems, dict)
    systems[SYSTEM]["limits"] = {"prompt": {"words": "the verifier takes no prompt",
                                            "source": "https://example.org/x"}}  # fmt: skip
    found = checks(tree)
    assert (found["prompt"].state, found["prompt"].cause) == ("undecided", "system limit")
    assert found["prompt"].note == "the verifier takes no prompt"
    assert not passed(found)


def test_error_trials_do_not_count(tree: Tree) -> None:
    """CH-1: an `error` trial decided nothing, like a void one."""
    three_sessions(tree, control_doc=controls(c2=("error", REJECT, REJECT)))
    assert states(tree)["prompt"] == ("undecided", "not resolved")


def test_c1_trial_without_a_position_counts_nowhere(tree: Tree) -> None:
    doc = controls()
    for c in doc["controls"]:  # type: ignore[attr-defined]
        if c["id"] == "C1":
            for t in c["trials"]:
                t["detail"].pop("position")
    three_sessions(tree, control_doc=doc)
    assert states(tree)["reply"] == ("undecided", "not run")


def test_failed_open_of_a_model_file_is_not_an_open(tree: Tree) -> None:
    """A model file whose open failed (`ok` false: removed before verify) read nothing."""
    three_sessions(tree, traces=trace(failed=["/models/model.gguf"]))
    assert states(tree)["no_weight_file"] == ("held", None)


def p1_failed(tree: Tree, line: str) -> None:
    doc = controls(p1=("prover_failed",) * 3)
    for c in doc["controls"]:  # type: ignore[attr-defined]
        if c["id"] == "P1":
            for t in c["trials"]:
                t["raw_last_line"] = line
    three_sessions(tree, control_doc=doc)


def test_p1_failed_prove_counts_only_a_declared_refusal(tree: Tree) -> None:
    """CH-1a: a P1 `prover_failed` is a refusal only when its line names a stop the system's
    system.yaml lists under p1_refusals; a layout guard or a bare exit decides nothing."""
    system = tree.root / "systems" / SYSTEM
    system.mkdir(parents=True, exist_ok=True)
    (system / "system.yaml").write_text('p1_refusals: {stops: ["hc-own-node"], source: "x"}\n')
    p1_failed(tree, "adapter: prove exited 1: last line 'p258 end 1 hc-own-node'")
    assert states(tree)["model"] == ("held", None)
    lines = (
        "adapter: prove exited 1",
        "adapter: prove exited 1: last line 'p258 end 1 cp-weights-files'",
        "adapter: prove exited 1: FileNotFoundError: [Errno 2] x",
    )
    for k, line in enumerate(lines):
        other = Tree(tree.root / f"other-{k}")
        (other.root / "systems" / SYSTEM).mkdir(parents=True, exist_ok=True)
        (other.root / "systems" / SYSTEM / "system.yaml").write_text(
            (system / "system.yaml").read_text()
        )
        p1_failed(other, line)
        model = checks(other)["model"]
        assert model.state == "undecided", line
        assert model.note == "P1: no counted trial stored", line


def control_run(tree: Tree, *, adapter: str | None = None) -> Path:
    """A complete control run of slot 1 (CH-1b): run.json control true, P1 refused 3 of 3."""
    path = session(tree, 1, 4, control_doc=controls(omit=("C1", "C2", "C3")))
    run = json.loads((path / "run.json").read_text())
    (path / "run.json").write_text(json.dumps({**run, "control": True}))
    if adapter is not None:
        manifest = json.loads((path / "manifest.json").read_text())
        manifest["system"]["adapter_commit"] = adapter
        (path / "manifest.json").write_text(json.dumps(manifest))
    return path


def test_p1_from_a_control_run_at_the_rows_pin(tree: Tree) -> None:
    """CH-1b: MODEL takes P1 from a complete control run at the counted sessions' pin; one at
    another pin decides nothing; a control run is never a session."""
    three_sessions(tree, control_doc=controls(omit=("P1",)))
    assert states(tree)["model"] == ("undecided", "not run")
    control_run(tree)
    assert states(tree)["model"] == ("held", None)
    assert states(tree)["run"] == ("held", None)  # still three sessions, none incomplete
    other = Tree(tree.root / "second")
    three_sessions(other, control_doc=controls(omit=("P1",)))
    control_run(other, adapter="b" * 40)
    assert states(other)["model"] == ("undecided", "not run")


def reverify(run_dir: Path, *, digest: str = "sha256:" + "ab" * 32) -> None:
    """A reverify/ of every proof of `run_dir`, accepted, traced with no GPU (CH-4a); the
    session's manifest records each proof's sha256 as `sha256:abab...`."""
    run = json.loads((run_dir / "run.json").read_text())
    manifest = json.loads((run_dir / "manifest.json").read_text())
    shape = manifest["proofs"][0]
    manifest["proofs"] = [{**shape, "proof_id": p["proof_id"], "digest": "sha256:" + "ab" * 32}
                          for p in run["proofs"]]  # fmt: skip
    (run_dir / "manifest.json").write_text(json.dumps(manifest))
    (run_dir / "reverify" / "verify-trace").mkdir(parents=True)
    rows = []
    for p in run["proofs"]:
        name = f"reverify/verify-trace/{p['proof_id']}.json"
        (run_dir / name).write_text(json.dumps(trace()))
        rows.append({"proof_id": p["proof_id"], "verdict": "accept", "trace": name,
                     "proof_digest": digest})  # fmt: skip
    doc = {"schema": "reverify/1", "run_id": run["run_id"],
           "image": {"ref": manifest["system"]["image"]["ref"]}, "proofs": rows}  # fmt: skip
    (run_dir / "reverify" / "reverify.json").write_text(json.dumps(doc))


def test_a_reverify_on_a_gpu_less_host_stands_for_the_sessions_verdicts(tree: Tree) -> None:
    """CH-4a: every verdict traced with a GPU visible holds once a re-verify of the same run
    (same proof bytes by sha256) traced each proof with none; one of other bytes counts not."""
    runs = three_sessions(tree, traces=trace(gpu=True))
    assert states(tree)["no_weight_file"] == ("undecided", "not resolved")
    for run_dir in runs[:2]:
        reverify(run_dir)
    reverify(runs[2], digest="sha256:" + "0" * 64)
    assert states(tree)["no_weight_file"] == ("undecided", "not resolved")
    other = Tree(tree.root / "second")
    for run_dir in three_sessions(other, traces=trace(gpu=True)):
        reverify(run_dir)
    assert states(other)["no_weight_file"] == ("held", None)


def test_a_gpu_host_session_without_kept_proofs_gives_its_slot_to_a_later_one(tree: Tree) -> None:
    """SE-3a: slot 1's session verified with a GPU visible and was never re-verified; the first
    later complete session of slot 1 at the same pin whose verdicts meet CH-4 counts instead, and
    the replaced one is listed. At another adapter commit it does not replace it."""
    first = session(tree, 1, 1, traces=trace(gpu=True))
    session(tree, 2, 2)
    session(tree, 3, 3)
    later = session(tree, 1, 4)
    assert states(tree)["no_weight_file"] == ("held", None)
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert rows.counted[1].path.endswith(later.name)
    assert [(a.path.split("/")[-1], b.path.split("/")[-1]) for a, b, _ in rows.replaced] == [
        (first.name, later.name)
    ]
    other = Tree(tree.root / "second")
    session(other, 1, 1, traces=trace(gpu=True))
    session(other, 2, 2)
    session(other, 3, 3)
    moved = session(other, 1, 4)
    manifest = json.loads((moved / "manifest.json").read_text())
    manifest["system"]["adapter_commit"] = "b" * 40
    (moved / "manifest.json").write_text(json.dumps(manifest))
    assert states(other)["no_weight_file"] == ("undecided", "not resolved")
    assert row_sessions(other.root, RELEASE, other.level, RUNG, SYSTEM).replaced == []


# ---------------------------------------------------------------- eligibility (SE-3b, RFC-0014)


def failed_self_test(m: dict[str, object]) -> None:
    failed = [{"name": "ST-SAMPLER", "passed": False}, {"name": "ST-JITTER", "passed": False}]
    m["self_test"] = {"passed": False, "checks": failed}


EARLIER_IMAGE = "ghcr.io/example/prover@sha256:" + "e" * 64


def at_earlier_image(m: dict[str, Any]) -> None:
    m["system"]["image"] = {**m["system"]["image"], "ref": EARLIER_IMAGE}


def test_sessions_at_an_earlier_pin_are_archived(tree: Tree) -> None:
    """SE-3 at the pin: the row runs the image of its latest session. Three complete sessions
    and five failed runs of slot 3 made with an earlier image, then two complete sessions with
    the next: the later two count, slot 3 has none (RUN not run, the five failures are no
    attempts at this pin), and the eight earlier runs are archived."""
    failure = {"exit_code": 1, "step": "prove", "message": "prove exited 1", "kind": "adapter",
               "last_lines": ["oom"], "at": "2026-12-01T00:00:00Z"}  # fmt: skip
    earlier = three_sessions(tree, manifest_edit=at_earlier_image)
    earlier += [session(tree, 3, k, failure=failure, manifest_edit=at_earlier_image)
                for k in range(4, 9)]  # fmt: skip
    later = [session(tree, 1, 1, day=2, control_doc=controls()), session(tree, 2, 2, day=2)]
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert {k: s.path.split("/")[-1] for k, s in rows.counted.items()} == {
        1: later[0].name, 2: later[1].name}  # fmt: skip
    assert rows.incomplete == []
    assert sorted(s.path.split("/")[-1] for s in rows.archived) == sorted(p.name for p in earlier)
    assert states(tree)["run"] == ("undecided", "not run")
    session(tree, 3, 3, day=2)
    assert states(tree)["run"] == ("held", None)


def test_sessions_at_the_pin_all_count(tree: Tree) -> None:
    """One image throughout: nothing is archived and the earliest complete run of each slot
    counts."""
    first = three_sessions(tree)
    session(tree, 2, 4, day=2)
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert [s.path.split("/")[-1] for s in rows.counted_in_order()] == [p.name for p in first]
    assert rows.archived == []


def test_an_ineligible_session_never_counts_or_replaces(tree: Tree) -> None:
    """SE-3b: SASH's case. Slot 2's first session verified with a GPU visible and kept no proofs;
    the later session that met CH-4 failed the host's self-test, so RFC-0014 keeps it out of the
    release: it does not replace the first (SE-3a), the first counts and Verify without weights
    is undecided; the ineligible one is listed with its reason."""
    session(tree, 1, 1, control_doc=controls())
    first = session(tree, 2, 2, traces=trace(gpu=True))
    session(tree, 3, 3)
    later = session(tree, 2, 4, manifest_edit=failed_self_test)
    fidelity(tree, {SYSTEM: fidelity_row()})
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert rows.counted[2].path.endswith(first.name)
    assert rows.replaced == []
    assert [(s.path.split("/")[-1], r) for s, r in rows.ineligible] == [
        (later.name, ("self_test_failed",))
    ]
    found = states(tree)
    assert found["no_weight_file"] == ("undecided", "not resolved")
    assert not passed(checks(tree))


def test_ineligible_runs_are_no_attempts(tree: Tree) -> None:
    """SE-3b: five runs of slot 3 kept out by RFC-0014 neither count nor fail RUN; RUN waits for
    an eligible session. A first eligible session counts in place of an earlier ineligible one."""
    session(tree, 1, 1, control_doc=controls())
    session(tree, 2, 2)
    for k in range(4, 9):
        session(tree, 3, k, manifest_edit=failed_self_test)
    assert states(tree)["run"] == ("undecided", "not run")
    good = session(tree, 3, 9)
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert rows.counted[3].path.endswith(good.name)
    assert states(tree)["run"] == ("held", None)


@pytest.mark.parametrize(
    ("edit", "reason"),
    [
        (lambda m: m.update(release="v0.1"), "other_release"),
        (lambda m: m["harness"].update(git_commit="abc123"), "manifest_invalid"),
        (lambda m: m["harness"].update(git_dirty=True), "harness_dirty"),
        (lambda m: m["system"].update(adapter_dirty=True), "adapter_dirty"),
        (lambda m: m["system"].update(claim_digest="sha256:" + "d" * 64), "claim_card_not_listed"),
    ],
)
def test_each_eligibility_reason_keeps_a_session_out(tree: Tree, edit: object, reason: str) -> None:
    """RFC-0014 §Eligibility: each reason code alone keeps a complete session from counting."""
    session(tree, 1, 1, control_doc=controls(), manifest_edit=edit)  # type: ignore[arg-type]
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert rows.counted == {}
    assert [r for _, r in rows.ineligible] == [(reason,)]


def test_a_claim_card_edited_after_the_run_is_not_the_one_in_force(tree: Tree) -> None:
    """RFC-0014: with no release record, the card a session names must be the repository's card
    by digest; an edit after the run keeps every session out (a frozen release lists one)."""
    three_sessions(tree)
    card = tree.root / "systems" / SYSTEM / "claim.yaml"
    card.write_text(card.read_text() + "relation: edited\n")
    rows = row_sessions(tree.root, RELEASE, tree.level, RUNG, SYSTEM)
    assert rows.counted == {}
    assert {r for _, r in rows.ineligible} == {("claim_card_not_listed",)}


FAILED_ANSWER = ("adapter: prove exited 1: flashprove: cp_prove exited 0, last line "
                 "'p258 end 0'; failed [0], unanswered [] | log: p258 end 0")  # fmt: skip
DECLARES_FAILED_ANSWER = (
    "p1_refusals:\n"
    "  stops: [hc-own-node]\n"
    "  source: x\n"
    "  failed_answer:\n"
    "    match: \"cp_prove exited 0, last line 'p258 end 0'; failed "
    '\\\\[(?P<requests>\\\\d+(, \\\\d+)*)\\\\], unanswered \\\\[\\\\]"\n'
    "    source: x\n"
)


def declare(tree: Tree, text: str) -> None:
    (tree.root / "systems" / SYSTEM).mkdir(parents=True, exist_ok=True)
    (tree.root / "systems" / SYSTEM / "system.yaml").write_text(text)


def test_p1_failed_answer_with_the_honest_twin_accepted_is_refused(tree: Tree) -> None:
    """CH-1a (owner, 2026-11-13): a prove that exits 0 and answers the request "failed", as the
    system declares, counts as refused when the same run's honest proof of it was accepted."""
    declare(tree, DECLARES_FAILED_ANSWER)
    p1_failed(tree, FAILED_ANSWER)
    assert states(tree)["model"] == ("held", None)
    # CH-1c: the prover refused by making no proof, so no verifier saw one; the page says which
    p1 = next(t for t in checks(tree)["model"].trials if t["control"] == "P1")
    assert (p1["trials"], p1["refused"], p1["no_proof"]) == (3, 3, 3)


def test_p1_failed_answer_without_an_accepted_twin_decides_nothing(tree: Tree) -> None:
    declare(tree, DECLARES_FAILED_ANSWER)
    p1_failed(tree, FAILED_ANSWER.replace("failed [0]", "failed [9]"))  # request 9 never proved
    model = checks(tree)["model"]
    assert model.state == "undecided"
    assert model.note == "P1: no counted trial stored"


def test_p1_failed_answer_on_a_system_that_does_not_declare_it_decides_nothing(
    tree: Tree,
) -> None:
    declare(tree, 'p1_refusals: {stops: ["hc-own-node"], source: "x"}\n')
    p1_failed(tree, FAILED_ANSWER)
    model = checks(tree)["model"]
    assert model.state == "undecided"
    assert model.note == "P1: no counted trial stored"


def test_what_ran_counts_distinct_inputs(tree: Tree) -> None:
    """CH-1c: the first and last C1 positions, C3 and P1 repeat one changed input three times;
    the seeded interior positions send three; a void trial is not counted. (The fixture's C2
    changes position 3 in every trial, so it sends one input too.)"""
    three_sessions(tree, control_doc=controls(c3=("void", REJECT, REJECT, REJECT)))
    found = checks(tree)
    ran = {(t["control"], t["position"]): (t["trials"], t["refused"], t["inputs"])
           for k in ("model", "prompt", "reply") for t in found[k].trials}  # fmt: skip
    assert {t["no_proof"] for k in ("model", "prompt", "reply") for t in found[k].trials} == {0}
    assert ran == {
        ("P1", None): (3, 3, 1), ("C3", None): (3, 3, 1), ("C2", None): (3, 3, 1),
        ("C1", "first"): (3, 3, 1), ("C1", "last"): (3, 3, 1), ("C1", "interior"): (3, 3, 3),
    }  # fmt: skip
    assert "trials" not in found["run"].tree()
