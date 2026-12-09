# zkvm-inference adapter

[zkvm-inference](https://github.com/darshankabariya/zkvm-inference) proves that the integer version of a model
gave this reply to this prompt under greedy decoding. The model runs as an ordinary Rust program inside SP1, an
unmodified general-purpose zkVM, with every matrix product checked in the guest program. A verifier with no GPU and no
weights checks the proof. This adapter runs it on Level 1's GPT-2 rung, workload `l1-gpt2-p512-o512`. Upstream is
licensed MIT or Apache-2.0
([`LICENSE-MIT`](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/LICENSE-MIT),
[`LICENSE-APACHE`](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/LICENSE-APACHE)).

Upstream is pinned at `b428baf966918c88d967ab99ba1d1b359343deef`, the merge commit of upstream's pull request #38,
which tracks the two guest programs the build needs (`programs/`). Every link below is at that commit, except two
records added upstream after it, at `124c4885255a04ddef09c5b463dfc9f2e4acb21d` (`crates/`, `convert/` and `programs/`
are the same there). The adapter, the claim card and `properties.yaml` were audited against that commit on
2026-12-03: [`AUDIT.md`](AUDIT.md).

## Subcommands and upstream calls

| Subcommand | Upstream tools and every argument (at the pin) |
|---|---|
| `info` | none |
| `setup` | none. Everything the steps need depends on the weights, so `commit` makes it. A session that reuses a setup restores `/io/state` after `setup` and refuses one that holds files (`harness/src/iproofs/setups.py`) |
| `commit` | `python3 -m intgpt2.convert --model /models/model.safetensors --config /models/config.json --calibration <convert>/calibration/calibration.tokens.txt --out /io/state/gpt2-int.bin --report /io/state/gpt2-int.bin.report.json`, as [`scripts/m1-setup.sh` L91-L92](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/scripts/m1-setup.sh#L91-L92) calls it, recording the SHA-256 of the two files it read in `/io/state/converted.json`; then `intgpt2 commit --weights /io/state/gpt2-int.bin`, which prints the model commitment, the SHA-256 of the integer weights file ([INTEGRATION.md L64-L68](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L64-L68)). With `setup_state` (a reused setup), the restored `/io/state` must hold the file converted from these model files, and it must hash to the setup's commitment; nothing is converted |
| `prove` | first, for every request `i`, between the marks `generation.start` and `generation.end` (§4.3): `intgpt2 make-request --weights W --tokens /io/work/prompt-i.txt --id ri --prompt 512 --new 512`; then, a request at a time: `intgpt2 witness --weights W --request /io/work/request-i.txt --out /io/work/hints.bin`, then `intgpt2-sp1 prove --prover cuda --weights W --request /io/work/request-i.txt --hints /io/work/hints.bin --proof /io/proofs/.tmp-req-i/reply.proof` ([INTEGRATION.md L83-L90](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L83-L90); [crates/README.md L359-L390](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/crates/README.md#L359-L390)). The environment carries the three SP1 settings of upstream's recorded proving configuration: `SP1_WORKER_VERIFY_INTERMEDIATES=false SP1_WORKER_USE_FIXED_PK=true SP1_WORKER_NUM_CORE_WORKERS=8` ([INTEGRATION.md L130-L138](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L130-L138)). The first turns off SP1's check of each shard proof inside the prover; the final proof is still verified there and by `verify`. `TMPDIR` is `/io/work/tmp` (see [Machine needs](#machine-needs)) |
| `verify` | `intgpt2-verify --proof <proof_dir>/reply.proof --request /io/verify/request.txt --commitment <commitment_id>`. The request file is written from the harness's prompt, claimed reply and commitment ([INTEGRATION.md L142-L152](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L142-L152)) |
| `perturb` (§6.2) | the converter (as in `commit`) on W and on W′, and `intgpt2 commit` on both integer files. See [The MODEL check's weight change](#the-model-checks-weight-change-perturb) |
| `score` (§7.5) | `intgpt2 greedy --weights W --tokens /io/work/score.tokens.txt --new N` ([crates/README.md L226](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/crates/README.md#L226)), on one sequence: the prompt, then the reply's first `t` tokens, with `N` the positions left. The tokens it prints are the integer model's choices at positions `t`, `t + 1`, and so on for as long as they equal the reply's own, and at the first position where they differ; the step keeps those and asks again from the position after it. Upstream has no single teacher-forced command at the pin; this gives, at each position, the token a call on that position's prefix alone prints (checked on prompt 0 of the level's GPT-2 rung at all 512 positions). The command prints token ids and no probability: `top_k` must be 0, and KL prints "not measured". Nothing is proved |

Not built:
- `logprobs`. llama.cpp cannot load the committed file, so KL prints "not measured".
- `mutate_reply` (§6.2). Not needed: the verifier takes the claimed reply as an input.

## Verdict mapping

The verifier prints its verdict, `VERIFIED` or `REFUSED` with a word and the reason, and exits 0, 1, or 2 if it
could not start ([crates/README.md L404-L425](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/crates/README.md#L404-L425)). The adapter reads the
verdict from the first line of standard output that is `VERIFIED` or starts with `REFUSED `: nothing before it
comes from the proof file, and a reason can quote the file over more than one line. `raw_last_line` is the last
line, cut to the schema's 4,096 characters.

| Exit | Verdict line | Verdict |
|---|---|---|
| 0 | `VERIFIED` | `accept` |
| 1 | `REFUSED <word>: ...`, where the word is `file`, `version`, `kind`, `shape`, `program`, `exit-code`, `public-values`, `proof`, `not-a-claim`, `claim-mode`, `claim-commitment`, `claim-semantics`, `claim-prompt`, `claim-reply` or `claim-requests` ([INTEGRATION.md L155-L156](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L155-L156)) | `reject` |
| 1 | `REFUSED request: ...` (the request file names another commitment than `--commitment`; only the adapter writes it) | `invalid_call` |
| 2 | could not start (for example, no proof file) | `invalid_call` |
| other | anything else | the adapter exits non-zero (no verdict guessed) |

`tests/fixtures/verifier` has a real output for each row except the last, captured on upstream's release proof
of GPT-2 124M, and one refusal whose reason runs over two lines. Its README has the commands.

## Commitment, verifier files and prover files

- **`commitment_id`.** The 64 hex digits that `intgpt2 commit` prints: the SHA-256 of the integer weights file.
- **`verifier_files`.** `commitment.txt`, which holds that commitment and the semantics identifier `intgpt2-v1`.
  `verify` checks the file against `commitment_id`; the verifier itself needs nothing else.
- **`prover_files`.** The integer weights file, 128,057,104 bytes for GPT-2 124M on upstream's development machine
  (measured upstream).
- **Proof directory.** One part, `reply.proof` (about 1.28 MB, measured upstream), read whole by the verifier.

The converter uses floating point, so another machine may write a file that differs in a few integers, with
another commitment
([INTEGRATION.md L70-L72](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L70-L72)).
Every step of a session reads the file `commit` wrote, so a session is consistent with itself.

## Values for `system.yaml`

- `granularity: request`, `tokens_covered: prompt_plus_output`. One proof per request, covering its prompt and its
  512 reply tokens.
- `incremental_proofs: true`, `steady_boundary: first_proof`, `steady_approximate: false`. Requests are proved one
  after another, and each proof is released when its `prove` call ends.
- `deterministic_proofs: false`. Upstream does not state whether two proofs of one request are equal.
- `verify_reads: all`. The one part is read whole.
- `forbidden_flags: --any-program, --unchecked`. "Two options and a command exist only for the tests of the
  verifier, which must refuse what they make"
  ([crates/README.md L392-L394](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/crates/README.md#L392-L394)).
  The adapter passes neither and refuses a call that carries one before it starts
  (STANDARD.md §13, weakening flags). The command, `prove-elf`, is not a flag, and the adapter never calls it.
  No weakened-prover control is registered: with honest inputs, `--unchecked` gives an ordinary proof.

### One proof per request

Upstream can prove a batch of 1 to 256 requests in one proof
([INTEGRATION.md L96-L103](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L96-L103)).
This adapter proves one request a proof, because:
- a proof entry has one `request_index` (`schema/adapter-out/1.schema.json`);
- `verify` takes one prompt and one reply;
- the harness times each proof's release on its own;
- upstream finds that batching full requests gains little: 1.11 times less prover gas each for two requests of
  512 + 512 in SP1's executor (derived upstream; same link).

## Image and toolchain versions

All versions are upstream's own: Rust 1.99.0, as `scripts/m5-gpu-setup.sh` installs it; protoc 29.4; SP1's GPU
server 6.10.0, SHA-256 checked; SP1 6.10.0 through `crates/sp1/Cargo.lock`; NumPy 2.5.5 and safetensors 0.8.0, from
`convert/uv.lock`. Every download is pinned: by SHA-256 in `inputs.lock`, through a `Cargo.lock`, or, for the
Ubuntu packages, at an exact version (PIN-5).

## CPU binding

Upstream gives no binding advice beyond the number of SP1's core workers (8), and the harness's binding is used as
it is. Upstream finds the CPUs matter
([INTEGRATION.md L204-L206](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L204-L206)).

## Deviations from upstream's measuring setup

- **The machine.** Upstream measured on one NVIDIA L40S, in a container allowing 40.96 CPUs; `prover-h200-hosted`
  binds 15 CPUs on an H200 (see [Expected run times](#expected-run-times)).
- **The guest programs.** They are not built here: upstream's `programs/` files, checked against `program.txt` by
  `scripts/place-programs.sh`, with `SP1_SKIP_PROGRAM_BUILD=true`. This is upstream's documented route without
  SP1's toolchain ([programs/README.md](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/programs/README.md)).
  The build then requires `intgpt2-sp1 program` to name the recorded file.
- **The converter's Python.** Upstream's converter runs under the image's Python 3.12, with the NumPy and safetensors
  wheels unpacked beside it; upstream makes a uv environment with Python 3.14 and the `float` extra instead
  ([scripts/m1-setup.sh L59](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/scripts/m1-setup.sh#L59)).
  The converter needs NumPy and, to read the model, safetensors
  ([floatmodel.py L16](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/convert/intgpt2/floatmodel.py#L16));
  the extra's PyTorch and transformers serve upstream's float reference, which the adapter does not run.
- **The base image.** CUDA 12.9 (that of `systems/sash`), where upstream needs 12.8 or newer.
- **`TMPDIR`.** `/io/work/tmp`, where upstream's `scripts/m5-gpu-run.sh` leaves it unset, so that SP1 uses `/tmp`
  (see [Machine needs](#machine-needs)).

## Machine needs

- **The GPU.** SP1 6.10.0 starts its GPU server with `CUDA_VISIBLE_DEVICES=0`, whatever the prover inherits
  (sp1-cuda 6.10.0, `src/server.rs` L38). So `prove` refuses to start when another GPU is bound: a hosted run binds
  GPU 0 (`--gpu 0`). In a container, the bound GPU is device 0.
- **`/dev/shm`.** On x86-64 Linux, SP1's executor keeps the guest's memory in `/dev/shm`. Upstream's set-up refuses
  a machine with less than 4 GiB there, an estimate
  ([scripts/m5-gpu-setup.sh L19-L23](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/scripts/m5-gpu-setup.sh#L19-L23)).
  A container needs that much; Docker gives 64 MiB unless `--shm-size` is passed.
- **`/tmp`.** SP1 6.10.0 writes its native executor into the temporary folder (`TMPDIR`, else `/tmp`) and runs it
  from there
  ([sp1-findings.md L1441-L1458](https://github.com/darshankabariya/zkvm-inference/blob/124c4885255a04ddef09c5b463dfc9f2e4acb21d/research/evidence/sp1-findings.md#L1441-L1458)),
  and Docker mounts `--tmpfs` with `noexec` unless told otherwise. So `prove` sets `TMPDIR` to `/io/work/tmp`, as
  the `deepprove` and `flashprove` adapters place theirs under `/io`.
- **The verifier** needs no GPU: 0.36 s for this proof on a laptop (measured upstream, one run).

## Expected run times

**What upstream measured, for one request of 512 + 512 on GPT-2 124M** (one NVIDIA L40S, a container allowing
40.96 CPUs, SP1's released GPU server and the three settings above, 28 Nov 2026):
- proving: 2,466.357 s;
- key set-up: about 11 s more;
- peak resident memory of SP1's GPU server: 32,781,357,056 bytes;
- GPU memory: at most 27,347 MiB;
- proof: 1,276,763 bytes.

All measured upstream, one proof
([INTEGRATION.md L162-L181](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L162-L181)).

**One request of the rung through this adapter's entrypoint** (one rented NVIDIA H200, the Dockerfile's steps run
natively, the prover bound to 15 CPUs as `prover-h200-hosted` binds them, 2 Dec 2026; measured, one run,
[record](https://github.com/darshankabariya/zkvm-inference/blob/124c4885255a04ddef09c5b463dfc9f2e4acb21d/research/runs/adapter-rehearsal.md)):
- `prove`: 2,680.421 s, of which the phase `proving` took 2,653.367 s; the proof is 1,276,763 bytes;
- `verify`: `accept` in 0.217 s on a CPU, and strace shows no weights file opened;
- the reply equals the one made on a laptop at all 512 positions, and `perturb` gave the laptop's two digests;
- `/dev/shm`: 3.34 GiB at the sampled peak (sampled every 15 s).

**A session of five requests on `prover-h200-hosted` has not been run.** At that rate it would take about
3.7 GPU-hours of proving, about 20 USD at 5.345 USD per GPU-hour, under the session cap of 40 USD (projected
from one request).

## Level 1

### The reply (§2)

`make-request` writes the integer model's own greedy reply. A reply that is not exactly it makes the guest stop,
with no proof ([INTEGRATION.md L79-L81](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/INTEGRATION.md#L79-L81)).
An end token (50256) does not stop it, and the statement covers every one of the 512 reply tokens
([SPEC-0001 L34-L35](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/specs/SPEC-0001-claim.md#L34-L35)).
`prove` makes every reply before the first proof, between the marks `generation.start` and `generation.end`
(§4.3), so the harness times generation itself. Each release after the marks is one request's witness and proof.

### P1 (§6.2)

The harness hands `prove` the honest state of `commit` with `/models` = W′.
1. `prove` hashes `/models` and finds it is not what `commit` converted.
2. It converts W′ into `/io/work/other-gpt2-int.bin` and proves with that.
3. The proof's claim names W′'s commitment, so `verify` against W's commitment refuses it (`claim-commitment`).

`prove` warns of both steps; it does not refuse.

### The MODEL check's weight change (`perturb`)

The level's change (`levels/L1.yaml`, `systems.zkvm-inference.model_change`), on a CPU:
1. Take row 0 of block 0's integer attention matrix: column 0 of `h.0.attn.c_attn.weight`, since the converter
   quantises the transpose.
2. In that row, find the entry whose int8 code moves by one, toward zero, in the fewest F32 steps. The row's
   largest entry is never moved, so the row's scale (its largest magnitude over 127) stays
   ([convert.py L27-L32](https://github.com/darshankabariya/zkvm-inference/blob/b428baf966918c88d967ab99ba1d1b359343deef/convert/intgpt2/convert.py#L27-L32)).
3. Write that one F32 value into a copy of `/models`.
4. Convert W and W′ with upstream's converter. Exactly one byte of the two integer files may differ, by that code;
   otherwise `perturb` stops.
5. The digests are the two files' commitments, as printed by `intgpt2 commit`.

A run without `--level` gets the harness's generic change instead: one step of element 0 of the tensor whose
name comes first among those of at least 1,024 elements, `h.0.attn.bias`. The converter never reads it, so W′
has W's commitment: C3 stops ("mutated input is identical to the original") and P1's proof is accepted. The
MODEL check needs the level's change.

### Fidelity

At the pin, upstream's integer GPT-2 replies scored a mean of 238.7 of 512 matched leading tokens against a
llama.cpp F32 reference, on this rung's 15 prompts, with this repository's `ref-fidelity` entrypoint and
`iproofs.fidelity` (measured by upstream's maintainer on a laptop, n = 15). It is not a fidelity run of this
project, and it does not count.

## Open items

- **The image is built and has run nothing.** The `images` workflow built it on 2026-12-04 (run 47231696372,
  adapter commit `8877ec00`), and `system.yaml` pins its digest. No GPU has run it yet.
- **No session has run through the harness.** One request ran through this entrypoint outside it (see
  [Expected run times](#expected-run-times)).
- **Level 1.** This change adds no entry to `levels/L1.yaml` or to the workload's `systems` list; that entry is a
  separate commit.

## Tests

`uv run pytest systems/zkvm-inference/tests` runs on a CPU: every upstream process is `tests/zkvm_stub.py`, and
`tests/fixtures/verifier` holds the real verifier's own output (see [Verdict mapping](#verdict-mapping)).
`uv run iproofs level check` passes.

## Plan

[`plan.yaml`](plan.yaml) is this system's plan (STANDARD.md §10): for each of the 20 figures of §4.2 and each of the six checks, the upstream command at the pin, the record field it fills and the evidence (a test or a stored run); the time limit of every call per profile (§10.2); and the campaign's jobs. `uv run iproofs plan check systems/zkvm-inference/plan.yaml` prints each limit beside the slowest stored call it guards, each job's cost and the campaign's total, and names every entry still empty. No paid job launches while an entry it rests on is empty (§13).

- Sessions run on `prover-h200-hosted`; every timed verify runs on `verifier-cpu-hosted` (§6.4).
- Generation is timed by the harness between the adapter's generation marks (§4.3).
- Setup makes nothing: the commitment is the weights files' sha256, so setup output is deterministic.
- Each counted session keeps its proofs and commits W′ in the same job for P1.
