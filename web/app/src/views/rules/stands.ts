/* How a prover on the board stands on a rule: its check's state, its criterion's grade, its figure, its place in the
   order. Pure: what a cell, a row of the band or a margin prints. */
import { href } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { shortModel, val } from '../../card/model';
import type { Figure, Rung } from '../../data/ip';
import type { View } from '../../data/view';
import { gradeInk } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import { fmt as F, sig } from '../../lib/format';
import { cap } from '../../lib/text';
import type { Item } from './sections';

/* Format a raw rule-engine criterion reason into readable sentences instead of lowercase semicolon chains. */
function cleanReason(reason: string | null): string | null {
  if (!reason) return null;
  const parts = reason
    .split(/;\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const text = parts
    .map((p) => {
      const s = cap(p);
      return /[.!?]$/.test(s) ? s : `${s}.`;
    })
    .join(' ');
  return text;
}

/* what stands in the cell: a state or a grade (with a note under it), a figure, a count, a word for what is not */
export type How =
  | { t: 'mark'; word: string; ink: string; note: string | null }
  | { t: 'fig'; text: string }
  | { t: 'figU'; num: string; unit: string }
  | { t: 'count'; n: string; of: string }
  | { t: 'nil'; text: string }
  | { t: 'standing'; passed: boolean; text: string };

export type Pair = { k: string; v: string };
export type Stand = {
  how: How;
  /* small lines under it, always */
  rest: string[];
  /* small lines under it when the rule is open: a range, a note */
  more: string[];
  pairs: Pair[];
  /* the prover's page that says it */
  to: string | null;
  /* the group of the grid it falls in: a state or a grade */
  group: string | null;
  grade: string | null;
  reason: string | null;
};

const NIL = 'not measured';
const CHECK: Readonly<Record<string, [string, string]>> = {
  held: ['Passed', 'is-green'],
  failed: ['Failed', 'is-red'],
  undecided: ['Not decided', 'is-hollow'],
};
const UNDECIDED: [string, string] = ['Not decided', 'is-hollow'];
const SCOPE: Readonly<Record<string, string>> = {
  'prove.session': 'further reply',
  'prove.steady': 'steady',
  whole_wall: 'whole sessions',
};
/* the page of a prover that says what a figure of the fidelity says */
const FIG_PAGE: Readonly<Record<string, string>> = { 'fidelity-figure': 'fidelity', kl: 'fidelity' };

type Val = Figure | number | null | undefined;
type Spread = { n: number | null; min: number | null; max: number | null } | null;
const bareNum = (t: string): string => t.replace(/[^\d.,]+$/, '');
const causeWords = (c: { cause: string | null }): string => (c.cause === 'not run' ? 'not run yet' : c.cause || '');
const range = (o: Spread, f: (v: number) => string, num: (v: number) => string = (v) => bareNum(f(v))): string[] =>
  o?.n
    ? [`${o.min != null && o.max != null && o.min !== o.max ? `${num(o.min)} to ${f(o.max)}, ` : ''}n = ${o.n}`]
    : [];

export type Stands = (item: Item, s: BoardSystem) => Stand | null;

export function stands(V: View, usdPerGpuHour: number): Stands {
  const viewRow = (s: BoardSystem) => {
    for (const r of V.rungs) for (const row of r.rows) if (row.system === s.id && r.id === s.rung) return row;
    return null;
  };
  const record = (s: BoardSystem, key: string) => viewRow(s)?.figures?.[key] ?? null;
  const scopeOf = (s: BoardSystem, key: string): string => {
    const sc = record(s, key)?.scope;
    return (sc ? SCOPE[sc] : undefined) || SCOPE['prove.session'] || '';
  };
  const defined = (s: BoardSystem, key: string, f: (v: number) => string): Pair[] => {
    const r = record(s, key);
    if (!r) return [];
    const k = (r.scope ? SCOPE[r.scope] : undefined) || r.scope || '';
    return [{ k, v: r.value == null ? (r.null_reason || 'none').replace(/_/g, ' ') : f(r.value) }];
  };
  const gpuOf = (r: Rung): string => (r.serving.gpu_model || 'GPU').replace(/^NVIDIA\s+/, '');
  const base = (how: How): Stand => ({
    how,
    rest: [],
    more: [],
    pairs: [],
    to: null,
    group: null,
    grade: null,
    reason: null,
  });
  /* a figure: its text, or not measured; what is said under it only when it is measured */
  const figure = (
    o: Val,
    f: (v: number) => string,
    x: { how?: How; rest?: string[]; range?: string[]; more?: string[]; pairs?: Pair[] } = {},
  ): Stand => {
    const v = val(o);
    if (v == null) return { ...base({ t: 'nil', text: NIL }), more: x.more ?? [], pairs: x.pairs ?? [] };
    const spread: Spread = o && typeof o === 'object' ? o : null;
    return {
      ...base(x.how ?? { t: 'fig', text: f(v) }),
      rest: x.rest ?? [],
      more: [...(x.range ?? range(spread, f)), ...(x.more ?? [])],
      pairs: x.pairs ?? [],
    };
  };

  const FIG: Readonly<Record<string, (s: BoardSystem) => Stand>> = {
    proving: (s) =>
      figure(s.proving_x, F.x, {
        rest: [scopeOf(s, 'further_reply_proving_multiple')],
        more: [`${s.replies_per_proof} ${s.replies_per_proof === 1 ? 'reply' : 'replies'} per proof`],
      }),
    multiple: (s) =>
      figure(s.total_x, F.x, {
        rest: [scopeOf(s, 'further_reply_multiple')],
        pairs: [...defined(s, 'multiple', F.x), ...defined(s, 'session_multiple', F.x)],
      }),
    'one-time': (s) => {
      const m = val(s.once.mark_replies);
      return figure(s.once.gpu_s, F.gpuh, {
        more: m != null ? [`at most 5 % of the total from ${sig(m)} replies`] : [],
      });
    },
    rate: (s) => {
      const unit = `tokens/s per ${gpuOf(s.rungRef)}`;
      const o = s.tokens_per_gpu_s;
      const f = (v: number): string => `${sig(v)} ${unit}`;
      const served = val(s.rungRef.serving.tokens_per_gpu_s);
      return figure(o, f, {
        how: { t: 'figU', num: sig(val(o)), unit },
        rest: [scopeOf(s, 'further_reply_tokens_per_gpu_second')],
        range: range(o, sig, sig),
        pairs: [
          ...defined(s, 'session_reply_tokens_per_gpu_second', f),
          ...(served != null ? [{ k: 'served', v: f(served) }] : []),
        ],
      });
    },
    cost: (s) => {
      const f = (v: number): string => `${sig(v)} USD`;
      return figure(s.usd_per_reply, f, {
        rest: [scopeOf(s, 'further_reply_usd_per_reply')],
        more: [`at ${sig(usdPerGpuHour)} USD per GPU-hour`],
        pairs: [...defined(s, 'steady_usd_per_reply', f), ...defined(s, 'session_usd_per_reply', f)],
      });
    },
    'check-time': (s) => figure(s.verify_s, F.s),
    'proof-size': (s) => figure(s.proof_bytes, F.mb),
    'fidelity-figure': (s) => {
      const f = s.fidelity;
      if (f.percent == null) return base({ t: 'nil', text: NIL });
      const t = F.pct(f.percent);
      return {
        ...base({ t: 'fig', text: t }),
        more: f.n ? [`${f.interval ? `${sig(f.interval[0])} to ${F.pct(f.interval[1] ?? 0)}, ` : ''}n = ${f.n}`] : [],
      };
    },
    kl: (s) => {
      const fd = viewRow(s)?.fidelity;
      const k = fd?.kl;
      const kl = k == null || typeof k === 'number' ? (k ?? null) : k.v;
      return {
        ...base(kl != null ? { t: 'fig', text: `${sig(kl)} nats` } : { t: 'nil', text: NIL }),
        more: fd?.kl_note ? [fd.kl_note.replace(/^not measured:\s*/, '')] : [],
      };
    },
  };

  return (item, s) => {
    const page = (part: string): string => href(['p', s.id, part]);
    const r = item.ruled;
    switch (r.t) {
      case 'check': {
        const c = s.checks.find((x) => x.id === r.id);
        if (!c) return null;
        const [word, ink] = CHECK[c.state] ?? UNDECIDED;
        return {
          ...base({ t: 'mark', word, ink, note: causeWords(c) || null }),
          group: word,
          more: c.note ? [c.note] : [],
          to: page('checks'),
        };
      }
      case 'criterion': {
        const c = s.criteria.find((x) => x.id === r.id);
        if (!c) return null;
        const g = viewRow(s)?.glyph.find((x) => x.id === c.id);
        return {
          ...base({ t: 'mark', word: c.grade, ink: gradeInk(c), note: g?.reading ? 'our reading' : null }),
          grade: c.grade,
          group: c.grade,
          reason: cleanReason(c.reason),
          to: page('criteria'),
        };
      }
      case 'reason':
      case 'none':
        break;
      default:
        return assertNever(r);
    }
    if (item.sec === 'checks' && item.id === 'undecided') {
      const und = s.checks.filter((c) => c.state === 'undecided');
      return {
        ...base({ t: 'count', n: String(und.length), of: String(s.checks.length) }),
        more: und.map((c) => c.name + (causeWords(c) ? `: ${causeWords(c)}` : '')),
        to: page('checks'),
      };
    }
    const fg = FIG[item.id];
    if (item.sec === 'figures' && fg) return { ...fg(s), to: page(FIG_PAGE[item.id] ?? 'cost') };
    if (item.sec === 'order' && item.id === 'position') {
      if (!s.position) return { ...base({ t: 'nil', text: 'No position' }), more: [s.standing.toLowerCase()] };
      const passed = s.rungRef.systems.filter((x) => x.passed).length;
      return {
        ...base({ t: 'count', n: String(s.position), of: String(passed) }),
        more: [`passed on ${shortModel(s.rungRef.model)}`],
      };
    }
    if (item.sec === 'order' && item.id === 'ranked')
      return base({ t: 'standing', passed: s.passed, text: s.standing });
    return null;
  };
}
