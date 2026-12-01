/* A prover's page, the part that is no drawing (js/prover.js): its one formatter, the units it prints a quantity in,
   the words it builds from a record, the data HTML it resolves, and where each section's links lead. Every figure is
   read from the board (ip.json) and the view (view.json); nothing here is a number of its own. */
import { href, prover, rule as ruleAddr, slug, term as termAddr } from '../../app/addr';
import type { Board, BoardSystem } from '../../app/board';
import type { Figure, IP, Rung } from '../../data/ip';
import type { PageWords, ProverWords } from '../../data/prover';
import type { View } from '../../data/view';
import { params as paramsWords, sig as sig4 } from '../../lib/format';

/* ---------------- the data a page reads ---------------- */
export type VRung = View['rungs'][number];
export type VRow = VRung['rows'][number];
export type VGlyph = VRow['glyph'][number];
export type VSystem = View['systems'][string];
export type VFigure = NonNullable<VRow['figures']>[string];

export type Ctx = {
  s: BoardSystem;
  b: Board;
  ip: IP;
  view: View;
  /* the page's own sentences, or null */
  d: PageWords | null;
  /* the prover's full row and its model's, or null when the view holds none */
  row: VRow | null;
  vr: VRung | null;
  sys: VSystem | null;
  gpu: string;
};

export function ctxOf(b: Board, view: View, words: ProverWords, s: BoardSystem): Ctx {
  const vr = view.rungs.find((r) => r.id === s.rung) ?? null;
  return {
    s,
    b,
    ip: b.ip,
    view,
    d: words[s.id] ?? null,
    row: vr?.rows.find((x) => x.system === s.id) ?? null,
    vr,
    sys: view.systems[s.id] ?? null,
    gpu: gpuOf(s),
  };
}

/* ---------------- the page's one formatter: four significant figures, a zero is 0, a count is a whole number ---------------- */
export const val = (o: Figure | null | undefined): number | null => (o ? o.v : null);
export const sig = (v: number, n?: number): string => (Number(v) === 0 ? '0' : sig4(v, n));
export const count = (v: number): string => Math.round(Number(v)).toLocaleString('en-US');
export const plain = (v: number): string => String(Number(Number(v).toPrecision(3)));
export const short = (c: string | null | undefined, n = 7): string => String(c ?? '').slice(0, n);
export const plural = (n: number, one: string, many?: string): string =>
  `${count(n)} ${n === 1 ? one : (many ?? `${one}s`)}`;
export const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/* the state of a check, its cause and why a figure is absent, in the page's words */
export const STATE: Readonly<Record<string, readonly [string, string]>> = {
  held: ['passed', 'green'],
  failed: ['failed', 'red'],
  undecided: ['not decided', 'hollow'],
};
export const stateOf = (state: string | undefined): readonly [string, string] =>
  STATE[state ?? 'undecided'] ?? ['not decided', 'hollow'];
export const CAUSE: Readonly<Record<string, string>> = { 'not run': 'not run yet' };
const WHY: Readonly<Record<string, string>> = { missing_input: 'not measured', not_applicable: 'not applicable' };

/* '40.85', '×': a quantity keeps the card's unit (GPU-s, MB, s); the table of each figure's record keeps the stored units */
export const UNIT = {
  x: { u: '×', f: (v: number) => v },
  gpus: { u: 'GPU-s', f: (v: number) => v },
  gpuh: { u: 'GPU-h', f: (v: number) => v / 3600 },
  mb: { u: 'MB', f: (v: number) => v / 1e6 },
  s: { u: 's', f: (v: number) => v },
  pct: { u: '%', f: (v: number) => v },
  usd: { u: 'USD', f: (v: number) => v },
  usd1: { u: 'USD', f: (v: number) => v },
  gb: { u: 'GB', f: (v: number) => (v * 1.048576) / 1000 },
  tok: { u: 'tokens/s', f: (v: number) => v },
  rate: { u: 'replies/GPU-s', f: (v: number) => v },
  tokens: { u: 'tokens', f: (v: number) => v },
  gput: { u: 'GPU-s/reply token', f: (v: number) => v },
  nats: { u: 'nats/token', f: (v: number) => v },
} as const;
export type Kind = keyof typeof UNIT;
export const num = (v: number, kind: Kind): string => sig(UNIT[kind].f(v));
export const nilWord = (o: Figure | null | undefined): string => (o?.why && WHY[o.why]) || 'not measured';

/* n and range: "n = 3 · 40.69 to 41.11×". Two ends that print alike say how close they are; a measured zero has no range. */
export function span(o: Figure | null | undefined, kind: Kind, opts: { unit?: string; n?: boolean } = {}): string {
  if (!o || val(o) == null) return '';
  const u = opts.unit || UNIT[kind].u;
  const tail = u === '×' ? '×' : ` ${u}`;
  const bits: string[] = [];
  if (o.n != null && opts.n !== false) bits.push(`n = ${o.n}`);
  if (o.min != null && o.max != null && !(o.min === 0 && o.max === 0)) {
    const a = num(o.min, kind);
    const b = num(o.max, kind);
    const dec = (a.split('.')[1] ?? '').length;
    bits.push(a === b ? `range under ${dec ? `0.${'0'.repeat(dec - 1)}1` : '1'}${tail}` : `${a} to ${b}${tail}`);
  }
  return bits.join(' · ');
}

/* a figure of the view ({value, unit, n, stats}) in the unit the page prints that quantity in */
export const VUNIT: Readonly<Record<string, readonly [string, number]>> = {
  ratio: ['×', 1],
  'gpu_s/request': ['GPU-s/reply', 1],
  'gpu_s/token': ['GPU-s/reply token', 1],
  gpu_s: ['GPU-h', 1 / 3600],
  'USD/request': ['USD/reply', 1],
  USD: ['USD', 1],
  'USD/gpu_hour': ['USD/GPU-h', 1],
  's/request': ['s/reply', 1],
  'B/request': ['MB/reply', 1e-6],
  'token/gpu_s': ['tokens/s per GPU', 1],
  'request/gpu_s': ['replies/GPU-s', 1],
  count: ['replies', 1],
  '%': ['%', 1],
  MiB: ['GB', 1.048576 / 1000],
  'nat/token': ['nats/token', 1],
};
export type VFig = { num: string; unit: string; range: string; n: number | null | undefined };
export type VFigIn = {
  value?: number | null | undefined;
  unit?: string | null | undefined;
  n?: number | null | undefined;
  stats?: { min?: number | null | undefined; max?: number | null | undefined } | null | undefined;
};
export function vfig(f: VFigIn | null | undefined): VFig | null {
  if (!f || f.value == null) return null;
  const m = VUNIT[f.unit ?? ''] ?? [f.unit || '', 1];
  const p = (v: number): string => (f.unit === 'count' ? count(v) : sig(v * m[1]));
  const st = f.stats;
  return {
    num: p(f.value),
    unit: m[0],
    range:
      st && st.min != null && st.max != null ? (p(st.min) === p(st.max) ? '' : `${p(st.min)} to ${p(st.max)}`) : '',
    n: f.n,
  };
}

/* ---------------- names ---------------- */
/* the GPU a prover ran on, as the page names it: 'H200' */
export function gpuOf(s: BoardSystem): string {
  return s.machine.gpu_model?.[0] || (s.rungRef.serving.gpu_model || 'GPU').replace(/^NVIDIA /, '');
}
/* "2026-11-11-flashprove-…-hosted-1" is printed "2026-11-11 · 1", as the site does */
export function runName(id: string): string {
  const m = /^(\d{4}-\d\d-\d\d)-.*?-(\d+)$/.exec(String(id));
  return m ? `${m[1]} · ${m[2]}` : String(id);
}
export function runDir(path: string): string | null {
  const m = /^(.*\/(\d{4}-\d\d-\d\d-[^/]+))\//.exec(`${path}/`);
  return m ? (m[2] ?? null) : null;
}
/* a link to a file of the repository at the release's ref */
export const blob = (v: View, path: string): string =>
  `${v.repository}/blob/${v.link_ref || 'main'}/${String(path).replace(/\/$/, '')}`;
/* the record a check's evidence is: its kind */
const EVID: ReadonlyArray<readonly [RegExp, string]> = [
  [/run\.json/, 'run record'],
  [/controls\.json/, 'controls'],
  [/verify-trace/, 'verify traces'],
  [/fidelity\.json/, 'fidelity record'],
];
export const evName = (p: string): string => EVID.find((e) => e[0].test(p))?.[1] ?? 'record';
/* the sixth check is the Fidelity check, as the card's back names it: Fidelity alone is the criterion */
export const checkName = (c: { id: string; name: string }): string => (c.id === 'fidelity' ? 'Fidelity check' : c.name);
/* what a counted trial did, in the site's words; the numbers are the record's */
export const TRIAL: Readonly<Record<string, string>> = {
  P1: 'proving with one modified weight',
  C3: 'checking an honest proof against the modified weights’ commitment',
  C2: 'changing one prompt token',
  'C1:first': 'changing the first reply token',
  'C1:last': 'changing the last reply token',
  'C1:interior': 'changing one interior reply token',
};
/* a control's code spelled out with what its trial does */
export const spell = (t: string): string =>
  t
    .replace(/^C1 at the (first|last|interior) position(?=:)/, (_m, p: string) => `${cap(TRIAL[`C1:${p}`] ?? '')} (C1)`)
    .replace(/^(P1|C2|C3)(?=:)/, (_m, k: string) => `${cap(TRIAL[k] ?? '')} (${k})`);
/* a check's note names runs: each printed as the site prints a run */
export const noteOf = (note: string): string =>
  String(note).replace(/\d{4}-\d\d-\d\d-[\w.-]*?-\d+(?=[:;,]|$)/g, runName);
/* a copy of the model, by its id */
export function copyName(id: string): string {
  const m = /^q(\d+)_/.exec(id);
  return m
    ? `${m[1]}-bit copy`
    : /^reference/.test(id)
      ? 'the original, run again'
      : id === 'smaller-model'
        ? 'a smaller model'
        : id === 'drop-every-4th-block'
          ? 'a quarter of blocks cut'
          : id;
}
export const copyCode = (id: string): string | null => (/^q\d/.test(id) ? id.toUpperCase() : null);
export const copyTerm = (id: string): string => (/^q(8_0|4_k_m)$/.test(id) ? 'q8-0-and-q4-k-m' : 'quantization');

/* ---------------- the head ---------------- */
/* one shape for every prover: how many of our checks passed, then how many did not and why */
export function standingWords(s: Pick<BoardSystem, 'checks'>): string {
  const n = s.checks.length;
  const held = s.checks.filter((c) => c.state === 'held').length;
  const failed = s.checks.filter((c) => c.state === 'failed').length;
  const open = s.checks.filter((c) => c.state !== 'held' && c.state !== 'failed');
  const rest = [
    failed ? `${failed} failed` : '',
    open.length ? `${open.length} ${open.every((c) => c.cause === 'not run') ? 'not run yet' : 'not decided'}` : '',
  ].filter(Boolean);
  return `${held} of our ${n} checks passed${rest.length ? `, ${rest.join(', ')}` : ''}`;
}
export function modelWords(r: Pick<Rung, 'publisher' | 'parameters_total' | 'parameters_active'>): string {
  const t = r.parameters_total;
  const a = r.parameters_active;
  return `${r.publisher} · ${a && a !== t ? `Mixture of experts, ${paramsWords(t)} total, ${paramsWords(a)} active` : `Dense, ${paramsWords(t)}`}`;
}
/* a position counts among the provers that have one; a prover that passed and is not ranked says so */
export type Rank = { kind: 'place'; position: number; of: string } | { kind: 'none'; words: string } | null;
export function rankOf(s: BoardSystem, row: VRow | null): Rank {
  const list = s.rungRef.systems;
  const placed = list.filter((x) => x.position != null).length;
  const all = list.filter((x) => x.passed).length;
  if (s.position != null && placed < 2) return null;
  if (s.position != null)
    return { kind: 'place', position: s.position, of: `of ${placed} ${placed === all ? 'passed' : 'ranked'}` };
  if (s.passed)
    return { kind: 'none', words: `Passed, not ranked${row?.unranked_reason ? `: ${row.unranked_reason}` : ''}` };
  return null;
}

/* ---------------- sections: where their links lead ---------------- */
export const RULES: Readonly<Record<string, readonly [string, string?]>> = {
  criteria: ['criteria'],
  statement: ['checks', 'what-we-test'],
  checks: ['checks'],
  cost: ['figures'],
  fidelity: ['figures', 'fidelity-figure'],
  sessions: ['compare', 'the-figure'],
};
export const LEARN: Readonly<Record<string, string>> = {
  criteria: 'criteria',
  statement: 'statement',
  checks: 'run-check',
  cost: 'proving',
  fidelity: 'fidelity',
  sessions: 'one-time-work',
};

/* ---------------- the criteria ---------------- */
export const STEPS: ReadonlyArray<readonly [string, string]> = [
  ['amber_lower', 'Partly met'],
  ['amber_upper', 'Mostly met'],
  ['green', 'Met'],
];
export const stepRank = (c: { ink: string; step: string }): number =>
  c.ink === 'green' ? 3 : c.step === 'amber_upper' ? 2 : c.step === 'amber_lower' ? 1 : 0;
/* the grades in their one order: the four of the scale, then the three that are off it */
export const SCALE: ReadonlyArray<readonly [string, string]> = [
  ['Met', 'is-green'],
  ['Mostly met', 'is-amber'],
  ['Partly met', 'is-amber is-lower'],
  ['Not met', 'is-red'],
];
export const OFF_SCALE: ReadonlyArray<readonly [string, string]> = [
  ['Not stated', 'is-red is-open'],
  ['Failed', 'is-red'],
  ['Not decided', 'is-hollow'],
];
export const COUNTS: ReadonlyArray<readonly [CountKey, string]> = [
  ['quotes', 'Publisher’s quotes at {commit}'],
  ['forms', 'Zero knowledge, as stated'],
  ['visible', 'What stays visible'],
  ['notes', 'Our reading notes'],
  ['docs', 'Documents checked'],
];
type CountKey = 'quotes' | 'forms' | 'visible' | 'notes' | 'docs';

/* a sentence of data/prover.json with its slots filled from the record; null when a slot has no record */
export function fill(
  text: string | null | undefined,
  ctx: Readonly<Record<string, string | number | null>>,
): string | null {
  let ok = true;
  const o = String(text ?? '').replace(/\{(\w+)\}/g, (_m, k: string) => {
    const v = ctx[k];
    if (v == null) {
      ok = false;
      return '';
    }
    return String(v);
  });
  return ok && o ? o : null;
}
export const esc = (t: string | number | null | undefined): string =>
  String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
/* x^-2 written with its exponent raised */
export const sup = (t: string): string =>
  esc(t).replace(/\^(-?)(\d+)/g, (_m, neg: string, d: string) => `<sup>${neg ? '−' : ''}${d}</sup>`);

/* one criterion as its row prints it: the grade it has, what each step still needs, the record's sentences when they
   were written for this record, the slots they fill, and what its evidence holds */
export type CritView = {
  c: BoardSystem['criteria'][number];
  ci: number;
  slug: string;
  g: VGlyph | null;
  have: number;
  need: NonNullable<VGlyph['to_met']>[number]['items'][];
  missing: number;
  x: NonNullable<PageWords['criteria']>['rows'][number] | null;
  ctx: Record<string, string | number | null>;
  counts: string[];
  /* who acts on every missing item, when one does and more than one is missing */
  oneWho: string | null;
  sentence: string;
};
export function critView(c: Ctx, crit: BoardSystem['criteria'][number], ci: number): CritView {
  const { s, row, d } = c;
  const g = row?.glyph.find((x) => x.id === crit.id) ?? null;
  const sl = slug(crit.name);
  const have = stepRank(crit);
  const need = STEPS.map((st) => (g ? ((g.to_met ?? []).find((t) => t.to === st[0])?.items ?? []) : []));
  const missing = need.reduce((a, l) => a + l.length, 0);
  let x = d?.criteria?.rows.find((r) => r.id === crit.id) ?? null;
  if (
    x &&
    !(g && x.for_step === g.step && x.for_grade === crit.grade && x.steps.every((t, i) => t.length === need[i]?.length))
  )
    x = null;
  const f = g?.facts ?? {};
  const items = need.flat();
  const exp = items.find((i) => i.need === 'exponent');
  const fit = items.find((i) => i.need === 'fitted');
  const ctx: Record<string, string | number | null> = {
    batch: s.replies_per_proof,
    fitted: fit ? (fit.k ?? null) : null,
    floor: exp ? (exp.floor ?? null) : null,
    term: exp?.terms && exp.terms.length === 1 ? (exp.terms[0] ?? null) : null,
    bound: f.expression ? sup(f.expression) : null,
    docs: g?.sources?.length ? g.sources.length : null,
    upper: f.upper ? sig(f.upper.value) : null,
    green: f.green ? sig(f.green.value) : null,
    mean: f.mean != null ? sig(f.mean) : null,
    commit: short(s.commit),
  };
  const n: Partial<Record<CountKey, number>> = g
    ? {
        quotes: (g.quotes ?? []).length,
        forms: (g.forms ?? []).length,
        visible: (g.visible ?? []).length,
        notes: (g.read_facts ?? []).length,
        docs: (g.sources ?? []).length,
      }
    : {};
  const counts = COUNTS.filter((k) => n[k[0]]).map(
    (k) => `${fill(k[1], ctx)} (${k[0] === 'visible' && g?.visible_at_least ? 'at least ' : ''}${n[k[0]]})`,
  );
  const who = [...new Set(items.map((i) => i.by).filter((b): b is string => !!b))];
  const oneWho = who.length === 1 && missing > 1 ? (who[0] ?? null) : null;
  const sentence = (x && fill(x.sentence, ctx)) || (crit.reason ? esc(crit.reason) : '');
  return { c: crit, ci, slug: sl, g, have, need, missing, x, ctx, counts, oneWho, sentence };
}

/* ---------------- the site's own words, extracted: their links resolved ---------------- */
/* where the site's own anchors lead here */
const CHECK_IDS = ['run', 'model', 'prompt', 'reply', 'no_weight_file', 'fidelity', 'passed', 'cause-not-run'];
const CRIT_IDS = ['unforgeable', 'weights_hidden', 'faithful_model', 'machine_checked', 'no_trusted_party', 'reading'];
const PAGE_ANCHOR: Readonly<Record<string, string>> = {
  checks: 'checks',
  fidelity: 'fidelity',
  scope: 'criteria',
  proved: 'fidelity',
  tokens: 'cost',
  sides: 'cost',
  'one-time': 'cost',
  parts: 'cost',
  glyph: 'criteria',
  statement: 'statement',
  sessions: 'sessions',
};
const toHref = (url: (a: string) => string, id: string, to: string): { href: string; cls: string } => {
  const [page = '', anchor = ''] = to.split('#');
  let a: string;
  if (page === 'glossary') a = termAddr(anchor);
  else if (page === 'checks')
    a = CHECK_IDS.includes(anchor)
      ? ruleAddr('checks', anchor)
      : CRIT_IDS.includes(anchor)
        ? ruleAddr('criteria', anchor)
        : ruleAddr('figures', anchor);
  else if (page === 'model') a = href(['m', anchor]);
  else if (page === 'mandate') a = href('about');
  else if (page === 'page') a = prover(id, PAGE_ANCHOR[anchor] ?? (/^ck-/.test(anchor) ? 'checks' : null));
  else if (page === 'statement') a = href(['learn', 'read', 'statement']);
  else a = href(['learn', 'read', page]);
  return { href: url(a), cls: page === 'glossary' || page === 'checks' ? 'term' : 'lnk' };
};
const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? (m[1] ?? '') : null;
};
const addClass = (tag: string, cls: string): string => {
  const was = attr(tag, 'class');
  if (was == null) return tag.replace(/>$/, ` class="${cls}">`);
  const list = was.split(/\s+/).filter(Boolean);
  return list.includes(cls) ? tag : tag.replace(/\sclass="[^"]*"/, ` class="${[...list, cls].join(' ')}"`);
};
const unesc = (t: string): string =>
  t.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_m, e: string) =>
    e === 'amp' ? '&' : e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === '#39' ? "'" : ' ',
  );
const textOf = (html: string): string => unesc(html.replace(/<[^>]*>/g, ''));

/* resolve() of js/prover.js on the markup, before it is drawn: a link of the site (data-to) leads here, a link that
   leaves the site inside the site's words (x) is drawn as every other one, and the table of stated bounds names itself
   and each of its links */
export function resolveHtml(html: string, id: string, url: (a: string) => string, x: boolean): string {
  let h = html.replace(/<a\b[^>]*\sdata-to="[^"]*"[^>]*>/g, (tag) => {
    const to = attr(tag, 'data-to') ?? '';
    const r = toHref(url, id, to);
    const t = tag
      .replace(/\sdata-to="[^"]*"/, '')
      .replace(/\shref="[^"]*"/, '')
      .replace(/>$/, ` href="${esc(r.href)}">`);
    return addClass(t, r.cls);
  });
  if (!x) return h;
  h = h.replace(/<table\b[^>]*\sdata-c="[^"]*\bscard\b[^"]*"[^>]*>[\s\S]*?<\/table>/g, (table) => {
    const heads = [
      ...(/<thead>([\s\S]*?)<\/thead>/.exec(table)?.[1] ?? '').matchAll(/<(t[hd])\b[^>]*>([\s\S]*?)<\/\1>/g),
    ].map((m) => textOf(m[2] ?? '').trim());
    const named = table.replace(/^<table\b[^>]*>/, (t) =>
      t.replace(/>$/, ' aria-label="Stated security, one row a property">'),
    );
    return named.replace(/<tbody>([\s\S]*?)<\/tbody>/, (_all, body: string) => {
      const rows = body.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g, (tr, inner: string) => {
        const rh = /<th\b[^>]*>([\s\S]*?)<\/th>/.exec(inner);
        const rhText = rh ? textOf(rh[1] ?? '').trim() : '';
        let i = -1;
        const cells = inner.replace(/<(t[hd])\b[^>]*>[\s\S]*?<\/\1>/g, (cell) => {
          i++;
          return cell.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/g, (a, text: string) =>
            a.replace(
              /^<a\b[^>]*>/,
              (open) =>
                `${open.slice(0, -1)} aria-label="${esc(`${textOf(text).trim()}: ${rhText ? `${rhText}, ` : ''}${heads[i] ?? ''}`)}">`,
            ),
          );
        });
        return tr.replace(inner, () => cells);
      });
      return `<tbody>${rows}</tbody>`;
    });
  });
  return h.replace(/<a\b[^>]*>/g, (tag) => {
    const hr = attr(tag, 'href');
    if (!hr || !/^http/.test(hr) || /\bqt\b/.test(attr(tag, 'data-c') ?? '')) return tag;
    return addClass(tag, 'ext');
  });
}

/* ---------------- drawings ---------------- */
/* plots are drawn in percent of their own width, so they hold at any width with type at its true size */
export const pc = (v: number): string => `${Math.round(v * 1e4) / 100}%`;
export type LogScale = { at: (v: number) => number; ticks: number[]; word: (e: number) => string };
export function logScale(lo: number, hi: number): LogScale {
  const a = Math.floor(Math.log10(lo) + 1e-9);
  const b = Math.ceil(Math.log10(hi) - 1e-9);
  const ticks: number[] = [];
  for (let e = a; e <= b; e++) ticks.push(e);
  return { at: (v) => (Math.log10(v) - a) / (b - a), ticks, word: (e) => sig(10 ** e, 1) };
}

/* a p-value as the site prints it: two figures; at the lowest value the test can return it is a bound. Split where the
   exponent is raised, so a caller joins its own words to either side. */
export type PWords = { head: string; sup: string | null; tail: string };
export function pWords(
  p: number | null | undefined,
  t: { method?: string | null | undefined; n?: number | null | undefined } | null | undefined,
  resamples: number | null | undefined,
): PWords | null {
  if (p == null) return null;
  const mc = !t || t.method === 'monte-carlo';
  const floor = mc ? (resamples ? 1 / (resamples + 1) : null) : t?.n ? 2 ** -t.n : null;
  const at = floor != null && p <= floor * 1.0000001;
  const e = Math.floor(Math.log10(p));
  const op = at && mc ? '<' : '=';
  const tail = at ? ', the test’s floor' : '';
  return p >= 0.001
    ? { head: `p ${op} ${p.toPrecision(2)}`, sup: null, tail }
    : { head: `p ${op} ${(p / 10 ** e).toFixed(1)} × 10`, sup: `−${-e}`, tail };
}

/* the provers a page steps through with the arrows: the others on the same model, in the board's order */
export function stepTo(b: Board, s: BoardSystem, d: number): BoardSystem {
  const list = s.rungRef.systems;
  const i = list.findIndex((x) => x.id === s.id);
  const n = list[(i + d + list.length) % list.length];
  return (n && b.system(n.id)) ?? s;
}
