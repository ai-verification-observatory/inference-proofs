/* Cost, one fold down: how the figures were taken (the serving run, the proving sessions, the split, the verifier's
   host, the files of a proof, where it ran, the GPU's price), the two sides as a table, the replies served at once, and
   each figure's record with RFC-0004's labels. */

import { val } from '../../card/model';
import type { Figure } from '../../data/ip';
import { type Ctx, figureOf } from './ctx';
import { count, type Kind, num, plain, plural, short, sig, span, vfig, vunit } from './figures';
import { runName } from './names';

const first = <V>(a: readonly V[] | null | undefined): V | undefined => (a ?? [])[0];
const ENGINE_NAME: Readonly<Record<string, string>> = { vllm: 'vLLM' };

/* the serving run: the release, the engine, the GPUs and the load, and its run record */
export type Serving = { words: string; run: { path: string; name: string } | null };
function serving(c: Ctx): Serving | null {
  const { vr, view } = c;
  const b = vr?.baseline ?? {};
  if (!b.release) return null;
  const eng = view.engine;
  const C = view.constants ?? {};
  const engine = eng ? `, ${ENGINE_NAME[eng.name] ?? eng.name} ${eng.version}` : '';
  return {
    words: `${b.release.publisher}’s ${b.release.precision} release${engine}, ${b.gpus} × ${b.gpu}, full load at ${count(b.concurrency ?? 0)} concurrent requests${C.timed_batches ? ` · n = ${C.timed_batches} timed batches` : ''}${b.run_id ? ', 1 run (' : ''}`,
    run: b.run_id
      ? { path: `results/${view.release?.id}/ref-serve/${b.run_id}/run.json`, name: runName(b.run_id) }
      : null,
  };
}
/* the proving sessions: the GPUs rented and given to the job, and the sessions, on each side of the word of the
   glossary */
function proving(c: Ctx): { before: string; after: string } | null {
  const { row, vr, gpu } = c;
  const m = row?.machine ?? {};
  const vis = first(m.gpus_visible);
  const bound = first(m.gpus_bound);
  if (bound == null) return null;
  const gpus =
    vis != null && vis !== bound ? `${vis} × ${gpu} rented, ${bound} given to the job and priced` : `${bound} × ${gpu}`;
  return { before: `${gpus}, ${m.sessions} `, after: ` of ${count(vr?.requests_per_session ?? 0)} replies` };
}
/* where generation was split from proving */
function split(c: Ctx): string {
  const sp = c.row?.further_split ?? {};
  if (sp.source === 'generation_marks') return 'generation from the system’s own generation phase';
  if (sp.source !== 'adapter_phases') return '';
  const sessions = sp.sessions ?? [];
  const within = sp.tolerance != null ? `, within ${plain(sp.tolerance * 100)} %` : '';
  const sums = sessions.length
    ? `; its phases sum to ${sessions.map((x) => `${sig(x.phases_seconds)} s of ${sig(x.prove_call_seconds)} s`).join(', ')} of the timed prove call${within}`
    : '';
  return `generation as the adapter reports it${sp.phase ? ` (its ${sp.phase} phase)` : ''}${sums}`;
}
/* the program that verifies, where it ran and how long it took */
function verifying(c: Ctx): { program: string; words: string } | null {
  const { s, row } = c;
  const st = row?.statement ?? {};
  const m = row?.machine ?? {};
  if (!st.program) return null;
  const cpus = first(m.verifier_cpus);
  const untimed = st.untimed ?? [];
  return {
    program: st.program,
    words: [
      cpus ? ` on ${cpus} CPUs of an ${first(m.cpu_model)}` : '',
      first(m.verifier_host) === 'same_as_prover' ? ', the prover’s host' : '',
      first(m.verify_gpu_visible) === false ? ', no GPU visible' : '',
      val(s.verify_s) != null ? ` · ${span(s.verify_s, 's')}, the sessions’ means` : '',
      untimed.length ? ` · ${untimed.join(', ').replace(/^t/, 'T')}: not timed in the sessions` : '',
    ].join(''),
  };
}
/* the files a proof is released as */
function size(c: Ctx): { words: string; files: string } | null {
  const parts = c.row?.statement?.proof_parts ?? [];
  if (!parts.length) return null;
  return {
    words: `the bytes of the ${plural(
      parts.reduce((a, p) => a + p.count, 0),
      'file',
    )} a proof is released as, as written: `,
    files: parts.map((p) => `${p.count > 1 ? `${p.count} × ` : ''}${p.kind}`).join(', '),
  };
}
/* where it ran: the providers, the image and the two commits */
function ran(
  c: Ctx,
): { providers: string; image: string | null; harness: string | null; adapter: string | null } | null {
  const m = c.row?.machine ?? {};
  if (!(m.provider ?? []).length) return null;
  const img = first(m.image);
  const sha = img ? /([^/@]+)@sha256:(\w{8})/.exec(img) : null;
  return {
    providers: (m.provider ?? []).join(', '),
    image: sha ? `${sha[1]}@sha256:${sha[2]}` : null,
    harness: first(m.harness_commit) ?? null,
    adapter: first(m.adapter_commit) ?? null,
  };
}

export type Conditions = {
  serving: Serving | null;
  proving: { before: string; after: string } | null;
  split: string;
  /* writing: the page's words (markup) and the figure per reply token */
  writing: { html: string | null; fig: { n: string; tail: string } | null } | null;
  verifying: { program: string; words: string } | null;
  size: { words: string; files: string } | null;
  ran: ReturnType<typeof ran>;
  price: { n: string; words: string } | null;
};
export function conditions(c: Ctx): Conditions {
  const { d, view } = c;
  const gt = vfig(figureOf(c, 'generation_gpu_seconds_per_reply_token'));
  const html = d?.cost?.generation || null;
  const p = view.price?.usd_per_gpu_hour;
  return {
    serving: serving(c),
    proving: proving(c),
    split: split(c),
    writing:
      html || gt
        ? {
            html,
            fig: gt
              ? { n: gt.num, tail: `${gt.unit}${gt.range ? ` · ${gt.range}` : ''}${gt.n ? ` · n = ${gt.n}` : ''}` }
              : null,
          }
        : null,
    verifying: verifying(c),
    size: size(c),
    ran: ran(c),
    price: p ? { n: sig(p.value), words: `USD/GPU-h · as of ${view.price?.date}` } : null,
  };
}
export const commitWords = (x: string): string => short(x, 8);

/* ---------------- the two sides as a table: every figure of each side, one unit a column ---------------- */
const SIDE_COLS = [
  ['Served', 'GPU-s', 'serving_gpu_s', 'gpus'],
  ['Proving', 'GPU-s', 'proving_gpu_s', 'gpus'],
  ['Proving vs serving', '×', 'proving_x', 'x'],
  ['Writing', 'GPU-s', 'generation_gpu_s', 'gpus'],
  ['One more proved reply', 'GPU-s', 'total_gpu_s', 'gpus'],
  ['Cost vs serving', '×', 'total_x', 'x'],
] as const;
export type SideCell = { l: string; u: string; n: string | null; range: string | null };
export type SidesTable = {
  head: string;
  cols: { name: string; unit: string }[];
  rows: { name: string; cells: SideCell[] }[];
  cause: string | null;
};
const cell = (o: Figure | null, kind: Kind, l: string, u: string): SideCell => {
  const v = val(o);
  if (v == null || !o) return { l, u, n: null, range: null };
  const lo = o.min != null ? num(o.min, kind) : null;
  const hi = o.max != null ? num(o.max, kind) : null;
  return { l, u, n: num(v, kind), range: lo != null && hi != null && lo !== hi ? `${lo} to ${hi}` : null };
};
export function sidesTable(c: Ctx): SidesTable | null {
  const sd = c.s.sides;
  if (!sd) return null;
  const sides = [
    ['Reading the prompt', sd.prompt],
    ['Writing the reply', sd.reply],
  ] as const;
  return {
    head: c.d?.cost?.sides_head || 'Reading the prompt and writing the reply',
    cols: SIDE_COLS.map(([name, unit]) => ({ name, unit })),
    rows: sides.map(([name, o]) => ({ name, cells: SIDE_COLS.map(([l, u, k, kind]) => cell(o[k], kind, l, u)) })),
    cause: sd.cause ? `none: ${sd.cause}` : null,
  };
}

/* ---------------- replies served at once, one row a load ---------------- */
export type Load = { key: number; n: string; full: boolean; rate: string; w: number };
export function ladder(c: Ctx): { head: string; loads: Load[] } | null {
  const L = c.s.rungRef.serving.ladder;
  if (!L.length) return null;
  const max = Math.max(...L.map((l) => l.replies_per_gpu_s));
  const full = c.s.rungRef.serving.concurrency;
  return {
    head: `Replies served at once, ${plural(L.length, 'load')}`,
    loads: L.map((l) => ({
      key: l.concurrency,
      n: `${count(l.concurrency)}${l.concurrency === full ? ' ' : ''}`,
      full: l.concurrency === full,
      rate: sig(l.replies_per_gpu_s),
      w: l.replies_per_gpu_s / max,
    })),
  };
}

/* ---------------- each figure's record ---------------- */
/* a record's key in the page's names */
const nameOf = (k: string): string =>
  k
    .replace(/_/g, ' ')
    .replace(/\bgpu\b/g, 'GPU')
    .replace(/\busd\b/g, 'USD')
    .replace(/^further reply\b/, 'one more proved reply:')
    .replace(/:$/, '')
    .replace(/\bgeneration\b/g, 'writing')
    .replace(/^((?:one more proved reply: |session )?)multiple$/, '$1cost vs serving')
    .replace(/\bmultiple$/, 'vs serving');
export type RecordRow = {
  /* the row's figures, then the sides' (a key may be in both) */
  key: string;
  name: string;
  n: string | null;
  nil: string;
  unit: string;
  range: string;
  count: string;
  scope: string;
  grade: string;
  tier: string;
  source: string | null;
};
export function records(c: Ctx): RecordRow[] | null {
  const { row, gpu } = c;
  if (!row?.figures) return null;
  const list = [
    ...Object.entries(row.figures).map(([k, f]) => ({ at: 'row', k, f })),
    ...Object.entries(row.sides?.figures ?? {}).map(([k, f]) => ({ at: 'sides', k, f })),
  ];
  return list.map(({ at, k, f }) => {
    const v = vfig(f);
    return {
      key: `${at}:${k}`,
      name: nameOf(k),
      n: v ? v.num : null,
      nil: (f.null_reason || 'none').replace(/_/g, ' '),
      unit: f.unit === 'token/gpu_s' ? `tokens/s per ${gpu}` : vunit(f.unit)[0],
      range: v?.range ?? '',
      count: f.n == null ? '' : String(f.n),
      scope: f.scope || '',
      grade: f.grade || '',
      tier: f.tier || '',
      source: f.source || null,
    };
  });
}
