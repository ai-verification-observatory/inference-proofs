/* Fidelity, one fold down: the proved copy, the copies and this prover in one table (highest agreement first), the
   original weights, the engines, the prompts, and the tests on top-token agreement, in pairs. */
import type { TfRow } from '../../data/prover';
import { intervalWords } from './agreement';
import type { Ctx } from './ctx';
import { count, plain, plural, short, sig } from './figures';
import { copyCode, copyName, copyTerm, ENGINE } from './names';
import { type PWords, pWords } from './scale';

/* a KL figure: its value, or none */
export type Kl = string | null;
const klOf = (k: { value?: number | null | undefined } | null | undefined): Kl =>
  k && k.value != null ? sig(k.value) : null;
/* top-token agreement: the share, and the median share of a reply */
export type Agree = { pct: string; median: string | null } | null;

export type CopyRow = {
  kind: 'copy';
  key: string;
  name: string;
  code: string | null;
  term: string;
  what: string;
  bar: boolean;
  agree: Agree;
  prefix: string | null;
  kl: Kl;
  fixed: Kl;
};
export type MeRow = {
  kind: 'me';
  key: 'me';
  name: string;
  agree: Agree;
  prefix: string | null;
  kl: Kl;
  fixed: Kl;
  notes: { key: string; label: string; words: string | null; p: { before: string; p: PWords | null } | null }[];
  words: string;
  run: { path: string; name: string } | null;
};
/* a test of this prover above a copy or below it, with its p-value (null when the record holds none) */
export type Pair = {
  key: string;
  name: string;
  code: string | null;
  above: { p: PWords | null } | null;
  below: { p: PWords | null } | null;
};

export type Proved = {
  record: string;
  proved: string;
  words: string;
  /* null: the workload record states no width for the proved weights */
  source: string | null;
  basis: string;
  format: { words: string; quotes: { url: string; text: string }[] } | null;
};

export type CopiesView = {
  proved: Proved | null;
  /* the table: a sixth column for KL on fixed texts when a quantized copy has one */
  six: boolean;
  rows: (CopyRow | MeRow)[];
  original: { href: string; repo: string; words: string } | null;
  engines: string | null;
  prompts: string | null;
  tests: { head: string; pairs: Pair[]; me: string } | null;
  record: string | null;
};

function provedOf(c: Ctx): Proved | null {
  const pr = c.row?.precision;
  if (!pr) return null;
  const nf = pr.number_format;
  const cap = (t: string): string => t.replace(/_/g, '-').replace(/^./, (x) => x.toUpperCase());
  return {
    record: pr.record,
    proved: pr.proved,
    words:
      pr.bits == null
        ? ''
        : `${pr.proved_words ? ` (${pr.proved_words})` : ''}, ${plain(pr.bits)} bits per weight${pr.bits_covers === 'part' ? ' for part of the weights' : ''}, `,
    source: pr.bits == null ? null : (pr.bits_source ?? null),
    basis: pr.bits_basis === 'computed' ? 'computed from its files' : 'as the publisher states it',
    format: nf
      ? {
          words: ` ${cap(nf.weights.value)} weights, ${nf.activations.value.replace(/_/g, '-')} activations, as the publisher states: `,
          quotes: [...new Map(nf.weights.quotes.concat(nf.activations.quotes).map((q) => [q.url, q])).values()],
        }
      : null,
  };
}

function meRow(c: Ctx, me: TfRow, six: boolean, pos: number): MeRow {
  const { s, row, vr, view } = c;
  const TF = vr?.teacher_forced;
  const rf = row?.fidelity ?? {};
  const kl = rf.kl;
  const fixed: Kl =
    kl != null && typeof kl === 'number' ? sig(kl) : klOf(kl != null && typeof kl === 'object' ? kl : null);
  const pi = me.percent_interval;
  const notes: MeRow['notes'] = [];
  if (pi)
    notes.push({
      key: 'tta',
      label: 'Top-token agreement',
      words: ` ${intervalWords(TF?.alpha, sig(pi[0] ?? 0), sig(pi[1] ?? 0))}`,
      p: null,
    });
  if (rf.mean_prefix != null)
    notes.push({
      key: 'mlt',
      label: 'Matched leading tokens',
      words: null,
      p: {
        before: ` n = ${count(rf.n ?? 0)} replies · above the bar: `,
        p: pWords(rf.p_above_bar, (me.tests ?? [])[0], view.constants?.fidelity_resamples),
      },
    });
  if (kl == null && rf.kl_note)
    notes.push({
      key: 'kl',
      label: six ? 'KL on fixed texts' : 'KL to the original weights',
      words: ` ${rf.kl_note}`,
      p: null,
    });
  return {
    kind: 'me',
    key: 'me',
    name: s.name,
    agree: agreeOf(me, pos),
    prefix: rf.mean_prefix != null ? sig(rf.mean_prefix) : null,
    kl: klOf(me.kl),
    fixed,
    notes,
    words: `${s.name}’s top-token agreement and KL divergence: ${me.label}. What ran: ${me.computed_by}.`,
    run: me.run ? { path: me.run, name: String(me.run).split('/').pop() ?? '' } : null,
  };
}
const agreeOf = (x: { percent?: number | null | undefined; median?: number | null | undefined }, pos: number): Agree =>
  x.percent == null
    ? null
    : { pct: sig(x.percent), median: x.median != null ? `median ${sig((x.median / pos) * 100)} %` : null };

/* the tests come in pairs: this prover above a copy, and below it */
function pairsOf(c: Ctx, me: TfRow | null): Pair[] {
  const id = c.s.id;
  const R = c.view.constants?.fidelity_resamples;
  const pairs: { id: string; above?: TfTest; below?: TfTest }[] = [];
  for (const t of me?.tests ?? []) {
    const other = t.a === id ? t.b : t.a;
    let p = pairs.find((x) => x.id === other);
    if (!p) {
      p = { id: other };
      pairs.push(p);
    }
    if (t.a === id) p.above = t;
    else p.below = t;
  }
  return pairs.map((p) => ({
    key: p.id,
    name: copyName(p.id),
    code: copyCode(p.id),
    above: p.above ? { p: pWords(p.above.p, p.above, R) } : null,
    below: p.below ? { p: pWords(p.below.p, p.below, R) } : null,
  }));
}
type TfTest = NonNullable<TfRow['tests']>[number];

export function copiesView(c: Ctx): CopiesView | null {
  const { s, ip, row, vr, view } = c;
  if (!row || !vr) return null;
  const TF = vr.teacher_forced;
  const controls = vr.fidelity?.controls ?? [];
  const stored = TF?.rows?.[s.id];
  const me = stored && stored.percent != null ? { ...stored, percent: stored.percent } : null;
  const pos = TF?.positions || ip.request.output_tokens;
  const bar = vr.fidelity?.bar?.control;
  const fixedOf = (id: string): Kl => klOf(controls.find((x) => x.id === id)?.kl);
  const prefixOf = (id: string): string | null => {
    const p = controls.find((x) => x.id === id)?.mean_prefix;
    return p != null ? sig(p) : null;
  };
  const six = controls.some((x) => x.kl && x.kl.value != null && /^q\d/.test(x.id));
  const rows: { v: number; row: CopyRow | MeRow }[] = (TF?.controls ?? [])
    .filter((x) => /^q\d/.test(x.id) && x.percent != null)
    .map((x): { v: number; row: CopyRow } => ({
      v: x.percent ?? 0,
      row: {
        kind: 'copy',
        key: x.id,
        name: copyName(x.id),
        code: copyCode(x.id),
        term: copyTerm(x.id),
        what: x.kind,
        bar: x.id === bar,
        agree: agreeOf(x, pos),
        prefix: prefixOf(x.id),
        kl: klOf(x.kl),
        fixed: fixedOf(x.id),
      },
    }));
  if (me && TF) rows.push({ v: me.percent, row: meRow(c, me, six, pos) });
  rows.sort((a, b) => b.v - a.v);
  const o = vr.original;
  const refMean = TF?.reference_pass?.mean;
  const runs = vr.fidelity?.runs ?? [];
  const K = view.corpus;
  const tests = me?.tests ?? [];
  return {
    proved: provedOf(c),
    six,
    rows: rows.map((x) => x.row),
    original: o
      ? {
          href: `https://huggingface.co/${o.repo}/tree/${o.revision}`,
          repo: o.repo,
          words: ` at ${short(o.revision)}${/16$/.test(o.dtype || '') ? ' (16-bit)' : ''}.${o.publisher_repo && o.publisher_repo.split('/')[0] !== o.repo.split('/')[0] ? ` A Hugging Face Hub mirror, not ${vr.publisher}’s own repository.` : ''}${refMean != null ? ` When fed its own reply, the original engine repeats its own token at ${sig((refMean / pos) * 100)} % of positions, setting the reference ceiling.` : ''}`,
        }
      : null,
    engines: runs.length
      ? runs
          .map((u) => engineWords(u, runs.length))
          .join('; ')
          .replace(/^t/, 'T')
      : null,
    prompts: K
      ? `${count(ip.request.prompt_tokens)}-token excerpts from ${plural(K.texts, 'text')} hosted on ${(K.hosts ?? []).join(', ')} (${(K.licences ?? []).join(', ')}), with no chat template`
      : null,
    tests: tests.length
      ? {
          head: `${plural(tests.length, 'test')} on top-token agreement (diagnostic only; sets no state)`,
          pairs: pairsOf(c, me),
          me: s.name,
        }
      : null,
    record: TF?.record ?? null,
  };
}
type Run = NonNullable<NonNullable<NonNullable<Ctx['vr']>['fidelity']>['runs']>[number];
function engineWords(u: Run, n: number): string {
  const what = u.part
    ? 'the quantized controls'
    : `the original model${n > 1 ? ' and co-run controls' : ' and the controls'}`;
  return `${what} in ${ENGINE[u.engine] || u.engine}${atOnce(u)}`;
}
function atOnce(u: Run): string {
  if ((u.slots ?? 0) > 1) return ` (${u.slots} requests at a time)`;
  return u.engine === 'llama.cpp' ? ' (one request at a time)' : ', all prompts in one batch';
}
