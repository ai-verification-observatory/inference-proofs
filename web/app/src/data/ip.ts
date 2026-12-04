/* data/ip.json: the view reduced to what a card prints (iproofs.site.cards `summary`). Every figure is a value the
   board stores, copied with its unit, n and range, or null with the board's reason. Nothing here is computed. */
import { z } from 'zod/mini';

/* a board figure as a card holds it (app.py `fig`): a value, or none with the board's reason, as stored (`reason`,
   its null_reason: missing_input, not_applicable...) and in the site's words for it (`why`, "a number it is calculated
   from is missing"), which a card prints as the cause */
export const Figure = z
  .object({
    v: z.nullable(z.number()),
    unit: z.nullable(z.string()),
    n: z.nullable(z.number()),
    min: z.nullable(z.number()),
    max: z.nullable(z.number()),
    reason: z.optional(z.string()),
    why: z.optional(z.string()),
  })
  .check(
    z.refine((f) => (f.v === null) === (f.reason !== undefined && f.why !== undefined), {
      message: 'a figure holds a value, or none with its reason and the words for it',
    }),
  );
export type Figure = z.infer<typeof Figure>;
const Fig = z.nullable(Figure);

const SideFigures = z.object({
  serving_gpu_s: Fig,
  proving_gpu_s: Fig,
  proving_x: Fig,
  generation_gpu_s: Fig,
  total_gpu_s: Fig,
  total_x: Fig,
});

/* a row's prompt-side and reply-side figures (RFC-0018 CO-10), each beside its side's serving */
export const Sides = z.object({
  proving_core: z.nullable(z.string()),
  generation_core: z.nullable(z.string()),
  cause: z.nullable(z.string()),
  positions: z.nullable(z.object({ prompt: z.number(), reply: z.number(), source: z.string() })),
  prompt: SideFigures,
  reply: SideFigures,
  sessions: z.nullable(
    z.array(
      z.object({
        slot: z.nullable(z.number()),
        run_id: z.string(),
        prompt_generation: z.nullable(z.number()),
        reply_generation: z.nullable(z.number()),
        prompt_proving: z.nullable(z.number()),
        reply_proving: z.nullable(z.number()),
        cause: z.nullable(z.string()),
      }),
    ),
  ),
});
export type Sides = z.infer<typeof Sides>;

export const Check = z.object({
  id: z.string(),
  name: z.string(),
  /* iproofs.checks: HELD, FAILED, UNDECIDED */
  state: z.enum(['held', 'failed', 'undecided']),
  cause: z.nullable(z.string()),
  note: z.nullable(z.string()),
});
export type Check = z.infer<typeof Check>;

export const Criterion = z.object({
  id: z.string(),
  name: z.string(),
  ask: z.string(),
  /* iproofs.glyph: GREEN, AMBER, RED, HOLLOW */
  ink: z.enum(['green', 'amber', 'red', 'hollow']),
  /* null: the criterion is not decided (ink hollow) */
  step: z.nullable(z.string()),
  grade: z.string(),
  reason: z.nullable(z.string()),
});
export type Criterion = z.infer<typeof Criterion>;

const Session = z.object({
  slot: z.nullable(z.number()),
  run_id: z.nullable(z.string()),
  further_reply_gpu_s: z.nullable(z.number()),
  generation_gpu_s: z.nullable(z.number()),
  one_time_gpu_s: z.nullable(z.number()),
  session_gpu_s_per_reply: z.nullable(z.number()),
  proof_groups: z.nullable(z.array(z.number())),
});

export const System = z.object({
  id: z.string(),
  name: z.string(),
  rung: z.string(),
  repo: z.nullable(z.string()),
  commit: z.string(),
  configuration: z.string(),
  passed: z.boolean(),
  position: z.nullable(z.number()),
  standing: z.string(),
  checks: z.array(Check),
  checks_not_held: z.array(z.string()),
  criteria: z.array(Criterion),
  proving_x: Fig,
  total_x: Fig,
  proving_gpu_s: Fig,
  generation_gpu_s: Fig,
  total_gpu_s: Fig,
  usd_per_reply: Fig,
  tokens_per_gpu_s: Fig,
  replies_per_proof: z.nullable(z.number()),
  once: z.object({
    gpu_s: Fig,
    usd: Fig,
    mark_replies: Fig,
    setups: z.array(z.object({ gpu_seconds: z.number(), record: z.string(), setup_id: z.string() })),
  }),
  sides: z.nullable(Sides),
  verify_s: Fig,
  proof_bytes: Fig,
  gpu_util_pct: Fig,
  gpu_memory_mib: Fig,
  fidelity: z.object({
    percent: z.nullable(z.number()),
    interval: z.nullable(z.array(z.number())),
    n: z.nullable(z.number()),
    matched_leading_tokens: z.nullable(z.number()),
  }),
  proved_copy: z.object({ id: z.nullable(z.string()), words: z.nullable(z.string()), bits: z.nullable(z.number()) }),
  security_words: z.nullable(z.string()),
  sessions: z.array(Session),
  /* each a list: one value a distinct machine of the row's sessions */
  machine: z.object({
    gpu_model: z.nullable(z.array(z.string())),
    gpus_bound: z.nullable(z.array(z.number())),
    cpu_model: z.nullable(z.array(z.string())),
    verifier_cpus: z.nullable(z.array(z.number())),
    provider: z.nullable(z.array(z.string())),
  }),
});
export type System = z.infer<typeof System>;

export const Rung = z.object({
  id: z.string(),
  model: z.string(),
  publisher: z.string(),
  parameters_total: z.number(),
  parameters_active: z.number(),
  replies_per_session: z.number(),
  serving: z.object({
    gpu_s: Fig,
    usd_per_reply: Fig,
    tokens_per_gpu_s: Fig,
    gpu_model: z.nullable(z.string()),
    gpus: z.nullable(z.number()),
    concurrency: z.nullable(z.number()),
    cause: z.nullable(z.string()),
    ladder: z.array(z.object({ concurrency: z.number(), replies_per_gpu_s: z.number() })),
    prompt_gpu_s: Fig,
    reply_gpu_s: Fig,
    prompt_share: Fig,
  }),
  fidelity_copies: z.array(z.object({ id: z.string(), kind: z.string(), percent: z.nullable(z.number()) })),
  systems: z.array(System),
});
export type Rung = z.infer<typeof Rung>;

export const NotRun = z.object({ id: z.string(), name: z.string(), reason: z.string() });
export type NotRun = z.infer<typeof NotRun>;

export const IP = z.object({
  release: z.object({ id: z.string(), date: z.string(), board: z.string(), level_digest: z.string() }),
  request: z.object({ prompt_tokens: z.number(), output_tokens: z.number(), decoding: z.string() }),
  level: z.string(),
  usd_per_gpu_hour: z.number(),
  check_names: z.record(z.string(), z.string()),
  criteria_names: z.record(z.string(), z.string()),
  criteria_asks: z.record(z.string(), z.string()),
  grades: z.array(z.string()),
  rungs: z.array(Rung),
  not_run: z.array(NotRun),
});
export type IP = z.infer<typeof IP>;
