/* Cost's three drawings, as places and words: GPU time to scale (the one-time work, one tick a reply, one reply
   enlarged in its parts), proving vs serving on a log scale (reading the prompt, writing the reply, the whole reply),
   and tokens per second, proved and served. A place is a share of the drawing's width (0 to 1). */

import { val } from '../../card/model';
import type { Figure } from '../../data/ip';
import type { Ctx } from './ctx';
import { count, nilWord, num, sig, span } from './figures';
import { fill } from './grading';
import { logScale, logTicks, type Tick } from './scale';

/* ---------------- GPU time to scale ---------------- */
/* the one-time work to scale beside the replies after which it is a set share of the total: one tick a reply up to
   400 replies, a filled strip beyond */
export type OnceScale = {
  kind: 'scale';
  once: string;
  per: string;
  label: string;
  /* the one-time work's share of the width, and one reply's */
  w0: number;
  wr: number;
  /* the replies drawn as ticks (1 to n), or null for a filled strip */
  ticks: number[] | null;
};
/* one reply alone: the one-time work in words (its figure in GPU-h, or why there is none) */
export type OnceWords = { kind: 'reply'; once: { n: string } | { nil: string } };
/* a leader from a part of the reply to the column of its figure: straight down, or by an elbow at y */
export type Lead = { col: 1 | 2; elbow: { mid: number; y: number; lo: number; hi: number } | null };
export type Reply = {
  label: string;
  served: boolean;
  /* proving's share of the reply, and writing's after it */
  prov: number | null;
  gen: { x: number; w: number } | null;
  leads: Lead[];
};
export type OnceView = { top: OnceScale | OnceWords; reply: Reply };

/* a leader goes straight down where the figure's column starts under its part, and by an elbow where it does not */
const lead = (col: 1 | 2, a: number, w: number, y: number): Lead =>
  a <= col / 3 && col / 3 <= a + w
    ? { col, elbow: null }
    : { col, elbow: { mid: a + w / 2, y, lo: Math.min(a + w / 2, col / 3), hi: Math.max(a + w / 2, col / 3) } };

function topOf(c: Ctx, per: number): OnceScale | OnceWords {
  const { s } = c;
  const once = val(s.once.gpu_s);
  const n = val(s.once.mark_replies);
  if (once && n) {
    const total = once + n * per;
    const w0 = total ? once / total : 0;
    return {
      kind: 'scale',
      once: num(once, 'gpuh'),
      per: num(per, 'gpus'),
      label: `One-time work, ${num(once, 'gpuh')} GPU-hours, then ${count(n)} replies of ${num(per, 'gpus')} GPU-seconds each, to scale`,
      w0,
      wr: (1 - w0) / n,
      ticks: n <= 400 ? Array.from({ length: n }, (_, i) => i + 1) : null,
    };
  }
  if (once == null) return { kind: 'reply', once: { nil: nilWord(s.once.gpu_s) } };
  return { kind: 'reply', once: { n: once === 0 ? '0' : num(once, 'gpuh') } };
}

export function onceView(c: Ctx): OnceView | null {
  const { s } = c;
  const per = val(s.total_gpu_s);
  if (per == null) return null;
  const served = val(s.rungRef.serving.gpu_s);
  const prov = val(s.proving_gpu_s);
  const gen = val(s.generation_gpu_s);
  const wp = prov != null ? prov / per : 0;
  const wg = gen != null ? gen / per : 0;
  const words = [
    served != null ? `served ${num(served, 'gpus')}, ` : '',
    prov != null ? `proving ${num(prov, 'gpus')}, ` : '',
    gen != null ? `writing ${num(gen, 'gpus')} ` : '',
  ].join('');
  const leads: Lead[] = [];
  if (prov != null) leads.push(lead(1, 0, wp, 46));
  if (gen != null) leads.push(lead(2, wp, wg, 52));
  return {
    top: topOf(c, per),
    reply: {
      label: `One reply: ${words}GPU-seconds, to scale`,
      served: served != null,
      prov: prov != null ? wp : null,
      gen: gen != null ? { x: wp, w: wg } : null,
      leads,
    },
  };
}

/* ---------------- proving vs serving, reading and writing, on a log scale ---------------- */
export type SideRow = {
  key: 'prompt' | 'reply' | 'all';
  name: string;
  gloss: string | null;
  x: Figure | null;
  span: string;
  served: string;
  proving: string;
  /* the two marks' places */
  a: number;
  b: number;
  label: string;
};
export type SidesView = { ticks: Tick[]; rows: SideRow[]; foot: string };
export function sidesView(c: Ctx): SidesView | null {
  const { s, d } = c;
  const sd = s.sides;
  const r = s.rungRef;
  if (!sd || val(sd.prompt.proving_x) == null) return null;
  const list = [
    ['prompt', 'Reading the prompt', sd.prompt.proving_x, sd.prompt.serving_gpu_s, sd.prompt.proving_gpu_s],
    ['reply', 'Writing the reply', sd.reply.proving_x, sd.reply.serving_gpu_s, sd.reply.proving_gpu_s],
    ['all', 'Whole reply', s.proving_x, r.serving.gpu_s, s.proving_gpu_s],
  ] as const;
  const all = list.flatMap((x) => [val(x[3]), val(x[4])]).filter((v): v is number => v != null && v > 0);
  const sc = logScale(Math.min(...all), Math.max(...all));
  const words = d?.cost?.sides_words ?? {};
  const pos = sd.positions;
  const how =
    sd.proving_core === 'adapter_phases'
      ? 'proving of each side as the adapter reports it'
      : 'proving apportioned by position';
  const note =
    (d?.cost &&
      fill(d.cost.sides_note, { prompt_positions: pos?.prompt ?? null, reply_positions: pos?.reply ?? null })) ||
    (pos?.prompt != null ? `${how}: ${pos.prompt} prompt, ${pos.reply} reply` : '');
  return {
    ticks: logTicks(sc),
    rows: list.map(([key, name, x, so, po]) => {
      const sv = val(so) ?? Number.NaN;
      const pv = val(po) ?? Number.NaN;
      return {
        key,
        name,
        gloss: words[key]?.gloss ?? null,
        x,
        span: span(x, 'x'),
        served: num(sv, 'gpus'),
        proving: num(pv, 'gpus'),
        a: sc.at(sv),
        b: sc.at(pv),
        label: `${name}: served ${num(sv, 'gpus')}, proving ${num(pv, 'gpus')} GPU-seconds per reply`,
      };
    }),
    foot: `${note}${sd.cause ? ` · writing: ${sd.cause}` : ''}`,
  };
}

/* ---------------- tokens per second, proved and served ---------------- */
/* a figure set on the decimal point it shares with the other: its whole part, flush right in a box as wide as the
   widest whole part (the others' whole parts, unseen, hold the width), and its decimals */
export type OnPoint = { whole: string; frac: string | null; room: { key: string; w: string }[] };
export type RateRow = {
  key: 'proved' | 'served';
  solid: boolean;
  fig: OnPoint | null;
  /* its mark's place, the gap between the two figures, and the drawing's name; null when either figure is missing */
  plot: { at: number; gap: [number, number]; label: string } | null;
};
export type TokensView = { scale: { ticks: Tick[] } | null; rows: RateRow[]; unit: string; foot: string | null };
export function tokensView(c: Ctx): TokensView {
  const { s, d, gpu } = c;
  const r = s.rungRef;
  const p = val(s.tokens_per_gpu_s);
  const q = val(r.serving.tokens_per_gpu_s);
  const room = [
    { key: 'proved', v: p },
    { key: 'served', v: q },
  ].flatMap((x) => (x.v == null ? [] : [{ key: x.key, w: sig(x.v).split('.')[0] ?? '' }]));
  const sc = p != null && q != null ? logScale(Math.min(p, q), Math.max(p, q)) : null;
  const row = (key: RateRow['key'], v: number | null, solid: boolean): RateRow => {
    if (v == null) return { key, solid, fig: null, plot: null };
    const [whole = '', frac] = sig(v).split('.');
    return {
      key,
      solid,
      fig: { whole, frac: frac ? `.${frac}` : null, room },
      plot:
        sc && p != null && q != null
          ? { at: sc.at(v), gap: [sc.at(p), sc.at(q)], label: `${key}: ${sig(v)} tokens per second per ${gpu}` }
          : null,
    };
  };
  const cause = q == null && r.serving.cause ? `served: ${r.serving.cause}` : null;
  return {
    scale: sc ? { ticks: logTicks(sc) } : null,
    rows: [row('proved', p, true), row('served', q, false)],
    unit: `tokens/s per ${gpu}`,
    foot: cause ?? (d?.cost?.tokens_note || null),
  };
}
