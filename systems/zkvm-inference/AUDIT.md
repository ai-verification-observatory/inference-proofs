# Audit of the zkvm-inference adapter

The adapter was offered in issue #455. This project audited it on 2026-12-03, before merging it, and changed it where the audit asked (§Changed after the audit). From the merge on it is this project's adapter like any other: the project decides every choice in it.

**What was audited.** The adapter at commit `16fd7823acde5cd929216925fa707a965a95f199`, against upstream at the
pin `b428baf966918c88d967ab99ba1d1b359343deef` and SP1 at tag `v6.10.0` (commit
`d83ed91f96701209613720708f36ffce0e98ed33`). These bytes:

| File | SHA-256 |
|---|---|
| `entrypoint` | `c8125dcbe8d8b98be378b0a83ee9faa9516fef6ee5549335a1ba96292ddf773f` |
| `Dockerfile` | `32af6be139a89dd1c89052bd28f34cc674faecb150cb392d6cf93d60014a2b6d` |
| `inputs.lock` | `222e2d388f250900b7166542f7070637fe656895b5baea0902fbe85bcd6ab44d` |
| `system.yaml` | `afefe986d5ada6d9e764a8f250dac6eff62549188b5cb77ece7d8797cbba89cc` |
| `claim.yaml` | `784f5cb53896f15dc718151a7ac20c39c162387054664fd27d1a25427b4feb7a` |
| `properties.yaml` | `45efa52381248c0d70307f9eee8de57b8571d8ae11a3319ce4116c1193709567` |
| `policy-allow.txt` | `3529c0c4271eceac31dfcb9b64a796b0edd6f9ce8a6c674f4e4cd946ab5c3a91` |

`git diff 16fd7823 -- systems/zkvm-inference` shows every change made since (§Changed after the audit).

**What was not done.** No image was built, no GPU was used and no session ran through the harness. Every time
and size below is the maintainer's, from one run outside the harness, and is marked "reported".

## Result

No rule of RFC-0005, RFC-0014 or RFC-0018, and no hard rule of `AGENTS.md`, is broken by a file read here. One
rule of the draft standard below was not followed at `16fd7823` (rule 6, where the reply is made); the adapter
was changed to follow it. The guest program was rebuilt from its sources and is the tracked file (§The guest
program).

## The existing rules

| Rule | Result | How it was checked |
|---|---|---|
| No patch to upstream, no undocumented parameter (rule 1, INV-ADAPTER-1, B4) | holds | Every argument the entrypoint passes was found in upstream's documents at the pin: the converter (`scripts/m1-setup.sh` L91-L92), `intgpt2 commit` (`INTEGRATION.md` L64), `make-request`, `witness` and `prove --prover cuda` (`INTEGRATION.md` L85-L89, `crates/README.md` L361-L384), the verifier (`crates/README.md` L401). The Dockerfile has no `patch` or `sed` over `/src`. SP1's crates come from the crates.io registry at 6.10.0 in the three lockfiles (725 registry entries, none from git or a path) |
| The pin (INV-ADAPTER-2, rule 11) | holds | The pin is the merge commit of upstream's pull request 38. `git archive --format=tar HEAD` at the pin hashes to the digest `inputs.lock` records (recomputed here, git 2.48.1) |
| Every download pinned (B1 to B3) | holds | `iproofs.provenance.dockerfile_problems` reports none. Each SHA-256 of `inputs.lock` was read again at its publisher: Rust 1.99.0 (static.rust-lang.org), SP1's GPU server 6.10.0 (the release asset's digest), protoc 29.4 (downloaded and hashed), NumPy 2.5.5 and safetensors 0.8.0 (PyPI). The base image is the digest `systems/sash` uses |
| No network in a step (INV-ADAPTER-4) | holds | The entrypoint imports no network module and starts only the programs of the image |
| The commitment the verifier checks comes from the harness record (rule 6, INV-ADAPTER-5) | holds | `verify` passes `job["commitment_id"]` to `--commitment`, refuses verifier files that do not match it, and writes the request file from the job's prompt and claimed reply. Nothing is read from the proof folder but `reply.proof` |
| Verdict mapping (RFC-0005 §Verdict normalisation, INV-ADAPTER-9) | holds | `accept` needs exit code 0 and the line `VERIFIED`; `reject` needs exit code 1 and one of the documented words (`crates/README.md` L411-L425, L660-L661); anything else stops the adapter. Before its verdict the verifier prints the expected program, the expected claim and the proof file's size and digest, nothing from the file's content (`crates/verifier/src/main.rs` L69-L123), so reading the first verdict line is sound |
| Weakening flags (rule 4) | holds | `--any-program` and `--unchecked` are the two options upstream documents as existing "only for the tests of the verifier" (`crates/README.md` L392-L394). `run()` refuses any argument that starts with either, and `main()` refuses every control flag |
| Path safety, proof release (INV-ADAPTER-6, INV-ADAPTER-8) | holds | Paths outside `/io` and `/models` are refused. Each proof is written under `/io/proofs/.tmp-<id>` and renamed once |
| Level 1 duties (AD-1, AD-3, AD-5, AD-6) | hold | The verifier compares the whole claim, all 512 reply tokens (AD-1). The reply is `make-request`'s, the integer model's own greedy reply (AD-3). `perturb` changes one F32 value and stops unless upstream's converter then moves exactly one int8 by one (AD-5). The verifier takes the claimed reply as an input, so `mutate_reply` is not needed (AD-6) |
| Claims follow the documentation (rule 9) | holds | All 9 quotes of `properties.yaml` are in the cited lines at the pin (checked by program, white space folded). All 18 sources of `claim.yaml` were read at their lines. Each value is copied from them or restates them; `coverage.tokens_covered` and `security.notion.verifier` are restatements, not copies. `security.level`, `relation_formal` and the security model are "not stated". No security property is inferred |
| Neutral language, no secrets or hosts (rules 7, 10) | holds | Searched; none found |
| Gates | pass | At `16fd7823`: `ruff check`, `ruff format --check`, `mypy --strict harness/src/iproofs harness/tests`, `iproofs validate --all`, `iproofs level check --frozen`, and `pytest harness/tests systems` (2,037 passed, 16 skipped, 1 expected failure), of which the adapter's 46 tests |
| The image by digest (INV-ADAPTER-3, B7) | not yet | `system.yaml` holds a placeholder digest, so the runner refuses every job until the image is built |

## The draft standard

Nine rules for an adapter's choices, proposed on 2026-12-03 and not yet an RFC. They are written here so this
audit can be read alone.

| # | Rule | Result |
|---|---|---|
| 1 | Use upstream's default. Leave it only for a configuration upstream publishes at the pin as its recommended or recorded one | holds (§Choices) |
| 2 | Every environment variable the adapter sets is in the run record | partly: the four variables are constants of `entrypoint` (`SP1_ENV`, `TMPDIR`), so the adapter commit in the manifest fixes them, and the README lists them. The command log leaves the environment out for every adapter (RFC-0005 §Command log) |
| 3 | No setting that skips a check, unless a source shows the verifier's statement is unchanged | holds. `SP1_WORKER_VERIFY_INTERMEDIATES=false`: read in SP1's source, it turns off the prover's own verification of each shard proof, whose failure is an error the prover retries (`crates/prover/src/worker/config.rs` L64-L68, `prover/core.rs` L670-L680). The final proof is verified by `intgpt2-verify` as before. Upstream says the same (`INTEGRATION.md` L137-L138) |
| 4 | The workload fixes how many requests a proof holds, never the adapter | holds: `shape.batch_size` is 1 in `l1-gpt2-p512-o512`, set before this system, and `prove` refuses another |
| 5 | Work that depends on the model runs in `setup` or `commit`; work that depends on a request runs in `prove` | holds: `commit` converts and hashes the weights; `setup` does nothing. Each `intgpt2-sp1 prove` call sets up SP1's key again (about 11 s, reported): upstream's command keeps no prover between calls |
| 6 | The reply is made in a phase of its own, with AD-4 marks, where upstream allows it | not followed at `16fd7823`, where each reply was made inside `prove` just before its proof and the adapter reported the phase itself (27 s of 2,680 s for one request were not proving, reported). `make-request` is its own command, so the adapter now makes every reply before the first proof, between the two marks: holds after the change |
| 7 | `verify` does nothing but write the verifier's inputs and call it | holds |
| 8 | Each optional subcommand that is not built is listed with its reason and the figure that prints "not measured" | holds: `logprobs` and `score` (README §Subcommands). Upstream's documented commands at the pin are `commit`, `make-request`, `request`, `witness`, `greedy` and `digests`: none scores a given reply position by position |
| 9 | The README has one table of the choices | added here (§Choices) |

## Choices

| Choice | What upstream offers at the pin | What the adapter takes | Why | Figure it can move |
|---|---|---|---|---|
| Prover | `cpu` (default), `cuda`, `mock` | `cuda` | the rung's profile is one H200; upstream's GPU figures use it (`crates/README.md` L383-L384) | prove time |
| Proof kind | `compressed` (default), `core` | the default | the verifier accepts compressed proofs only (`crates/README.md` L416) | proof size, verify time |
| SP1 settings | SP1's defaults: verify intermediates `true`, fixed key `false`, 4 core workers | `false`, `true`, 8 | upstream's "fastest recorded configuration", the one of its published figures (`INTEGRATION.md` L130-L138, L164-L166) | prove time |
| Requests in a proof | 1 to 256 | 1 | the workload's `shape.batch_size` | cost, proof size and verify time per reply |
| Where the weights are converted | no rule | `commit` | the file depends on the model alone | the one-time work (CO-9) |
| Where the reply is made | `make-request`, its own command | every reply before the first proof, between the AD-4 marks | rule 6 above | the generation and proving split, now timed by the harness |
| Guest program | built with SP1's toolchain, or the tracked files of `programs/` | the tracked file, checked against `program.txt` | upstream's documented route without the toolchain (`programs/README.md`) | none |
| Converter's Python | a uv environment, Python 3.14 | the image's Python 3.12 with the same NumPy 2.5.5 and safetensors 0.8.0 wheels | an offline build | the commitment, if floating point differs |
| `TMPDIR` | unset | `/io/work/tmp` | SP1 runs its executor from there, and a runner's `/tmp` may forbid running files | possibly prove time |

## Changed after the audit

- **`entrypoint`.** `prove` makes every reply first, between the marks `generation.start` and `generation.end`
  (rule 6), then each request's hints and proof as before. No argument to upstream changed. A test checks the
  order and the marks. The harness needs no entry for this system in `GENERATION_PHASES`.
- **`claim.yaml`, `properties.yaml`.** Header comments only: they no longer say the files were not reviewed.
  No value, quote or source changed.

## The guest program

A proof is about one compiled program, named by its hash. Upstream tracks that compiled file,
`programs/intgpt2-guest` (206,464 bytes, SHA-256
`7a0edb4884947c4f130abf306d0d6824838587b7113274ca730d7afe5b2b08ae`, as `crates/verifier/program.txt` records),
next to its sources, and the image uses the tracked file. Upstream built it on its development machine and had
not tried another machine ("whether another machine builds the same program was not tried",
`crates/sp1/build.rs`).

This project built the guest from the sources at the pin on 2026-12-03, twice, by upstream's own build script
(`crates/sp1/build.rs`, SP1's toolchain 6.10.0, `cargo-prove` at `d83ed91`, the tracked file never placed):

| Where | Rust | Result |
|---|---|---|
| macOS 15.7.3, arm64 | 1.99.1 | 206,464 bytes, SHA-256 `7a0edb48…08ae`: the tracked file, byte for byte (`cmp`) |
| a clean Ubuntu 24.04 container, Linux arm64 | 1.99.0 | 206,512 bytes, SHA-256 `ea1d7df82b76f17066c886389192305f69d166cf43aec532a68ed56ed745709b`: another file |

So the tracked file is what the sources at the pin compile to, on macOS arm64. The build does not give the
same bytes on Linux: the two files hold the same number of strings of 6 characters or more (1,453), and every
string that differs is a name the compiler makes (a crate hash in a symbol, the label of an anonymous constant,
the name of a codegen unit; one more text, `hints di`, is the same in both with another byte before it). A
file built on Linux cannot stand in for the tracked one: `prove` refuses to start with a guest that is not the
recorded one, and the verifier refuses its proofs (`program`). The image therefore keeps using the tracked
file, which is upstream's documented route (`programs/README.md`).

## To confirm on the first run

- The commitment `commit` writes in the image equals upstream's recorded one for GPT-2 124M (`9143b1e2…500a`,
  `tests/expected/gpt2-int.digests.txt` at the pin). The converter uses floating point, and the image's Python
  differs from upstream's.
- The verifier fixtures of `tests/fixtures/verifier` equal the output of the verifier built in the image.
- `/dev/shm` use (3.34 GiB at peak, reported) and the bound GPU being index 0 on a one-GPU job.
