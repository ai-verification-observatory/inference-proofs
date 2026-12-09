"""`iproofs validate`: the tree gates G2, G3, G4 and G5 of RFC-0013."""

import fnmatch
import json
import os
import re
import shlex
import subprocess
from collections.abc import Callable, Iterable, Mapping
from dataclasses import replace
from functools import lru_cache, partial
from pathlib import Path

from iproofs.errors import ErrorKind, IProofsError
from iproofs.glyph import PROPERTIES_SCHEMA, not_read_rows, properties_problems
from iproofs.log.patterns import IPV4_ALLOWED, PATTERNS, is_ipv6
from iproofs.model import ClaimRef
from iproofs.plan import load_plan_file, measured_calls, plan_problems
from iproofs.schema import SchemaRegistry, check_examples, load_document, parse_tree
from iproofs.serialize import check_format
from iproofs.trials import TRIAL_GLOB
from iproofs.trials import problems as trial_problems
from iproofs.validate import (
    Finding,
    check_claim,
    check_controls_summary,
    check_derived,
    check_index_derived,
    check_run_claim,
    cost,
    precision,
)
from iproofs.validate.memo import Memo

# RFC-0013 §G2 inputs: documents that name a schema
G2_GLOBS = (
    "systems/*/claim.yaml",
    "systems/*/claims/*.yaml",
    "systems/*/system.yaml",
    "systems/*/controls.yaml",
    "systems/*/properties.yaml",
    "systems/*/plan.yaml",  # reference/<release>-plan.yaml is matched by reference/*.yaml
    "workloads/**/*.yaml",
    "reference/*.yaml",
    "levels/*.yaml",
    "levels/*.json",
    "releases/*/board.json",
    "results/**/fidelity.json",
    "results/**/fidelity/*/fidelity-run.json",
    "results/**/fidelity/*/fidelity-run-*.json",
    "results/**/reverify/reverify.json",
    "results/**/controls-seed.json",
    "results/**/controls-parts/**/*.json",
    "results/**/teacher-forced/*/teacher-forced.json",
    "results/**/teacher-forced/*/teacher-forced-*.json",
    "results/**/teacher-forced/*/run-*.json",
    "results/**/proof-build/*/proof-build.json",
    "results/**/verify-trace/*.json",
    "results/**/refusals/slot-*.json",
    "releases/*/release.yaml",
    "releases/*/index.json",
    "results/**/run.json",
    "results/**/manifest.json",
    "results/**/controls.json",
    "results/**/_controls/*/perturbed.json",
    "results/**/_trials/*/trial.json",
    "results/**/_setups/*/setup.json",
    "web/content/facts.json",
)
_DOCUMENT_PATH = re.compile(
    "|".join(
        fnmatch.translate(os.path.normcase(pattern))
        for glob in G2_GLOBS
        for pattern in dict.fromkeys((glob, glob.replace("**/", "")))
    )
)
# Level files as a record named them (STANDARD.md §3.1): checked by their digest when a record's
# constants are read (iproofs.level), never against today's schema.
ARCHIVED = ("levels/archive/",)
# Known-bad gate fixtures: checked by their own tests, never by the tree scan.
EXCLUDED = ("harness/tests/fixtures/gates/",)
MAX_FILE_BYTES = 5 * 1024 * 1024  # SIZE-1 (a limit, not a measurement)
MAX_RUN_BYTES = 10 * 1024 * 1024


def _git(root: Path, *args: str) -> list[str]:
    """The NUL-separated records of a git command run with `-z`: paths come back as their
    bytes, never C-quoted, so a name with a non-ASCII byte, a tab or a quote is still found."""
    try:
        out = subprocess.run(
            ["git", "-c", "core.quotePath=false", "-C", str(root), *args],
            capture_output=True,
            check=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError) as e:
        raise IProofsError(ErrorKind.ENVIRONMENT, f"git {' '.join(args)} failed in {root}") from e
    return [os.fsdecode(record) for record in out.split(b"\0") if record]


def tracked_files(root: Path, *, fixtures: bool = False) -> list[str]:
    """Committed and staged files, excluding the known-bad gate fixtures unless asked."""
    files = _git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    return sorted(
        f for f in files if (fixtures or not f.startswith(EXCLUDED)) and (root / f).is_file()
    )


def documents(root: Path, files: Iterable[str]) -> list[str]:
    return sorted(f for f in files if _DOCUMENT_PATH.match(os.path.normcase(f))
                  and not f.startswith(ARCHIVED))  # fmt: skip


# ---------------------------------------------------------------- G2


def _schema_problems(path: Path, registry: SchemaRegistry, data: bytes) -> list[str]:
    """The SCHEMA messages of one document, without its path: a function of its bytes, its
    file type and the schema tree."""
    try:
        load_document(path, registry, data)
    except IProofsError as e:
        return [line.split(": ", 1)[1] if ": " in line else line for line in e.message.splitlines()]
    return []


def g2_schema(
    root: Path, files: list[str], registry: SchemaRegistry, memo: Memo | None = None
) -> list[Finding]:
    found = []
    for rel in documents(root, files):
        path = root / rel
        if (rel.startswith("systems/") and rel.endswith(("claim.yaml",))) or "/claims/" in rel:
            found += check_claim(path, root, registry)
            continue
        data = path.read_bytes()
        check = partial(_schema_problems, path, registry, data)
        problems = memo.check(f"G2{path.suffix}", data, check) if memo else check()
        found += [Finding("G2", rel, "SCHEMA", m, ErrorKind.CONFIG) for m in problems]
    for problem in check_examples(root / "schema", registry):
        found.append(Finding("G2", "schema", "EXAMPLE", problem.splitlines()[0], ErrorKind.CONFIG))
    return found


def g2_xref(root: Path, files: list[str], registry: SchemaRegistry | None = None) -> list[Finding]:
    """XREF-1, XREF-2 and XREF-4: runs name known workloads, systems and profiles, and agree
    with their manifests; manifests name an existing claim card (CLAIM-REF); releases name
    existing runs and reference files."""
    profiles = lru_cache(maxsize=256)(partial(_profile_known, root))
    claims = (
        lru_cache(maxsize=256)(partial(check_run_claim, root=root, registry=registry, where=""))
        if registry is not None
        else None
    )
    found = []
    for rel in documents(root, files):
        doc = parse_tree(root / rel)
        schema = doc.get("schema")
        if schema == "manifest/1":
            found += _manifest_xref(root, rel, doc, claims)
        if schema == "run/1":
            wl = doc["workload"]
            assert isinstance(wl, Mapping)
            if not (root / "workloads" / f"{wl['id']}.yaml").is_file():
                found.append(
                    Finding(
                        "G2",
                        rel,
                        "XREF-1",
                        f"unknown workload {wl['id']}",
                        ErrorKind.CONFIG,
                        "/workload/id",
                    )
                )
            if not (root / "systems" / str(doc["system"]) / "system.yaml").is_file():
                found.append(
                    Finding(
                        "G2",
                        rel,
                        "XREF-1",
                        f"unknown system {doc['system']}",
                        ErrorKind.CONFIG,
                        "/system",
                    )
                )
            if not profiles(str(doc["release"]), str(doc["profile"])):
                found.append(
                    Finding(
                        "G2",
                        rel,
                        "XREF-1",
                        f"unknown profile {doc['profile']}",
                        ErrorKind.CONFIG,
                        "/profile",
                    )
                )
        elif schema == "release/1":
            found += _release_xref(root, rel, doc)
    return found


# XREF-2: what a run.json and its sibling manifest.json both record, and must record alike:
# (run.json pointer, manifest.json pointer)
_RUN_MANIFEST = (
    ("/run_id", "/run_id"),
    ("/control", "/control"),
    ("/release", "/release"),
    ("/system", "/system/name"),
    ("/workload/id", "/workload/id"),
    ("/workload/version", "/workload/version"),
    ("/profile", "/profile/prover"),
)


def _at_pointer(doc: object, pointer: str) -> object:
    for key in pointer.strip("/").split("/"):
        doc = doc.get(key) if isinstance(doc, Mapping) else None
    return doc


def _manifest_xref(
    root: Path,
    rel: str,
    manifest: Mapping[str, object],
    claims: Callable[[ClaimRef], list[Finding]] | None,
) -> list[Finding]:
    """XREF-2 (RFC-0013): a manifest and the run.json beside it describe the same run, so the
    policy gate (G6) and a release read one control flag, one system and one image; run.json
    records no image digest of its own, so the image is the manifest's alone. CLAIM-REF: the
    claim card the manifest names exists at that or a later version."""
    found: list[Finding] = []
    run_file = root / rel.rsplit("/", 1)[0] / "run.json"
    try:
        run = parse_tree(run_file) if run_file.is_file() else None
    except IProofsError:
        return found  # G2 SCHEMA reports a run.json that does not parse
    if run is not None:
        for in_run, in_manifest in _RUN_MANIFEST:
            a, b = _at_pointer(run, in_run), _at_pointer(manifest, in_manifest)
            if a != b:
                found.append(
                    Finding(
                        "G2",
                        rel,
                        "XREF-2",
                        f"{in_manifest} is {b!r}, run.json {in_run} is {a!r}",
                        ErrorKind.INTEGRITY,
                        in_manifest,
                    )
                )
    else:
        found.append(Finding("G2", rel, "XREF-2", "no run.json beside it", ErrorKind.INTEGRITY))
    claim = manifest.get("claim")
    if claims is not None and isinstance(claim, Mapping):
        ref = ClaimRef(
            system=str(claim.get("system")),
            configuration=str(claim.get("configuration")),
            card_version=int(str(claim.get("card_version"))),
        )
        found += [replace(f, path=rel) for f in claims(ref)]
    return found


def _profile_known(root: Path, release: str, profile: str) -> bool:
    for name in (release, "ci"):
        path = root / "reference" / f"{name}.yaml"
        if path.is_file():
            profiles = parse_tree(path).get("profiles")
            if isinstance(profiles, Mapping) and profile in profiles:
                return True
    return False


def g2_beacon(root: Path, files: list[str]) -> list[Finding]:
    """PR-2 (RFC-0018): a level's stored beacon record checks against the level (its chain,
    its round, randomness = sha256(signature)), as `iproofs level check` does."""
    from iproofs.level import beacon_file, load_beacon, load_level  # noqa: PLC0415

    found = []
    for rel in files:
        m = re.fullmatch(r"levels/([^/]+)-beacon\.json", rel)
        if m is None or not (root / "levels" / f"{m.group(1)}.yaml").is_file():
            continue
        try:
            level = load_level(root, m.group(1))
            if beacon_file(root, level.id).is_file():
                load_beacon(root, level)
        except IProofsError as e:
            found += [Finding("G2", rel, "BEACON", line.removeprefix(f"{root / rel}: "), e.kind)
                      for line in e.message.splitlines()]  # fmt: skip
    return found


def g2_plan(root: Path, files: list[str], *, registry: SchemaRegistry) -> list[Finding]:
    """PLAN (STANDARD.md §10): what plan/1 and rung-plan/1 cannot check: a system plan in its
    system's directory and of its kind, every limit at least 3 times the slowest stored call of
    its profile (§10.2), job ids unique, a rung job's system with a plan."""
    pattern = r"systems/[^/]+/plan\.yaml|reference/[^/]+-plan\.yaml"
    plans = [f for f in files if re.fullmatch(pattern, f)]
    if not plans:
        return []
    measured = measured_calls(root)
    found = []
    for rel in plans:
        plan = load_plan_file(root, rel, registry)
        found += [Finding("G2", rel, "PLAN", m, ErrorKind.CONFIG)
                  for m in plan_problems(plan, root, registry, measured=measured)]  # fmt: skip
    return found


def g2_glyph(root: Path, files: list[str]) -> list[Finding]:
    """RFC-0018 GL-1 and GL-9: what the properties/2 schema cannot check (the pin, the quote
    urls, the facts copied from the quotes), and no `not_read` petal on a frozen release's
    board (one whose index.json exists)."""
    found: list[Finding] = []
    for rel in files:
        parts = rel.split("/")
        if len(parts) == 3 and parts[0] == "systems" and parts[2] == "properties.yaml":
            try:
                doc = parse_tree(root / rel)
            except IProofsError:
                continue  # the schema gate reports a file that does not parse
            if doc.get("schema") != PROPERTIES_SCHEMA:
                continue
            system = root / "systems" / parts[1] / "system.yaml"
            upstream = parse_tree(system).get("upstream") if system.is_file() else None
            pin = upstream.get("commit") if isinstance(upstream, Mapping) else None
            found += [
                Finding("G2", rel, "PROPERTIES", m, ErrorKind.CONFIG)
                for m in properties_problems(doc, root / "systems" / parts[1],
                                             None if pin is None else str(pin))
            ]  # fmt: skip
        elif len(parts) == 3 and parts[0] == "releases" and parts[2] == "board.json":
            if not (root / "releases" / parts[1] / "index.json").is_file():
                continue  # no index.json: a board with no freeze (GL-9)
            try:
                board = parse_tree(root / rel)
            except IProofsError:
                continue
            found += [Finding("G2", rel, "GLYPH", f"{m} (RFC-0018 GL-9)", ErrorKind.CONFIG)
                      for m in not_read_rows(board)]  # fmt: skip
    return found


# RFC-0008: `iproofs controls RUN_DIR` adds a completed run's controls, once; these are the
# files it adds (whole, or merged from parts with their seed record)
CONTROLS_ADDED = ("controls.json", "controls-seed.json", "controls-parts/")
REVERIFY_ADDED = "reverify/"  # RFC-0018 CH-4a: added once, to a run whose base has none


def _controls_added(root: Path, base_ref: str, run_dir: str, path: str) -> bool:
    """A controls record added to a run whose base has no controls.json (RFC-0008, once), or a
    re-verify record to one whose base has no reverify/ (RFC-0018 CH-4a, once)."""
    inside = path[len(run_dir) + 1 :]
    if inside.startswith(REVERIFY_ADDED):
        reverify = f"{run_dir}/{REVERIFY_ADDED}reverify.json"
        return not _git(root, "ls-tree", "-z", "--name-only", base_ref, "--", reverify)
    if not any(inside == n or (n.endswith("/") and inside.startswith(n)) for n in CONTROLS_ADDED):
        return False
    return not _git(
        root, "ls-tree", "-z", "--name-only", base_ref, "--", f"{run_dir}/controls.json"
    )


def g2_append_only(root: Path, base_ref: str) -> list[Finding]:
    """APP-1 (RFC-0009): no file of a merged run changes or is removed, and none is added but
    the run's controls records, once (RFC-0008 `iproofs controls RUN_DIR`)."""
    found = []
    for status, path in _name_status(
        _git(root, "diff", "-z", "--name-status", f"{base_ref}...HEAD", "--", "results/")
    ):
        if status == "A":
            run_dir = "/".join(path.split("/")[:4])
            if _git(
                root, "ls-tree", "-z", "--name-only", base_ref, "--", f"{run_dir}/run.json"
            ) and not _controls_added(root, base_ref, run_dir, path):
                found.append(
                    Finding("G2", path, "APP-1", "adds a file to an existing run", ErrorKind.POLICY)
                )
        elif status != "A":
            found.append(
                Finding(
                    "G2",
                    path,
                    "APP-1",
                    f"results are append-only ({status})",
                    ErrorKind.POLICY,
                    hint="write a correction run that names it",
                )
            )
    return found


def _name_status(records: list[str]) -> list[tuple[str, str]]:
    """(status, path) from `git diff -z --name-status`: a status record, then one path, or two
    (source, then destination) for a rename or copy; the destination is the path reported."""
    out = []
    i = 0
    while i < len(records):
        status = records[i]
        n = 2 if status[:1] in {"R", "C"} else 1
        paths = records[i + 1 : i + 1 + n]
        i += 1 + n
        if paths:
            out.append((status[:1], paths[-1]))
    return out


def _release_xref(root: Path, rel: str, doc: Mapping[str, object]) -> list[Finding]:
    """XREF-4: the listed runs and the reference file exist."""
    found: list[Finding] = []
    runs = doc.get("runs")
    for i, run in enumerate(runs if isinstance(runs, list) else []):
        if not (root / str(run) / "run.json").is_file():
            found.append(
                Finding(
                    "G2",
                    rel,
                    "XREF-4",
                    f"run {run} does not exist",
                    ErrorKind.CONFIG,
                    f"/runs/{i}",
                )
            )
    if not (root / str(doc.get("reference_file"))).is_file():
        found.append(
            Finding(
                "G2",
                rel,
                "XREF-4",
                "reference file does not exist",
                ErrorKind.CONFIG,
                "/reference_file",
            )
        )
    return found


def g2_size(root: Path, files: list[str]) -> list[Finding]:
    """SIZE-1: 5 MiB per file outside run logs, 10 MiB per run directory (limits)."""
    found = []
    runs: dict[str, int] = {}
    for rel in files:
        size = (root / rel).stat().st_size
        if re.match(r"results/[^/]+/[^/]+/[^/]+/", rel):
            run = "/".join(rel.split("/")[:4])
            runs[run] = runs.get(run, 0) + size
        if size > MAX_FILE_BYTES and not re.match(r"results/[^/]+/[^/]+/[^/]+/logs/", rel):
            found.append(
                Finding(
                    "G2", rel, "SIZE-1", f"{size} bytes exceeds {MAX_FILE_BYTES}", ErrorKind.POLICY
                )
            )
    for run, size in sorted(runs.items()):
        if size > MAX_RUN_BYTES:
            found.append(
                Finding(
                    "G2",
                    run,
                    "SIZE-1",
                    f"run directory holds {size} bytes, limit {MAX_RUN_BYTES}",
                    ErrorKind.POLICY,
                )
            )
    return found


# ---------------------------------------------------------------- G3, G4


# schemas are authored and keep their own layout; web/app/data/ is the cards' data, one line
# of JSON a file in the order `iproofs site data` writes it (iproofs.site), which they read so
G3_SKIP = ("schema/", "web/app/data/")


def _canonical(path: Path, memo: Memo | None) -> bool:
    data = path.read_bytes()
    check = partial(check_format, path, data)
    return memo.check("G3", data, check) if memo else check()


def g3_format(root: Path, files: list[str], memo: Memo | None = None) -> list[Finding]:
    return [
        Finding(
            "G3",
            rel,
            "FMT-1",
            "not in canonical JSON form",
            ErrorKind.CONFIG,
            hint=f"run iproofs fmt {rel}",
        )
        for rel in files
        if rel.endswith(".json")
        and not rel.startswith(G3_SKIP)
        and not _canonical(root / rel, memo)
    ]


def g4_derived(
    root: Path, files: list[str], registry: SchemaRegistry | None = None
) -> list[Finding]:
    found = []
    for rel in files:
        if rel.startswith("results/") and rel.endswith("/run.json"):
            found += check_derived(root / rel, root, registry)
        elif rel.startswith("results/") and rel.endswith("/controls.json"):
            found += check_controls_summary(root / rel, root)
        elif re.fullmatch(r"releases/[^/]+/index\.json", rel):
            found += check_index_derived(root / rel, root)
        elif fnmatch.fnmatch(rel, TRIAL_GLOB):
            found += [
                Finding("G4", rel, "TRIAL-1", message, ErrorKind.INTEGRITY, where)
                for where, message in trial_problems(root / rel, root)
            ]
    return found


# ---------------------------------------------------------------- G5


def g5_labels(root: Path, files: list[str]) -> list[Finding]:
    """LBL-1 and LBL-3; LBL-2 and LBL-5 are enforced by G4's full recompute."""
    found = []
    for rel in files:
        if not (rel.startswith("results/") and rel.endswith("/run.json")):
            continue
        doc = json.loads((root / rel).read_text())
        for key, q in doc.get("metrics", {}).items():
            if q.get("tier") != "reported":
                found.append(
                    Finding(
                        "G5",
                        rel,
                        "LBL-3",
                        "tier must be reported in run.json",
                        ErrorKind.CONFIG,
                        f"/metrics/{key}/tier",
                    )
                )
            if q.get("unit") == "ratio" and q.get("grade") == "derived":
                found += _ratio_scope(root, rel, key, q)
    return found


def _ratio_scope(root: Path, rel: str, key: str, q: Mapping[str, object]) -> list[Finding]:
    """LBL-1: a ratio derived from a rate carries the denominator rate's scope."""
    from iproofs.validate import resolve  # noqa: PLC0415

    source = q["source"]
    inputs = source.get("inputs", []) if isinstance(source, Mapping) else []
    denominator = resolve(root, str(inputs[-1])) if inputs else None
    wrong = (
        isinstance(denominator, Mapping)
        and denominator.get("unit") == "token/s"
        and q.get("scope") != denominator.get("scope")
    )
    if wrong:
        assert isinstance(denominator, Mapping)
        return [
            Finding(
                "G5",
                rel,
                "LBL-1",
                f"scope must be {denominator.get('scope')}",
                ErrorKind.CONFIG,
                f"/metrics/{key}/scope",
            )
        ]
    return []


# ---------------------------------------------------------------- driver

# what a gate raises when it reads a document whose shape its schema does not allow
_SHAPE_ERRORS = (IProofsError, LookupError, TypeError, ValueError, AttributeError, AssertionError)


def _guarded(
    check: Callable[[Path, list[str]], list[Finding]],
    root: Path,
    files: list[str],
    malformed: set[str],
) -> list[Finding]:
    """A gate after G2 over `files`: one that G2 already reports as malformed is checked on
    its own, and a gate that cannot read it leaves it to that finding instead of crashing."""
    found = check(root, [f for f in files if f not in malformed])
    for rel in sorted(malformed & set(files)):
        try:
            found += check(root, [rel])
        except _SHAPE_ERRORS:
            continue  # G2 SCHEMA reports this file
    return list(dict.fromkeys(found))  # a whole-tree check run twice reports once


def _selected(path: str, wanted: set[str]) -> bool:
    while path:
        if path in wanted:
            return True
        path = path.rpartition("/")[0]
    return False


def validate_tree(
    root: Path,
    *,
    only: Iterable[str] | None = None,
    base_ref: str | None = None,
    memo_path: Path | None = None,
) -> list[Finding]:
    """Every tree gate; `only` limits the per-file gates to those repository paths. With
    `memo_path`, the checks that read one file reuse their stored results for the same bytes
    (iproofs.validate.memo); without it, as in a release freeze, every check is computed."""
    registry = SchemaRegistry.from_tree(root / "schema")
    memo = Memo(memo_path, registry) if memo_path is not None else None
    wanted = {o.rstrip("/") for o in only} if only is not None else set()
    # a gate fixture directory named on the command line is scanned (`validate .../gates/G7`)
    fixtures = [w for w in wanted if (w + "/").startswith(EXCLUDED)]
    files = tracked_files(root, fixtures=bool(fixtures))
    if only is not None:
        files = [f for f in files if _selected(f, wanted)]
    found = g2_schema(root, files, registry, memo)
    malformed = {f.path for f in found if f.rule == "SCHEMA"}

    def gate(check: Callable[[Path, list[str]], list[Finding]]) -> list[Finding]:
        return _guarded(check, root, files, malformed)

    found += gate(partial(g2_xref, registry=registry)) + g2_size(root, files) + gate(g2_beacon)
    if base_ref:
        found += g2_append_only(root, base_ref)
    found += (
        g3_format(root, files, memo)
        + gate(partial(g4_derived, registry=registry))
        + gate(g5_labels)
    )
    found += gate(g2_glyph) + gate(partial(g2_plan, registry=registry))
    found += gate(g6_policy) + gate(g7_pins)
    found += g9_secrets(root, files, wanted, memo)
    found += gate(partial(precision.check, registry=registry)) + gate(cost.check)
    if memo is not None:
        memo.save(whole=only is None)
    return sorted(found, key=lambda f: (f.gate, f.path.encode(), f.pointer))


# ---------------------------------------------------------------- G6


def forbidden_match(token: str, pattern: str) -> bool:
    """A glob (RFC-0013); an entry without a wildcard is a prefix (RFC-0005)."""
    glob = pattern if any(c in pattern for c in "*?[") else pattern + "*"
    return fnmatch.fnmatchcase(token, glob)


SHELLS = {"sh", "bash", "dash", "zsh", "ksh"}


def argv_tokens(argv: Iterable[object]) -> list[str]:
    """Every token of a command line, with the script a shell runs (`sh -c "..."`) split into
    its own tokens, so a flag inside the string is a token too."""
    tokens = [str(a) for a in argv]
    out = list(tokens)
    if tokens and tokens[0].rsplit("/", 1)[-1] in SHELLS:
        for i, t in enumerate(tokens[1:-1], start=1):
            if re.fullmatch(r"-[a-z]*c[a-z]*", t):  # -c, -lc, -ec
                try:
                    script = shlex.split(tokens[i + 1])
                except ValueError:
                    script = tokens[i + 1].split()
                out += argv_tokens(script) if script else []
                break
    return out


def _forbidden(root: Path, system: str) -> list[str]:
    path = root / "systems" / system / "system.yaml"
    flags = parse_tree(path).get("forbidden_flags") if path.is_file() else None
    return [str(f) for f in flags] if isinstance(flags, list) else []


def g6_policy(root: Path, files: list[str]) -> list[Finding]:
    """POL-1 to POL-3: no measured run used a weakening configuration (RFC-0013 §G6)."""
    found = []
    for rel in files:
        if rel.startswith("results/") and rel.endswith("/manifest.json"):
            found += _manifest_policy(root, rel)
        elif re.fullmatch(r"results/[^/]+/[^/]+/[^/]+/logs/commands\.jsonl", rel):
            found += _command_log_policy(root, rel)
        elif re.fullmatch(r"releases/[^/]+/index\.json", rel):
            found += _release_controls(root, rel)
        elif rel.startswith("results/") and rel.endswith("/run.json"):
            doc = json.loads((root / rel).read_text())
            extra = sorted(set(doc.get("metrics", {})) - {"verdicts_accept_count"})
            if doc.get("control") is True and extra:
                found.append(
                    Finding(
                        "G6",
                        rel,
                        "POL-2",
                        f"a control job records measured quantities {extra}",
                        ErrorKind.POLICY,
                        "/metrics",
                    )
                )
        elif re.fullmatch(r"systems/[^/]+/entrypoint[^/]*", rel):
            found += _entrypoint_policy(root, rel)
    return found


def _manifest_policy(root: Path, rel: str) -> list[Finding]:
    doc = json.loads((root / rel).read_text())
    found: list[Finding] = []
    if doc.get("control") is False:
        system = str(doc.get("system", {}).get("name", ""))
        patterns = _forbidden(root, system)
        for i, command in enumerate(doc.get("commands", [])):
            for token in argv_tokens(command.get("argv", [])):
                if any(forbidden_match(token, p) for p in patterns):
                    found.append(
                        Finding(
                            "G6",
                            rel,
                            "POL-1",
                            f"measured run used forbidden flag {token!r}",
                            ErrorKind.POLICY,
                            f"/commands/{i}/argv",
                        )
                    )
    return found


def _command_log_policy(root: Path, rel: str) -> list[Finding]:
    """POL-1 on the adapter's command log (RFC-0005 §Command log): every upstream command a
    measured run's adapter started, one JSON line each, is held to the same forbidden flags."""
    run_dir = rel.rsplit("/", 2)[0]
    manifest = root / run_dir / "manifest.json"
    try:
        doc = parse_tree(manifest) if manifest.is_file() else {}
    except IProofsError:
        return []  # G2 SCHEMA reports a manifest that does not parse
    if doc.get("control") is not False:
        return []
    system = doc.get("system")
    patterns = _forbidden(root, str(system.get("name", "")) if isinstance(system, Mapping) else "")
    found: list[Finding] = []
    for n, line in enumerate((root / rel).read_text(errors="replace").splitlines(), start=1):
        try:
            entry = json.loads(line) if line.strip() else {}
        except json.JSONDecodeError:
            found.append(Finding("G6", f"{rel}:{n}", "POL-1", "not a JSON line", ErrorKind.POLICY))
            continue
        argv = entry.get("argv") if isinstance(entry, dict) else None
        for token in argv_tokens(argv if isinstance(argv, list) else []):
            if any(forbidden_match(token, p) for p in patterns):
                found.append(
                    Finding(
                        "G6",
                        f"{rel}:{n}",
                        "POL-1",
                        f"measured run used forbidden flag {token!r}",
                        ErrorKind.POLICY,
                        "/argv",
                    )
                )
    return found


def _release_controls(root: Path, rel: str) -> list[Finding]:
    """POL-2: a control run stays out of a release's tables other than the controls table:
    no configuration of its index lists one (checked against the runs release.yaml names)."""
    release = root / rel.rsplit("/", 1)[0] / "release.yaml"
    try:
        listed = parse_tree(release).get("runs") if release.is_file() else None
        index = parse_tree(root / rel)
    except IProofsError:
        return []
    control_runs = set()
    for run_dir in listed if isinstance(listed, list) else []:
        run_file = root / str(run_dir) / "run.json"
        try:
            if run_file.is_file() and parse_tree(run_file).get("control") is True:
                control_runs.add(str(run_dir).rstrip("/").rsplit("/", 1)[-1])
        except IProofsError:
            continue
    found: list[Finding] = []
    configurations = index.get("configurations")
    for i, c in enumerate(configurations if isinstance(configurations, list) else []):
        runs = c.get("runs") if isinstance(c, Mapping) else None
        for j, run_id in enumerate(runs if isinstance(runs, list) else []):
            if str(run_id) in control_runs:
                found.append(
                    Finding(
                        "G6",
                        rel,
                        "POL-2",
                        f"control run {run_id} is in a configuration table",
                        ErrorKind.POLICY,
                        f"/configurations/{i}/runs/{j}",
                    )
                )
    return found


def _literal(pattern: str) -> "re.Pattern[str]":
    """A forbidden glob as text to find inside a source line: `*` and `?` stand for flag
    characters wherever they sit, and a trailing `*` adds nothing to a search for the start."""
    parts = re.split(r"([*?])", pattern.rstrip("*"))
    wild = {"*": r"[^\s'\"]*", "?": r"[^\s'\"]"}
    return re.compile("".join(wild.get(x, re.escape(x)) for x in parts))


def _entrypoint_policy(root: Path, rel: str) -> list[Finding]:
    """POL-3: a forbidden flag literal in adapter source must be listed with its guard."""
    system = rel.split("/")[1]
    literals = [_literal(p) for p in _forbidden(root, system) if p.rstrip("*")]
    allow_file = root / "systems" / system / "policy-allow.txt"
    allowed = set()
    if allow_file.is_file():
        for line in allow_file.read_text().splitlines():
            if line.strip() and not line.startswith("#"):
                file, _, content = line.partition("\t")
                allowed.add((file, content.strip()))
    found = []
    name = rel.rsplit("/", 1)[-1]
    for n, line in enumerate((root / rel).read_text(errors="replace").splitlines(), start=1):
        if any(lit.search(line) for lit in literals) and (name, line.strip()) not in allowed:
            found.append(
                Finding(
                    "G6",
                    f"{rel}:{n}",
                    "POL-3",
                    "forbidden flag literal outside policy-allow.txt",
                    ErrorKind.POLICY,
                    hint="list the line and its control guard",
                )
            )
    return found


# ---------------------------------------------------------------- G7

_HEX40 = re.compile(r"^[0-9a-f]{40}$")
_DIGEST_REF = re.compile(r"^\S+@sha256:[0-9a-f]{64}$")
_RANGE = re.compile(r"[<>^~*]|\bx\b|latest")


def g7_pins(root: Path, files: list[str]) -> list[Finding]:
    """PIN-1 to PIN-5 (RFC-0013 §G7); schema-level pins already fail in G2."""
    found = []
    for rel in files:
        name = rel.rsplit("/", 1)[-1]
        if name.startswith("Dockerfile") and rel.startswith("systems/"):
            found += _dockerfile_pins(root, rel)
        elif re.fullmatch(r"reference/[^/]+\.yaml", rel):
            found += _reference_pins(root, rel)
    return found


def _instructions(text: str) -> list[tuple[int, str]]:
    """(first line number, instruction) with backslash-continued lines joined, so a package on
    a continuation line is read with its install command; comment lines are dropped."""
    out: list[tuple[int, str]] = []
    start, parts = 0, list[str]()
    for n, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if line.startswith("#"):
            continue
        if not parts:
            start = n
        if line.endswith("\\"):
            parts.append(line[:-1].strip())
            continue
        parts.append(line)
        out.append((start, " ".join(p for p in parts if p)))
        parts = []
    if parts:
        out.append((start, " ".join(p for p in parts if p)))
    return out


def _dockerfile_pins(root: Path, rel: str) -> list[Finding]:
    found = []
    stages: set[str] = set()
    for n, line in _instructions((root / rel).read_text()):
        where = f"{rel}:{n}"
        if m := re.match(r"(?i)^FROM\s+(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?", line):
            image, stage = m.group(1), m.group(2)
            if image != "scratch" and image not in stages and not _DIGEST_REF.match(image):
                found.append(
                    Finding(
                        "G7",
                        where,
                        "PIN-2",
                        f"FROM {image} is not pinned by digest",
                        ErrorKind.INTEGRITY,
                        hint="use <repo>@sha256:<64 hex>",
                    )
                )
            if stage:
                stages.add(stage)
        m = re.match(r"^ARG\s+UPSTREAM_COMMIT=(\S+)", line)
        if m and not _HEX40.match(m.group(1)):
            found.append(
                Finding(
                    "G7",
                    where,
                    "PIN-1",
                    f"UPSTREAM_COMMIT {m.group(1)} is not a full 40-hex hash",
                    ErrorKind.INTEGRITY,
                )
            )
        if m := re.search(r"git\s+checkout\s+(\S+)", line):
            ref = m.group(1)
            if not ref.startswith("$") and not _HEX40.match(ref):
                found.append(
                    Finding(
                        "G7",
                        where,
                        "PIN-1",
                        f"git checkout {ref} is not a full 40-hex hash",
                        ErrorKind.INTEGRITY,
                    )
                )
        found += _toolchain_pins(line, where)
    return found


# install options whose value is the next word, not a package
_VALUE_OPTIONS = {
    "-r", "--requirement", "-c", "--constraint", "-t", "--target", "--python", "-p", "-i",
    "--index-url", "--extra-index-url", "-f", "--find-links", "--prefix", "--root", "-o",
}  # fmt: skip
_VCS_PIN = re.compile(r"@[0-9a-f]{40}(?:#\S*)?$")


def _install_words(line: str, command: str) -> list[str]:
    """The package words of each `command` in one instruction: up to the next shell
    separator, without options, their values and local paths."""
    words: list[str] = []
    for m in re.finditer(command, line):
        rest = re.split(r"&&|\|\||;|\|", line[m.end() :], maxsplit=1)[0].split()
        skip = False
        for word in rest:
            if skip:
                skip = False
            elif word.startswith("-"):
                skip = word in _VALUE_OPTIONS
            elif not word.startswith(("/", "./", "../")):
                words.append(word)
    return words


def _toolchain_pins(line: str, where: str) -> list[Finding]:
    """PIN-5: exact toolchain versions in pip and apt installs, never `latest`; a package
    from a version-control URL names a full 40-hex commit."""
    found = []
    if ":latest" in line:
        found.append(
            Finding("G7", where, "PIN-5", "`latest` is not a version", ErrorKind.INTEGRITY)
        )
    for pkg in _install_words(line, r"\b(?:pip3?|uv\s+pip)\s+install\b"):
        vcs = "+" in pkg.split("://", 1)[0] and "://" in pkg  # git+https://...
        if (vcs and not _VCS_PIN.search(pkg)) or (not vcs and "==" not in pkg):
            what = "is not at a full 40-hex commit" if vcs else "has no ==version"
            found.append(
                Finding("G7", where, "PIN-5", f"pip package {pkg} {what}", ErrorKind.INTEGRITY)
            )
    for pkg in _install_words(line, r"\bapt(?:-get)?\s+install\b"):
        if "=" not in pkg:
            found.append(
                Finding(
                    "G7",
                    where,
                    "PIN-5",
                    f"apt package {pkg} has no =version",
                    ErrorKind.INTEGRITY,
                )
            )
    return found


def _reference_pins(root: Path, rel: str) -> list[Finding]:
    """PIN-4: driver, CUDA and container runtime versions are exact strings, never ranges."""
    found = []
    profiles = parse_tree(root / rel).get("profiles")
    for pid, profile in profiles.items() if isinstance(profiles, Mapping) else []:
        if not isinstance(profile, Mapping) or profile.get("kind") not in {"prover", "serving"}:
            continue
        runtime = profile.get("container_runtime", {})
        values = {
            "driver": profile.get("driver"),
            **(runtime if isinstance(runtime, Mapping) else {}),
        }
        for field, value in values.items():
            if isinstance(value, str) and _RANGE.search(value):
                found.append(
                    Finding(
                        "G7",
                        rel,
                        "PIN-4",
                        f"{field} {value!r} is a range, not an exact version",
                        ErrorKind.INTEGRITY,
                        f"/profiles/{pid}/{field}",
                    )
                )
    return found


# ---------------------------------------------------------------- G9

SECRET_ALLOWLIST = ("harness/tests/fixtures/secrets/",)  # RFC-0013 §G9, plus invalid examples
# a `version` field whose value is the address-like string: `"driver_version": "570.124.06"`
_VERSION_FIELD = re.compile(r"""(?i)["']?\w*version\w*["']?\s*[:=]\s*["']?[\w.-]*$""")


def scan_text(text: str, rel: str) -> list[Finding]:
    """SEC-1 to SEC-11 over one file, with the same compiled patterns the redactor uses."""
    return [_secret(rel, n, rule, kind) for n, rule, kind in _scan(text)]


def _secret(rel: str, line: int, rule: str, kind: str) -> Finding:
    return Finding(
        "G9",
        f"{rel}:{line}",
        rule,
        f"matches the {kind} pattern",
        ErrorKind.POLICY,
        hint="remove it; never commit secrets or host identifiers (AGENTS.md rule 7)",
    )


def _scan(text: str) -> list[tuple[int, str, str]]:
    """(line, rule, kind) of every hit: a function of the text alone."""

    # Token arrays and log records repeat entire lines. Match each distinct line once while
    # it is in the window, and still report every occurrence at its original line number.
    @lru_cache(maxsize=4096)
    def matches(line: str) -> list[tuple[str, str]]:
        found = []
        spans: list[tuple[int, int]] = []
        for p in PATTERNS:
            for m in p.regex.finditer(line):
                hit = m.group(0)
                if any(a <= m.start() and m.end() <= b for a, b in spans):
                    continue  # inside an earlier hit: a MAC address is not also an IPv6 one
                if p.rule == "SEC-5" and (
                    hit in IPV4_ALLOWED
                    or _VERSION_FIELD.search(line[: m.start()])
                    or line[: m.start()].endswith("==")  # a requirement pin, pkg==13.4.1.3
                ):
                    continue
                if p.rule == "SEC-6" and (not is_ipv6(hit) or _source_location(line, m)):
                    continue
                spans.append(m.span())
                found.append((p.rule, p.kind))
        return found

    return [
        (n, rule, kind)
        for n, line in enumerate(text.splitlines(), 1)
        for rule, kind in matches(line)
    ]


_LINE_COL = re.compile(r":\d+:\d+:?")
_FILE_EXTENSION = re.compile(r"\.[A-Za-z][A-Za-z0-9]*$")


def _source_location(line: str, m: "re.Match[str]") -> bool:
    """A compiler's file, line and column (`File.lean:83:0:`), whose line and column the IPv6
    pattern reads as an address: never one (a build log in a proof-build record, RFC-0018 MC-5)."""
    return bool(_LINE_COL.fullmatch(m.group(0)) and _FILE_EXTENSION.search(line[: m.start()]))


def _allowlisted(rel: str) -> bool:
    return rel.startswith(SECRET_ALLOWLIST) or bool(
        re.match(r"schema/[^/]+/examples/invalid/", rel)
    )


def _scan_bytes(data: bytes) -> list[tuple[int, str, str]]:
    # One invalid UTF-8 byte must not hide the rest of a text file.
    return _scan(data.decode("utf-8", errors="replace"))


def g9_secrets(
    root: Path, files: list[str], only: Iterable[str] = (), memo: Memo | None = None
) -> list[Finding]:
    """Allowlisted files are skipped unless a requested path lies inside the allowlist."""
    named = tuple(w + "/" for w in (o.rstrip("/") for o in only) if _allowlisted(w + "/"))
    found = []
    for rel in files:
        if _allowlisted(rel) and not (rel.startswith(named) or rel + "/" in named):
            continue
        data = (root / rel).read_bytes()
        if b"\0" in data[:8000]:
            continue  # a binary file (git's own test): it holds no text secrets this gate sees
        hits = memo.check("G9", data, partial(_scan_bytes, data)) if memo else _scan_bytes(data)
        found += [_secret(rel, n, rule, kind) for n, rule, kind in hits]
    return found
