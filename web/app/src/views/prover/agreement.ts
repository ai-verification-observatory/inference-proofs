/* Fidelity: the share of same tokens, this prover among the quantized copies, on one scale; the four cells (the proved
   copy, against the proofs, the Fidelity check, KL to the original weights). The share is printed as the card prints
   it: one decimal (the fold's table keeps the stored digits). */
import { pct as pctFig } from '../../lib/format';
import type { Ctx } from './ctx';
import { count, plain, sig, stateOf, vfig } from './figures';
import { copyTerm } from './names';
import { type PctScale, pctScale } from './scale';

const pct = (v: number): string => pctFig(v).replace(/\s*%$/, '');
/* the interval of a share: '95 % interval 81.2 to 84.0 %' */
export const intervalWords = (alpha: number | null | undefined, lo: string, hi: string): string =>
  `${alpha != null ? `${plain((1 - alpha) * 100)} % ` : ''}interval ${lo} to ${hi} %`;

/* a row of the plot: a copy (its name leads to its word of the glossary) or this prover */
export type FidRow = { key: string; name: string; v: string; at: number; me: boolean; term: string | null };
export type FidPlot = {
  /* the scale and its rows, or null when no share is stored for this model */
  scale: PctScale | null;
  rows: FidRow[];
  /* this prover has no share: its row says so (with why, when no share is stored at all) */
  nil: boolean;
};
export type FidelityView = {
  plot: FidPlot;
  n: string | null;
  interval: string | null;
  cells: {
    proved: string;
    proofs: { lead: string; sub: string; note: string | null } | null;
    check: { word: string; ink: string; me: string | null; bar: string | null };
    kl: { n: string; unit: string; count: number | null | undefined } | null;
  };
  summary: string;
};

function plotOf(c: Ctx): FidPlot {
  const { s } = c;
  const f = s.fidelity;
  const copies = s.rungRef.fidelity_copies.flatMap((x) => {
    const m = /^q(\d+)_/.exec(x.id);
    return m && x.percent != null ? [{ key: x.id, name: `${m[1]}-bit copy`, v: x.percent, me: false }] : [];
  });
  const list = [...copies, ...(f.percent != null ? [{ key: 'me', name: s.name, v: f.percent, me: true }] : [])].sort(
    (a, b) => b.v - a.v,
  );
  if (!list.length) return { scale: null, rows: [], nil: true };
  const scale = pctScale(list.map((x) => x.v));
  return {
    scale,
    rows: list.map((x) => ({
      key: x.key,
      name: x.name,
      v: pct(x.v),
      at: scale.at(x.v),
      me: x.me,
      term: x.me ? null : copyTerm(x.key),
    })),
    nil: f.percent == null,
  };
}

export function fidelityView(c: Ctx): FidelityView {
  const { s, d, row, vr } = c;
  const f = s.fidelity;
  const TF = vr?.teacher_forced;
  const me = (row && TF?.rows?.[s.id]) ?? null;
  const note = (k: string): string => d?.fidelity?.tiles.find((x) => x.k === k)?.notes.join(' ') ?? '';
  const st = stateOf(s.checks.find((x) => x.id === 'fidelity')?.state);
  const pr = row?.precision;
  const pt = me?.proved_tokens;
  const barId = vr?.fidelity?.bar?.control;
  const bar = barId ? ((vr?.fidelity?.controls ?? []).find((x) => x.id === barId)?.mean_prefix ?? null) : null;
  const nf = pr?.number_format;
  const cover = pr?.bits_covers === 'part' ? ', for part of the weights' : '';
  const kl = row?.fidelity ? row.fidelity.kl : null;
  const klv = kl != null ? vfig(typeof kl === 'object' ? kl : { value: kl, unit: 'nat/token' }) : null;
  const iv = f.interval;
  return {
    plot: plotOf(c),
    n: f.n ? count(f.n) : null,
    interval: iv ? intervalWords(TF?.alpha, pct(iv[0] ?? 0), pct(iv[1] ?? 0)) : null,
    cells: {
      proved:
        pr && nf
          ? `${pr.bits == null ? '' : `${plain(pr.bits)}-bit `}${nf.weights.value.replace(/_/g, '-')} weights, ${nf.activations.value.replace(/_/g, '-')} activations${cover}`
          : `${plain(s.proved_copy.bits ?? 0)} bits per weight, ${s.proved_copy.words}`,
      proofs: pt
        ? {
            lead: `${count(pt.agreeing)} of ${count(pt.positions)} positions`,
            sub: `${count(pt.split_agreeing)} of ${count(pt.split_positions)} where the two replies diverge`,
            note: pt.agreeing === pt.positions ? note('Against the proofs') || null : null,
          }
        : null,
      check: {
        word: st[0],
        ink: `is-${st[1]}`,
        me: f.matched_leading_tokens == null ? null : sig(f.matched_leading_tokens),
        bar: bar == null ? null : sig(bar),
      },
      kl: klv ? { n: klv.num, unit: klv.unit, count: klv.n } : null,
    },
    summary: d?.fidelity?.summary || 'Reference copies, tests, and sources',
  };
}
