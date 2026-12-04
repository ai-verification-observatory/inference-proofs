# AGENTS.md

Instructions for coding agents (and humans) working in this repository. Read this file, then the RFCs your task touches.

## What this project is

An open benchmark for provable inference. Level 1 ([RFC-0018](rfcs/0018-level-1-ladder.md), `levels/L1.yaml`) is a ladder of open-weights models. On each rung, every system we can run at a public pin, with no source change of ours, gets one fixed request (SASH's pin is a pull request this project's owner wrote, RFC-0018 SI-3), six checks we run ourselves and one figure: the cost of a proved reply as a multiple of serving it. Systems that pass the six checks are ranked by that figure inside their rung, never across rungs. It runs provers; it does not build or certify them.

## Sources of truth

`levels/` and the RFCs in `rfcs/` (RFC-0018 wins over earlier RFCs for a Level 1 release), then the code. If code and an RFC disagree, the RFC wins: fix the code or change the RFC. `docs/SPEC.md`, `docs/spec/` and `docs/PRD.md` are frozen (2026-12-04): they record the first design and are not updated.

An RFC is amended when a change moves a published figure or the outcome of a check. Any other change needs no RFC text: the commit message is its record.

## Hard rules

These protect the figures. Everything outside this list is practice, and practice gives way when it blocks the work: take the smallest clean change, and say what changed.

1. **Never patch a prover.** Adapters wrap upstream tools at a full commit hash. No source change, no undocumented parameter. If an adapter cannot work without a change, stop and open an issue.
2. **No published number without its labels.** Every number in `results/`, `releases/` and on the site carries unit, timing scope, grade, tier and source (RFC-0004, RFC-0012), and a system's page shows the scope and n with it. The ladder, Compare and a share card print a figure with its unit alone, its labels in its title (RFC-0018 SI-8, `web/DEPTH.md`).
3. **Derived numbers are computed, not typed.** A ratio goes into the derivation code so CI recomputes it.
4. **Weakening flags only in control jobs.** A flag that weakens a system's statement (for example SASH's `--unsound-skip-*`) is never used outside a negative-control job (RFC-0008), never to make a run pass.
5. **Never fabricate or round away results.** A failed run is recorded with its exit code and last lines. Report ranges and sample sizes, never a single best run.
6. **The commitment the verifier checks comes from the harness record**, never from files sent with a proof.
7. **No secrets, hosts or personal data.** No API keys, SSH aliases, IP addresses, account names or machine identifiers beyond the hardware record RFC-0006 asks for.
8. **No weights in the repository.** Models are referenced by public source and content hash.
9. **Claims follow the systems' own documentation.** On a claim card, copy what the system states at the pinned commit, link it, and write "not stated" where it is silent. Do not infer security properties. A value that rests on our reading of the publisher's words, not on a sentence that says it, is marked "read as" with the quotes it rests on and is graded Mostly met at most, for every system alike (RFC-0018 GL-10); the name of a construction is never read as a claim. A quote is printed as the publisher's words; it never sets a check state.
10. **Neutral language.** Rank only by RFC-0018's order rule, inside one rung; nothing is ranked across rungs. No superlatives ("best", "fastest", "secure") and no self-description ("neutral", "independent") on the site. Describe what was measured. Say "proved", "bound", "attested" or "sampled" precisely; never "provably safe".
11. **Pin everything and check pins against content**: full commit hashes, container digests, toolchain versions, weights sha256 and model digest at fetch. The manifest records the adapter commit and image digest. Ubuntu packages need no version pin: the base image's digest anchors them.

## Working practice

- Slow work (prover builds, GPU runs) runs on a GPU host. CPU-only steps (schema checks, the verifier on stored proofs, adapter tests on fixtures) run anywhere.
- Every derived metric ships a test against a hand-computed case. Every adapter ships a CPU-only test against stored fixtures. A new schema ships one valid example.
- Before pushing: `ruff check`, `ruff format --check`, and the tests of what you touched. CI runs the rest (`make ci` runs it locally). A red check on `main` is fixed or deleted, not left.
- A line added to the site is placed by depth: the surface shows results, each step down shows more of how they were taken (`web/DEPTH.md`, a guide).

## Writing style

A preference, not a gate: plain, dense, active voice, short sentences. Define a term once (`docs/spec/10-glossary.md` holds the vocabulary). Numbers carry units and conditions. Use commas, colons or parentheses rather than dashes in prose.

## Layout

| Path | What |
|---|---|
| `docs/` | runbooks; the frozen PRD, SPEC index and `spec/` sections |
| `levels/` | frozen level definitions (`L1.yaml`) and their beacon records |
| `rfcs/` | normative decisions |
| `schema/` | JSON Schemas with valid and invalid examples |
| `harness/` | the `iproofs` package and its tests |
| `systems/<name>/` | one adapter per system |
| `workloads/`, `reference/`, `results/`, `releases/` | inputs, profiles, run records, frozen releases |
| `web/` | the site: `app/` the application (prerendered, served at `/` by Vercel from `vercel.json`), `app/data/` its data written by `iproofs site data` (committed), `content/` the authored words |
| `preview/` | development records for the release after v1.0 and `preview/build.py`, which builds their board in a copy of the tree and writes the site's data from it; not results |
