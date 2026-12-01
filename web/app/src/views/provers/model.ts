/* The Provers views' reading of the board (js/provers.js, the parts that touch no DOM): the site's own words, the orders
   of a hand, the measures of the axes and their scales, the rows of the ledger, the reasons of the systems not run.
   Every figure is read from the board; every sentence is the old file's own string. */
import type { Board, BoardSystem } from '../../app/board';
import { val } from '../../card/model';
import type { Criterion, NotRun, Rung, System } from '../../data/ip';
import { fmt, sig, whole } from '../../lib/format';
import type { Measure, Order } from './def';

export { val };
/* the first three words of a model's name: 'Llama 4 Maverick' */
export const short = (m: string): string => String(m).split(' ').slice(0, 3).join(' ');
export const clamp = (a: number, x: number, b: number): number => Math.max(a, Math.min(b, x));

/* ---------- the site's own words (web/index.html, web/checks.html "Order" and "Systems not run") ---------- */
export const SITE = {
  h1: 'Proved inference, by model size',
  /* web/learn.html: the site's own opening, whole, as the Learn hub prints it (VIEW.learn.lead) */
  lede: "Suppose an AI provider sends back a reply to your prompt. A proof of inference lets anyone check, without seeing the model's weights, that the reply really came from a model committed in advance.",
  models: 'Systems are never ranked across models.',
  notRun:
    'Systems without a row on the ladder are listed below with a single reason: the first criterion below that applies in their documentation, checked in order. Each entry cites and links the specific fact behind its classification.',
  reasons: [
    [
      'another kind of check',
      'Does not produce a cryptographic proof of inference; instead uses hardware attestation, re-execution, a dispute game, or an activation fingerprint.',
    ],
    [
      'a different statement',
      "Proves a different claim from Level 1's requirement that the reply is the committed model's greedy output for a prompt given to the verifier.",
    ],
    [
      'no public verifier',
      'No public repository to pin, or no standalone public program that verifies a stored proof against an externally supplied commitment (including provers and verifiers that only run together, or verifiers that read the commitment from inside the proof file).',
    ],
    [
      'licence',
      'No licence file at the repository root, or a licence granting no use rights. Licences permitting internal testing and evaluation cover our own runs, though they do not permit redistributing the software.',
    ],
    [
      'no configuration at the request',
      "No documented configuration proves a reply to Level 1's request on any Level 1 model.",
    ],
  ] as ReadonlyArray<readonly [string, string]>,
} as const;
/* on this page a system is a card, not a row: the first clause of the site's sentence, cut at its colon (the rest is the
   lede of the chapter of Rules the link under it opens) */
export const notRunLede = (): string =>
  `${(SITE.notRun.split(':')[0] ?? '').replace('without a row on the ladder', 'without a card')}.`;

/* ---------- by model: the orders of a hand ---------- */
type OrderDef = {
  name: string;
  /* the value a hand is sorted by, or null for the board's own order */
  by: ((s: System) => number | null) | null;
  /* the figure a filed card shows on its strip */
  lead: ((s: System) => number | null) | null;
  fmt: (v: number) => string;
};
export const ORDER: Record<Order, OrderDef> = {
  board: { name: 'Position', by: null, lead: (s) => val(s.proving_x), fmt: fmt.x },
  size: { name: 'Proof size', by: (s) => val(s.proof_bytes), lead: null, fmt: fmt.mb },
  verify: { name: 'Time to check', by: (s) => val(s.verify_s), lead: null, fmt: fmt.s },
};
/* the figure a filed card shows on its strip: the one its hand is ordered by (the position is read from the board, its
   figure is the lead) */
export function leadOf(s: System, k: Order): string | null {
  const o = ORDER[k];
  const f = o.lead ?? o.by;
  const v = f ? f(s) : null;
  return v == null ? null : o.fmt(v);
}
export function sorted(r: Rung, k: Order): System[] {
  const f = ORDER[k].by;
  if (!f) return r.systems.slice();
  return r.systems
    .map((s, i) => [s, i] as const)
    .sort((a, b) => {
      const x = f(a[0]);
      const y = f(b[0]);
      return Number(x == null) - Number(y == null) || (x ?? 0) - (y ?? 0) || a[1] - b[1];
    })
    .map((x) => x[0]);
}

/* A hand laid on the table: the cards shown, whether it is filed (open) or stacked with a pile, the strips' figures.
   per: the cards a row of the table holds. */
export type Hand = {
  shown: System[];
  n: number;
  stack: boolean;
  open: boolean;
  /* the count on the pile of a stacked hand, or 0 */
  more: number;
  rows: number;
  cols: number;
  /* the width of a hand of two lines or more, in cards across (its rows even), or 0 */
  across: number;
  lead: Map<string, string>;
};
export function hand(r: Rung, order: Order, openId: string | null, per: number): Hand {
  const list = sorted(r, order);
  const n = list.length;
  const stack = n > 2 * per;
  const open = stack && openId === r.id;
  const shown = stack && !open ? list.slice(0, Math.max(1, per - 1)) : list;
  const lines = Math.ceil(shown.length / per);
  const rows = open ? Math.ceil(n / Math.min(per, n)) : 0;
  const lead = new Map<string, string>();
  shown.forEach((s, i) => {
    const whole = !open || i % rows === rows - 1 || i === n - 1;
    const l = whole || !s.passed ? null : leadOf(s, order);
    if (l) lead.set(s.id, l);
  });
  return {
    shown,
    n,
    stack,
    open,
    more: stack && !open ? n - shown.length : 0,
    rows,
    cols: open ? Math.ceil(n / rows) : 0,
    across: !stack && lines > 1 ? Math.ceil(n / lines) : 0,
    lead,
  };
}
/* the cards a row of the table holds, its width W and a card's width cw (the gap is 16 px) */
export const perRow = (W: number, cw: number): number => Math.max(1, Math.floor((W + 16) / (cw + 16)));
/* the strip a filed card shows: a quarter of the card */
export const peekOf = (cw: number): number => Math.round(cw * (cw > 330 ? 0.254 : 0.268));

/* ---------- on two axes ---------- */
export type MeasureDef = {
  name: string;
  cap: string;
  get: (s: System) => number | null;
  fmt: (v: number) => string;
  tick: (t: number) => string;
  lin?: boolean;
};
export const MEAS: Record<Exclude<Measure, 'size'>, MeasureDef> = {
  proving: {
    name: 'Proving vs serving',
    cap: 'Proving one reply, times serving it',
    get: (s) => val(s.proving_x),
    fmt: (v) => fmt.x(v),
    tick: (t) => `${whole(t)}×`,
  },
  proof: {
    name: 'Proof size',
    cap: 'Proof of one reply, MB',
    get: (s) => {
      const b = val(s.proof_bytes);
      return b == null ? null : b / 1e6;
    },
    fmt: (v) => `${sig(v)} MB`,
    tick: (t) => `${whole(t)} MB`,
  },
  verify: {
    name: 'Time to check',
    cap: 'Checking one reply, seconds',
    get: (s) => val(s.verify_s),
    fmt: (v) => fmt.s(v),
    tick: (t) => `${whole(t)} s`,
  },
  fidelity: {
    name: 'Same tokens',
    cap: 'Reply tokens that match the original model’s, %',
    get: (s) => s.fidelity.percent ?? null,
    fmt: (v) => fmt.pct(v),
    tick: (t) => `${whole(t)} %`,
    lin: true,
  },
};
export const SIZE_NAME = 'Model size';

export type Tick = { at: number; t: string };
export type Scale = { pos: (v: number) => number; ticks: Tick[] };
/* a scale. The share of same tokens has one everywhere on the site: 60 % to 100 % (lower only when a value is under it).
   A log scale starts on a decade, so the foot of a plot has a value; across a panel it ends on one too. */
export function scaleOf(m: MeasureDef, vals: number[], across = false): Scale {
  if (!vals.length) return { pos: () => 0.5, ticks: [] };
  const mn = Math.min(...vals);
  const mx = Math.max(...vals);
  const ticks: Tick[] = [];
  if (m.lin) {
    const lo = Math.min(60, Math.floor(mn / 10) * 10);
    const hi = 100;
    for (let t = lo; t <= hi + 0.01; t += 10) ticks.push({ at: (t - lo) / (hi - lo), t: m.tick(t) });
    return { pos: (v) => (v - lo) / (hi - lo), ticks };
  }
  const lo = Math.floor(Math.log10(mn) + 1e-9);
  let hi = across ? Math.ceil(Math.log10(mx) - 1e-9) : Math.log10(mx) + 0.3;
  if (hi - lo < 1) hi = lo + 1;
  for (let e = lo; e <= Math.floor(hi + 1e-9); e++) ticks.push({ at: (e - lo) / (hi - lo), t: m.tick(10 ** e) });
  return { pos: (v) => (Math.log10(v) - lo) / (hi - lo), ticks };
}

/* ---------- side by side: the rows of the ledger ---------- */
/* a value of a row: a figure with its unit (and its number, for a bar), a word where a figure is missing, or one of the
   pieces the row draws (a model's chip, a standing, a grade and its cell) */
export type Value =
  | { t: string; n: number }
  | { nil: string }
  | { chip: Rung }
  | { standing: BoardSystem }
  | { grade: Pick<Criterion, 'grade' | 'ink' | 'step'> };
export type Row = {
  k: string;
  part: string;
  name: string;
  /* the two models: a band on each side of the name */
  ends?: boolean;
  sep?: boolean;
  /* a value as a length, in the model's ink, when the two provers share one model */
  bar?: boolean;
  get?: (s: BoardSystem) => Value;
  /* the row whole: one model for the two */
  whole?: { both: boolean; rung: Rung };
  under?: { models: true } | { miss: BoardSystem[] };
};
/* what keeps a prover from passing: the checks failed, the checks still open (the card's words) */
export function missing(s: BoardSystem, st: { detail: string; open: string }): string {
  if (s.passed) return st.detail;
  const failed = s.checks.filter((c) => c.state === 'failed');
  const und = s.checks.filter((c) => c.state !== 'held' && c.state !== 'failed');
  const bits: string[] = [];
  if (failed.length) bits.push(`${failed.map((c) => c.name).join(', ')} failed`);
  if (und.length) bits.push(`${und.map((c) => c.name).join(', ')} ${st.open}`);
  return bits.join('; ');
}
const num =
  (get: (s: BoardSystem) => Parameters<typeof val>[0], f: (v: number) => string, w?: string) =>
  (s: BoardSystem): Value => {
    const v = val(get(s));
    return v == null ? { nil: w || 'not measured' } : { t: f(v), n: v };
  };
/* the rows: one row a quantity, one unit a quantity */
export function ledgerRows(ip: Board['ip'], a: BoardSystem | null, b: BoardSystem | null): Row[] {
  const one = !!a && !!b && a.rungRef === b.rungRef;
  const rows: Row[] = [];
  const any = a || b;
  if (a && b && !one) {
    rows.push({
      k: 'model',
      part: 'model',
      name: 'Model',
      ends: true,
      get: (s) => ({ chip: s.rungRef }),
      under: { models: true },
    });
    rows.push({
      k: 'serving',
      part: '',
      name: 'Serving, GPU time',
      get: num((s) => s.rungRef.serving.gpu_s, fmt.gpus),
    });
  } else if (any) rows.push({ k: 'model', part: 'model', name: '', whole: { both: !!(a && b), rung: any.rungRef } });
  rows.push({
    k: 'standing',
    part: 'standing',
    name: `Our ${any ? any.checks.length : Object.keys(ip.check_names).length} checks`,
    get: (s) => ({ standing: s }),
    under: { miss: [a, b].filter((s): s is BoardSystem => !!s && !s.passed) },
  });
  rows.push({
    k: 'proving',
    part: 'proving',
    sep: true,
    name: 'Proving vs serving',
    get: num((s) => s.proving_x, fmt.x),
    bar: one,
  });
  rows.push({
    k: 'rpp',
    part: 'replies-per-proof',
    name: 'Replies per proof',
    get: (s) =>
      s.replies_per_proof == null ? { nil: 'not stated' } : { t: String(s.replies_per_proof), n: s.replies_per_proof },
  });
  rows.push({ k: 'total', part: 'total', name: 'Cost vs serving', get: num((s) => s.total_x, fmt.x), bar: one });
  rows.push({ k: 'once', part: 'one-time', name: 'One-time work', get: num((s) => s.once.gpu_s, fmt.gpuh), bar: one });
  rows.push({ k: 'size', part: 'proof-size', name: 'Proof size', get: num((s) => s.proof_bytes, fmt.mb), bar: one });
  rows.push({ k: 'verify', part: 'verify-time', name: 'Time to check', get: num((s) => s.verify_s, fmt.s), bar: one });
  rows.push({
    k: 'fidelity',
    part: 'fidelity',
    name: 'Same tokens',
    get: (s) =>
      s.fidelity.percent != null ? { t: fmt.pct(s.fidelity.percent), n: s.fidelity.percent } : { nil: 'not measured' },
  });
  Object.entries(ip.criteria_names).forEach(([id, name], i) => {
    rows.push({
      k: `c-${id}`,
      part: `criterion:${id}`,
      name,
      sep: !i,
      get: (s) => {
        const c = s.criteria.find((x) => x.id === id);
        return c ? { grade: c } : { nil: 'not stated' };
      },
    });
  });
  return rows;
}

/* ---------- the systems not run: their reasons, in the site's order, then any other the board holds ---------- */
export function reasons(notRun: readonly NotRun[]): { reason: string; def: string; list: NotRun[] }[] {
  const by = new Map<string, NotRun[]>();
  for (const n of notRun) {
    const l = by.get(n.reason);
    if (l) l.push(n);
    else by.set(n.reason, [n]);
  }
  const known = SITE.reasons.filter(([k]) => by.has(k));
  const rest = [...by.keys()].filter((k) => !SITE.reasons.some((r) => r[0] === k)).map((k) => [k, ''] as const);
  return [...known, ...rest].map(([reason, def]) => ({ reason, def, list: by.get(reason) ?? [] }));
}
