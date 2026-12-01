/* The reference as the rules draw it, read from rules.json and the board's names: the chapters, Who runs it and the
   glossary, each a list of items. Text fields keep the site's markup; markup.ts draws it. */
import { slug } from '../../app/addr';
import { ASKS } from '../../card/model';
import type { IP } from '../../data/ip';
import type { Block, Entry, RuleRow, RulesWords, Section } from '../../data/rules';
import type { Terms } from './terms';
import { cap, esc, shown } from './text';

export type SecId = 'checks' | 'figures' | 'order' | 'criteria' | 'not-run' | 'compare' | 'about' | 'glossary';
export const SEC_IDS: readonly SecId[] = [
  'checks',
  'figures',
  'order',
  'criteria',
  'not-run',
  'compare',
  'about',
  'glossary',
];

/* what a rule rules: a check, a criterion (with the card's question, Met its yes), a reason a system is not run */
export type Ruled =
  | { t: 'check'; id: string }
  | { t: 'criterion'; id: string; say: string | null }
  | { t: 'reason'; reason: string }
  | { t: 'none' };

export type Table = { id: string; title: string; head: string[]; rows: string[][] };

export type Item = {
  id: string;
  sec: SecId;
  /* the name shown */
  name: string;
  /* the label under the name: the term a rule is known by */
  sub: string | null;
  lead: string | null;
  rows: RuleRow[];
  blocks: Block[];
  table: Table | null;
  ruled: Ruled;
  /* other ids the item answers to */
  also: string[];
  /* the term the item is (a figure the glossary defines), the term its onward link names */
  term: string | null;
  gloss: string | null;
  /* the sentence a card prints that the item rules */
  card: string | null;
  /* other names the finder looks it up by */
  find: string;
  /* a body that is a list or a table says, closed, how long it is */
  count: { n: number; what: 'lines' | 'reasons' } | null;
  /* the first part of Who runs it: headed by the page's h1, no name of its own, no small cards */
  bare: boolean;
};

export type Sec = {
  id: SecId;
  title: string;
  /* fold: a rule opens in place; flat: every item is open */
  form: 'fold' | 'flat';
  /* how each prover on the board stands on its rules is drawn */
  stand: boolean;
  /* a place of its own, not a chapter of the row (Who runs it) */
  apart: boolean;
  /* paragraphs of the site's markup */
  lead: string[];
  /* the Learn pages beside the head, as the site's links */
  side: string[];
  scale: string[] | null;
  items: Item[];
};

type Init = Partial<Omit<Item, 'sec' | 'name' | 'count'>> & { id: string; name: string };

/* the two multiples, as a card says them: each row of Figures says which sentence it rules */
const ON_CARD = {
  proving: 'Proving one reply costs N× serving it',
  multiple: 'Writing a reply this prover’s way, then proving it, costs N× serving it',
};
const FIG_MORE: Readonly<Record<string, { card?: string; gloss: string }>> = {
  proving: { card: ON_CARD.proving, gloss: 'proving-vs-serving' },
  multiple: { card: ON_CARD.multiple, gloss: 'cost-vs-serving' },
  'one-time': { gloss: 'one-time-work' },
};
/* other names a rule is looked for by: never printed, the finder reads them */
export const FIG_FIND: ReadonlyMap<string, string> = new Map([
  ['multiple', 'multiple writing then proving total'],
  ['check-time', 'verify time time to check'],
  ['fidelity-figure', 'same tokens'],
  ['proving', 'proving cost proving multiple'],
]);
const FIG_ALSO: Readonly<Record<string, string[]>> = {
  proving: ['proving-vs-serving'],
  'one-time': ['once', 'one-time-work'],
  multiple: ['cost-vs-serving', 'total', 'writing-then-proving'],
  rate: ['tokens-per-second'],
  cost: ['cost-per-reply', 'usd'],
  'check-time': ['verify-time', 'verify'],
  'proof-size': ['proof'],
  'fidelity-figure': ['fidelity'],
  kl: ['kl-divergence'],
};
/* the figures that lead the chapter, and the terms that stand for one the data does not hold */
const FIG_LEAD = ['proving', 'multiple', 'one-time'];
const FIG_TERM: Readonly<Record<string, string>> = { proving: 'proving-vs-serving', 'one-time': 'one-time-work' };
/* names this file gives to what the site's page heads with one word: the anchors stay the site's */
const ORDER_NAME: Readonly<Record<string, string>> = {
  above: 'Ranks ahead when',
  below: 'After the ranked',
  criteria: 'Criteria do not count',
  models: 'Never across models',
};
const PART_NAME: Readonly<Record<string, string>> = { ties: 'Our ties to the systems' };

const noGlyph = (id: string): string => id.replace(/glyph/g, 'criteria');
const isGradeRow = (r: RuleRow): boolean => /^<span data-grade=/.test(r.h ?? '');

function sectionOf(R: RulesWords, id: string): Section {
  const s = R.checks.sections.find((x) => x.id === id);
  if (!s) throw new Error(`rules.json: no section ${id}`);
  return s;
}

const entry = (e: Entry, more: Partial<Init> = {}): Init => ({
  id: e.id || slug(e.name),
  name: e.name,
  sub: e.term || null,
  lead: e.lead || null,
  rows: e.rows,
  ...more,
});

function item(sec: SecId, i: Init): Item {
  const rows = i.rows ?? [];
  const ruled = i.ruled ?? { t: 'none' };
  const lead = i.lead ?? null;
  const say = ruled.t === 'criterion' ? ruled.say : null;
  const table = i.table ?? null;
  let count: Item['count'] = null;
  if (table) count = { n: table.rows.length, what: 'lines' };
  else if (!lead && !say && rows.length > 1 && rows.every(isGradeRow)) count = { n: rows.length, what: 'reasons' };
  return {
    id: i.id,
    sec,
    name: shown(i.name),
    sub: i.sub ?? null,
    lead,
    rows,
    blocks: i.blocks ?? [],
    table,
    ruled,
    also: i.also ?? [],
    term: i.term ?? null,
    gloss: i.gloss ?? null,
    card: i.card ?? null,
    find: i.find ?? '',
    count,
    bare: i.bare ?? false,
  };
}

export function sections(IP: IP, R: RulesWords, T: Terms): Sec[] {
  const checks = sectionOf(R, 'checks');
  const figures = sectionOf(R, 'figures');
  const order = sectionOf(R, 'order');
  const glyph = sectionOf(R, 'glyph');
  const notRun = sectionOf(R, 'not-run');
  /* the two questions a card puts the right way round */
  const ask = (id: string): string | null => {
    const stored = IP.criteria_asks[id];
    return stored === undefined ? null : ASKS[id] || stored || null;
  };

  const fromTerm = (id: string, tid: string, more: Partial<Init>): Init => {
    const t = T.byId(tid);
    return { id, name: t?.name ?? '', lead: null, rows: [{ k: '', h: t?.h ?? '' }], also: [tid], term: tid, ...more };
  };
  const figEntry = (e: Entry): Init => {
    const id = e.id ?? '';
    const more = FIG_MORE[id];
    return entry(e, {
      also: FIG_ALSO[id] ?? [],
      find: FIG_FIND.get(id) ?? '',
      ...(more && T.byId(more.gloss) ? more : {}),
    });
  };
  const figItems = (): Init[] => {
    const by = new Map(figures.entries.map((e) => [e.id ?? '', e]));
    const out: Init[] = [];
    for (const id of FIG_LEAD) {
      const e = by.get(id);
      const g = FIG_TERM[id];
      if (e) out.push(figEntry(e));
      else if (g && T.byId(g))
        out.push(
          fromTerm(id, g, { find: FIG_FIND.get(id) ?? '', ...(id === 'proving' ? { card: ON_CARD.proving } : {}) }),
        );
    }
    return [...out, ...figures.entries.filter((e) => !FIG_LEAD.includes(e.id ?? '')).map(figEntry)];
  };
  const aboutRow = (sec: string, k: string): string[] => {
    const r = R.mandate.sections.find((x) => x.id === sec)?.rows.find((x) => x.k === k);
    return r ? [r.h ?? ''] : [];
  };
  const orderId = (r: RuleRow): string => noGlyph(r.id || slug(r.k));
  const table = checks.table;

  const sec = (
    id: SecId,
    title: string,
    o: { form?: Sec['form']; stand?: boolean; apart?: boolean; lead: string[]; side?: string[]; scale?: string[] },
    items: Init[],
  ): Sec => ({
    id,
    title,
    form: o.form ?? 'fold',
    stand: o.stand ?? false,
    apart: o.apart ?? false,
    lead: o.lead,
    side: o.side ?? [],
    scale: o.scale ?? null,
    items: items.map((i) => item(id, i)),
  });

  return [
    sec(
      'checks',
      'Checks',
      {
        stand: true,
        lead: checks.lead.filter((l) => l.id === 'passed').map((l) => l.h),
        side: checks.lead.filter((l) => !l.id).map((l) => l.h),
      },
      [
        ...checks.entries.map((e) => {
          const n = e.id ? IP.check_names[e.id] : undefined;
          return entry(e, n && e.id ? { ruled: { t: 'check', id: e.id }, also: [slug(n)] } : { also: ['not-decided'] });
        }),
        ...checks.lead.flatMap((l) =>
          l.id && l.id !== 'passed'
            ? [{ id: l.id, name: cap(l.id.replace(/-/g, ' ')), lead: null, rows: [{ k: '', h: l.h }] }]
            : [],
        ),
        ...(table ? [{ id: table.id, name: table.title, lead: null, rows: [], table }] : []),
      ],
    ),
    sec('figures', 'Figures', { stand: true, lead: aboutRow('how-to-check-us', 'Labels') }, figItems()),
    sec(
      'order',
      'Order of the cards',
      {
        form: 'flat',
        stand: true,
        lead: R.method.summary
          .split(/(?<=\.)\s+/)
          .slice(1, 2)
          .map(esc),
      },
      order.rows.map((r) => ({
        id: orderId(r),
        name: ORDER_NAME[orderId(r)] ?? cap(r.k ?? ''),
        lead: null,
        rows: [{ k: '', h: r.h ?? '' }],
        also: [slug(r.k), r.id || ''],
      })),
    ),
    sec(
      'criteria',
      'Criteria and grades',
      { stand: true, lead: glyph.lead.map((l) => l.h), ...(glyph.scale ? { scale: glyph.scale } : {}) },
      glyph.entries.map((e) => {
        const n = e.id ? IP.criteria_names[e.id] : undefined;
        return entry(
          e,
          n && e.id
            ? { ruled: { t: 'criterion', id: e.id, say: ask(e.id) }, also: [slug(n)] }
            : { id: e.id || 'why-low' },
        );
      }),
    ),
    sec(
      'not-run',
      'Why a system is not run',
      { lead: notRun.lead.map((l) => l.h) },
      notRun.entries.map((e) =>
        entry(e, {
          ruled: { t: 'reason', reason: e.name.toLowerCase() },
          id: (e.id ?? '').replace(/^nr-/, ''),
          also: [e.id ?? ''],
        }),
      ),
    ),
    sec(
      'compare',
      R.method.title,
      { form: 'flat', lead: [esc(R.method.summary), ...R.method.intro.map((b) => b.h)] },
      R.method.parts.map((p) => ({ id: noGlyph(p.id), name: p.name, blocks: p.blocks, also: [p.id] })),
    ),
    sec(
      'about',
      'Who runs it',
      { form: 'flat', apart: true, lead: [esc(R.mandate.belief)] },
      R.mandate.sections.map((s) => ({
        id: s.id,
        name: PART_NAME[s.id] ?? s.title,
        rows: s.rows,
        bare: s.id === 'who-runs-it',
      })),
    ),
    sec('glossary', R.glossary.title, { form: 'flat', lead: [esc(R.glossary.summary)] }, []),
  ];
}
