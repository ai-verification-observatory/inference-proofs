/* The reference as js/rules.js reads it: the chapters, Who runs it, the glossary, each a list of items; the names an
   address answers to; the site's text drawn with its retired words changed, its links leading somewhere here and the
   names it holds made links; how each prover on the board stands on a rule. A port of the pure half of rules.js, case
   for case: nothing here touches the DOM, so the server and the browser draw the same strings.

   Text a rule holds is the site's markup (rules.json). It is drawn as rules.js drew it, into strings rendered with
   dangerouslySetInnerHTML by View.tsx; a style attribute of the old strings is a class of lib/vars.ts here. */
import { href, slug } from '../../app/addr';
import type { Board, BoardSystem } from '../../app/board';
import { url } from '../../app/nav';
import type { FinderEntry } from '../../app/views';
import { words as retired } from '../../app/words';
import { ASKS, ink as inkOf, world } from '../../card/model';
import type { Figure, IP, Rung } from '../../data/ip';
import type { Block, Entry, RuleRow, RulesWords, Section, Term } from '../../data/rules';
import type { View } from '../../data/view';
import { fmt as F, sig } from '../../lib/format';
import { vars } from '../../lib/vars';

/* ================= small helpers ================= */
export const esc = (t: unknown): string =>
  String(t ?? '').replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
const plain = (h: string | null | undefined): string => String(h ?? '').replace(/<[^>]+>/g, '');
export const first = (t: string): string => {
  const m = /^([\s\S]*?[.?!])(?=\s|$)/.exec(t);
  return m?.[1] ?? t;
};
const cap = (t: string): string => (t ? (t[0] ?? '').toUpperCase() + t.slice(1) : t);
/* "a formula in letters the next rows define: what it means" says, closed, what it means */
const plainHalf = (t: string): string => {
  const m = /^[^:]*\b[bcm]\b[^:]*: (.+)$/.exec(t);
  return m?.[1] ? cap(m[1]) : t;
};
export const shortModel = (m: string): string => String(m).split(' ').slice(0, 3).join(' ');
const num = (v: number | null | undefined): string => sig(v);
type Val = Figure | number | null | undefined;
const val = (o: Val): number | null => (o == null ? null : typeof o === 'number' ? o : o.v);
/* the address of a path, as a link's href */
const H = (...p: Array<string | null | undefined>): string => href(p);
const U = (...p: Array<string | null | undefined>): string => url(H(...p));
/* the cross that closes a term opened in place (App.icon.close) */
export const xSVG =
  '<svg class="ico is-x" viewBox="0 0 14 14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M2 2l10 10M12 2 2 12"/></svg>';
const words = (t: string | null | undefined): string => retired(t);
const shown = (t: string): string => plain(words(String(t).replace(/&#x27;/g, "'")));

/* ================= the shapes ================= */
export type Sec = {
  id: string;
  title: string;
  stand?: boolean;
  flat?: boolean;
  apart?: boolean;
  lead: string[];
  side?: string[];
  scale?: string[];
  items: Item[];
};
export type Item = {
  id: string;
  name: string;
  sub?: string | null;
  lead?: string | null;
  rows?: RuleRow[];
  sec: Sec;
  also?: string[];
  check?: string;
  criterion?: string;
  say?: string | null;
  reason?: string;
  table?: { id: string; title: string; head: string[]; rows: string[][] };
  blocks?: Block[];
  quiet?: boolean;
  bare?: boolean;
  term?: string;
  card?: string;
  gloss?: string;
  find?: string;
  count?: [number, string];
};
type ItemInit = Omit<Item, 'sec'>;
export type TermX = Term & { dn: string; key: string };
/* a definition: a glossary term, or a letter of a formula (m) that opens its rule */
export type Def = { id: string; dn: string; h: string; short?: string | undefined; rule?: [string, string] };
export type Ctx = { self?: string | null; seen?: Set<string>; auto?: boolean; cards?: Set<string> };
export type CardRef = { kind: 'prover' | 'model' | 'notrun'; id: string };
export type Params = { sec: string | null; item: string | null; term: string | null; at: string | null };

/* ================= the board, as the cards print it ================= */
const GRADE_INK: Record<string, string> = {
  Met: 'is-green',
  'Mostly met': 'is-amber',
  'Partly met': 'is-amber is-lower',
  'Not met': 'is-red',
  Failed: 'is-red',
  'Not stated': 'is-red is-open',
  'Not decided': 'is-hollow',
};
const cell = (cls: string): string => `<i class="cell ${cls || 'is-hollow'}" aria-hidden="true"></i>`;
const grade = (name: string, cls?: string): string =>
  `<span class="mark">${cell(cls || GRADE_INK[name] || 'is-hollow')}<b>${esc(name)}</b></span>`;
const CHECK: Record<string, [string, string]> = {
  held: ['Passed', 'is-green'],
  failed: ['Failed', 'is-red'],
  undecided: ['Not decided', 'is-hollow'],
};
const causeWords = (c: { cause: string | null }): string => (c.cause === 'not run' ? 'not run yet' : c.cause || '');
const gradeInk = (c: { ink: string; step: string; grade: string }): string =>
  c.ink === 'green'
    ? 'is-green'
    : c.ink === 'amber'
      ? `is-amber${c.step === 'amber_lower' ? ' is-lower' : ''}`
      : c.ink === 'red'
        ? `is-red${c.grade === 'Not stated' ? ' is-open' : ''}`
        : 'is-hollow';
/* App.fig: '18.78 MB' -> <span class="fig"><b>18.78</b><i>MB</i></span> */
const fig = (text: string, cls?: string): string => {
  const t = String(text);
  const i = t.lastIndexOf(' ');
  return `<span class="fig${cls ? ` ${cls}` : ''}"><b>${esc(i < 0 ? t.replace(/×$/, '') : t.slice(0, i))}</b>${i < 0 ? (/×$/.test(t) ? '<i class="x">×</i>' : '') : `<i>${esc(t.slice(i + 1))}</i>`}</span>`;
};
const standing = (s: { passed: boolean; standing: string }): string =>
  `<span class="standing ${s.passed ? 'is-green' : 'is-hollow'}">${esc(s.standing)}</span>`;

/* ================= the model ================= */
export type RowVM = { cls: string; a: string | null; fig: 'board' | 'serving' | null; inner: string; on: CardRef[] };
export type CellsVM =
  | { one: true; html: string }
  | { one: false; cols: Array<{ i: number; m: string; inner: string }> };
export type BandVM =
  | { many: false; rows: Array<{ m: string; inner: string }> }
  | { many: true; groups: Array<{ label: string | null; cells: Array<{ m: string; inner: string }> }> };
export type Piece =
  | { t: 'row'; row: RowVM; gr: number }
  | { t: 'on'; cards: CardRef[]; gr: number }
  | { t: 'say'; html: string }
  | { t: 'cells'; vm: CellsVM; span: number }
  | { t: 'toggle'; href: string }
  | { t: 'band'; vm: BandVM; gr: number };
export type ItemVM = {
  id: string;
  cls: string;
  label: string | null;
  name: null | { flat: boolean; href: string; text: string; open: boolean };
  sub: string | null;
  card: string | null;
  onward: Array<{ href: string; text: string }>;
  rest: Piece[];
};
export type TermVM = { id: string; dn: string; href: string; at: boolean; v: string; on: CardRef[] };
export type HeadVM = {
  title: string;
  side: Array<{ href: string; text: string }>;
  lead: string[];
  scale: string | null;
  letters: string[] | null;
  margin: boolean;
  heads: Array<{ i: number; m: string }>;
  across: string | null;
};
export type ListEntry = { t: 'item'; vm: ItemVM } | { t: 'letter'; L: string } | { t: 'term'; vm: TermVM };

export type Model = ReturnType<typeof build>;
const cache = new WeakMap<RulesWords, { ip: IP; view: View; m: Model }>();
export function model(b: Board, v: View, R: RulesWords): Model {
  const c = cache.get(R);
  if (c && c.ip === b.ip && c.view === v) return c.m;
  const m = build(b, v, R);
  cache.set(R, { ip: b.ip, view: v, m });
  return m;
}

function build(B: Board, V: View, R: RulesWords) {
  const IP = B.ip;
  const W = world({ ip: IP, view: V });
  /* the two questions card.js puts the right way round (IP.criteria_asks after js/card.js) */
  const ASK: Record<string, string> = { ...IP.criteria_asks };
  for (const k of Object.keys(ASKS)) if (k in ASK) ASK[k] = ASKS[k] ?? '';
  const ink = (r: Pick<Rung, 'id'> | BoardSystem | null): string => inkOf(W, r && 'rungRef' in r ? r.rungRef : r);
  const mv = (r: Pick<Rung, 'id'> | BoardSystem): string => vars({ '--m': ink(r) });

  /* ================= the board, read ================= */
  const systems = (): BoardSystem[] => B.systems;
  const cols = (): BoardSystem[] => (systems().length <= 2 ? systems() : []);
  const viewRow = (s: BoardSystem) => {
    for (const r of V.rungs) for (const row of r.rows) if (row.system === s.id && r.id === s.rung) return row;
    return null;
  };
  const inked = (s: BoardSystem, html: string): string => `<span class="rules-tag ${mv(s)}">${html}</span>`;

  /* ================= the reference ================= */
  const sectionOf = (id: string): Section => {
    const s = R.checks.sections.find((x) => x.id === id);
    if (!s) throw new Error(`rules.json: no section ${id}`);
    return s;
  };
  const CK = {
    checks: sectionOf('checks'),
    figures: sectionOf('figures'),
    order: sectionOf('order'),
    glyph: sectionOf('glyph'),
    notRun: sectionOf('not-run'),
  };
  const TERMS0: TermX[] = R.glossary.terms.map((t) => {
    const dn = shown(t.name);
    return { ...t, dn, key: dn.replace(/^The /, '') };
  });
  const TERM = new Map<string, TermX>(TERMS0.map((t) => [t.id, t]));
  const TERMS = TERMS0.slice().sort((a, b) => a.key.localeCompare(b.key, 'en', { sensitivity: 'base' }));
  const letterKey = (t: TermX): string => (t.key[0] ?? '').toUpperCase();
  const LETTERS = [...new Set(TERMS.map(letterKey))];
  const letters = (): string[] => LETTERS;

  const entry = (e: Entry, more?: Partial<ItemInit> | null): ItemInit => ({
    id: e.id || slug(e.name),
    name: e.name,
    sub: e.term || null,
    lead: e.lead || null,
    rows: e.rows || [],
    ...(more ?? {}),
  });
  const fromTerm = (id: string, tid: string, more?: Partial<ItemInit> | null): ItemInit => {
    const t = TERM.get(tid);
    return {
      id,
      name: t?.name ?? '',
      lead: null,
      rows: [{ k: '', h: t?.h ?? '' }],
      also: [tid],
      term: tid,
      ...(more ?? {}),
    };
  };
  /* the two multiples, as a card says them: each row of Figures says which sentence it rules */
  const ON_CARD = {
    proving: 'Proving one reply costs N× serving it',
    multiple: 'Writing a reply this prover’s way, then proving it, costs N× serving it',
  };
  const FIG_MORE: Record<string, { card?: string; gloss: string }> = {
    proving: { card: ON_CARD.proving, gloss: 'proving-vs-serving' },
    multiple: { card: ON_CARD.multiple, gloss: 'cost-vs-serving' },
    'one-time': { gloss: 'one-time-work' },
  };
  /* other names a rule is looked for by: never printed, the finder reads them */
  const FIG_FIND: Record<string, string> = {
    multiple: 'multiple writing then proving total',
    'check-time': 'verify time time to check',
    'fidelity-figure': 'same tokens',
    proving: 'proving cost proving multiple',
  };
  const FIG_ALSO: Record<string, string[]> = {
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
  const figEntry = (e: Entry): ItemInit => {
    const id = e.id ?? '';
    const more = FIG_MORE[id];
    return entry(e, {
      also: FIG_ALSO[id] || [],
      find: FIG_FIND[id] || '',
      ...(more && TERM.get(more.gloss) ? more : {}),
    });
  };
  const figItems = (): ItemInit[] => {
    const by = new Map(CK.figures.entries.map((e) => [e.id ?? '', e]));
    const lead = ['proving', 'multiple', 'one-time'];
    const gl: Record<string, string> = { proving: 'proving-vs-serving', 'one-time': 'one-time-work' };
    const out: ItemInit[] = [];
    for (const id of lead) {
      const e = by.get(id);
      const g = gl[id];
      if (e) out.push(figEntry(e));
      else if (g && TERM.get(g))
        out.push(fromTerm(id, g, { find: FIG_FIND[id] || '', ...(id === 'proving' ? { card: ON_CARD.proving } : {}) }));
    }
    return [...out, ...CK.figures.entries.filter((e) => !lead.includes(e.id ?? '')).map(figEntry)];
  };
  const aboutRow = (sec: string, k: string): string[] => {
    const s = R.mandate.sections.find((x) => x.id === sec);
    const r = s?.rows.find((x) => x.k === k);
    return r ? [r.h ?? ''] : [];
  };
  const noGlyph = (id: string): string => String(id).replace(/glyph/g, 'criteria');
  /* names this file gives to what the site's page heads with one word: the anchors stay the site's */
  const ORDER_NAME: Record<string, string> = {
    above: 'Ranks ahead when',
    below: 'After the ranked',
    criteria: 'Criteria do not count',
    models: 'Never across models',
  };
  const PART_NAME: Record<string, string> = { ties: 'Our ties to the systems' };
  const KEY_NAME: Record<string, string> = { further: 'one more proved reply' };
  const orderId = (r: RuleRow): string => noGlyph(r.id || slug(r.k));
  const checkName = (id: string | undefined): string | undefined => (id ? IP.check_names[id] : undefined);
  const critName = (id: string | undefined): string | undefined => (id ? IP.criteria_names[id] : undefined);
  const tableOf = CK.checks.table;

  const SECS0: Array<Omit<Sec, 'items'> & { items: ItemInit[] }> = [
    {
      id: 'checks',
      title: 'Checks',
      stand: true,
      lead: CK.checks.lead.filter((l) => l.id === 'passed').map((l) => l.h),
      side: CK.checks.lead.filter((l) => !l.id).map((l) => l.h),
      items: [
        ...CK.checks.entries.map((e) => {
          const n = checkName(e.id);
          return entry(e, n && e.id ? { check: e.id, also: [slug(n)] } : { also: ['not-decided'] });
        }),
        ...CK.checks.lead
          .filter((l): l is { h: string; id: string } => !!l.id && l.id !== 'passed')
          .map((l) => ({ id: l.id, name: cap(l.id.replace(/-/g, ' ')), lead: null, rows: [{ k: '', h: l.h }] })),
        ...(tableOf ? [{ id: tableOf.id, name: tableOf.title, lead: null, rows: [], table: tableOf }] : []),
      ],
    },
    { id: 'figures', title: 'Figures', stand: true, lead: aboutRow('how-to-check-us', 'Labels'), items: figItems() },
    {
      id: 'order',
      title: 'Order of the cards',
      stand: true,
      flat: true,
      lead: String(R.method.summary)
        .split(/(?<=\.)\s+/)
        .slice(1, 2)
        .map(esc),
      items: CK.order.rows.map((r) => ({
        id: orderId(r),
        name: ORDER_NAME[orderId(r)] || cap(r.k ?? ''),
        lead: null,
        rows: [{ k: '', h: r.h ?? '' }],
        also: [slug(r.k), r.id || ''],
      })),
    },
    {
      id: 'criteria',
      title: 'Criteria and grades',
      stand: true,
      lead: CK.glyph.lead.map((l) => l.h),
      ...(CK.glyph.scale ? { scale: CK.glyph.scale } : {}),
      /* a criterion's closed row asks the card's question (Met is its yes); the site's longer question is in the
         opened rule */
      items: CK.glyph.entries.map((e) => {
        const n = critName(e.id);
        return entry(
          e,
          n && e.id ? { criterion: e.id, say: ASK[e.id] || null, also: [slug(n)] } : { id: e.id || 'why-low' },
        );
      }),
    },
    {
      id: 'not-run',
      title: 'Why a system is not run',
      lead: CK.notRun.lead.map((l) => l.h),
      items: CK.notRun.entries.map((e) =>
        entry(e, { reason: e.name.toLowerCase(), id: (e.id ?? '').replace(/^nr-/, ''), also: [e.id ?? ''] }),
      ),
    },
    {
      id: 'compare',
      title: R.method.title,
      flat: true,
      lead: [esc(R.method.summary), ...R.method.intro.map((b) => b.h)],
      items: R.method.parts.map((p) => ({ id: noGlyph(p.id), name: p.name, blocks: p.blocks, also: [p.id] })),
    },
    /* who runs it is a place of its own (apart): not a chapter of the row, not in the contents. Its first part is
       headed by the page's h1 (bare) */
    {
      id: 'about',
      title: 'Who runs it',
      flat: true,
      apart: true,
      lead: [esc(R.mandate.belief)],
      items: R.mandate.sections.map((s) => ({
        id: s.id,
        name: PART_NAME[s.id] || s.title,
        rows: s.rows,
        quiet: s.id === 'who-runs-it',
        bare: s.id === 'who-runs-it',
      })),
    },
    { id: 'glossary', title: R.glossary.title, flat: true, lead: [esc(R.glossary.summary)], items: [] },
  ];
  /* a rule whose body is a list or a table says, closed, how long it is: its names show when it opens */
  const SECS: Sec[] = SECS0.map((s0) => {
    const s: Sec = { ...s0, items: [] };
    s.items = s0.items.map((i0) => {
      const i: Item = { ...i0, sec: s, name: shown(i0.name) };
      if (i.table) i.count = [i.table.rows.length, 'lines'];
      else if (
        !i.lead &&
        !i.say &&
        (i.rows || []).length > 1 &&
        (i.rows || []).every((r) => /^<span data-grade=/.test(r.h || ''))
      )
        i.count = [(i.rows || []).length, 'reasons'];
      return i;
    });
    return s;
  });
  const SEC = new Map(SECS.map((s) => [s.id, s]));
  const secOf = (id: string): Sec => {
    const s = SEC.get(id);
    if (!s) throw new Error(`no section ${id}`);
    return s;
  };
  const ROW = SECS.filter((s) => !s.apart);
  const secHref = (s: Sec): string =>
    s.id === 'about' ? H('about') : s.id === 'glossary' ? H('glossary') : H('rules', s.id);
  const itemHref = (i: Item): string => (i.sec.id === 'about' ? H('about', i.id) : H('rules', i.sec.id, i.id));
  const SEC_ALIAS: Record<string, string> = {
    'who-runs-it': 'about',
    mandate: 'about',
    glyph: 'criteria',
    'criteria-and-grades': 'criteria',
    notrun: 'not-run',
    'systems-not-run': 'not-run',
    method: 'compare',
    'how-we-compare': 'compare',
    'order-of-the-cards': 'order',
  };
  const findSec = (id: string | null | undefined): Sec | null =>
    !id ? null : SEC.get(id) || SEC.get(SEC_ALIAS[id] ?? '') || null;
  const ALSO: Record<string, string> = {
    once: 'one-time',
    'one-time-work': 'one-time',
    sessions: 'the-figure',
    glyph: 'criteria',
    'order-and-the-glyph': 'order-and-the-criteria',
  };
  const findItem = (s: Sec | null | undefined, id: string | null | undefined): Item | null => {
    if (!id || !s) return null;
    const al = ALSO[id];
    return (
      s.items.find((i) => i.id === id) ||
      (al ? s.items.find((i) => i.id === al) : undefined) ||
      s.items.find(
        (i) => (i.also || []).includes(id) || slug(i.name) === id || slug(i.name.replace(/ check$/i, '')) === id,
      ) ||
      s.items.find((i) => (i.rows || []).some((r) => r.id === id)) ||
      null
    );
  };
  const findTerm = (id: string | null | undefined): TermX | null => {
    if (!id) return null;
    return (
      TERM.get(id) ||
      TERMS0.find((t) =>
        String(t.name)
          .split(/, | and /)
          .some((p) => slug(p) === id),
      ) ||
      TERMS0.find(
        (t) =>
          slug(t.name) === id ||
          slug(t.dn) === id ||
          slug(t.key) === id ||
          slug(t.name) === String(id).replace(/s$/, ''),
      ) ||
      null
    );
  };

  /* an anchor of the site's pages, as an address here */
  const ANCH = new Map<string, string>();
  for (const s of SECS) {
    ANCH.set(s.id, secHref(s));
    for (const i of s.items) {
      ANCH.set(i.id, itemHref(i));
      for (const r of i.rows || []) if (r.id) ANCH.set(r.id, itemHref(i));
      for (const a of i.also || []) if (!ANCH.has(a)) ANCH.set(a, itemHref(i));
    }
  }
  ANCH.set('glyph', secHref(secOf('criteria')));
  ANCH.set('passed', secHref(secOf('checks')));
  ANCH.set('checks', secHref(secOf('checks')));
  const NAME_AT = new Map<string, string>();
  for (const s of SECS) for (const i of s.items) for (const a of i.also || []) if (a) NAME_AT.set(a, i.name);
  for (const s of SECS) for (const i of s.items) NAME_AT.set(i.id, i.name);
  for (const s of SECS) NAME_AT.set(s.id, s.title);
  NAME_AT.set('glyph', secOf('criteria').title);
  NAME_AT.set('passed', secOf('checks').title);
  /* the site's text, before it is read: a link it calls "the checks page" is named after what it opens */
  const named = (h: string | null | undefined): string =>
    String(h || '')
      .replace(
        /Each petal(?:'|&#x27;)s exact criteria live on the (?=<a data-t="rule")/g,
        "Each criterion's exact rules are under ",
      )
      .replace(/(<a data-t="rule" data-to="([^"]*)">)(?:the )?checks page(?=<\/a>)/g, (m, a: string, to: string) => {
        const n = NAME_AT.get(to);
        return n ? a + esc(n) : m;
      });
  const ABOUT = new Map<string, string>();
  for (const i of secOf('about').items) {
    ABOUT.set(i.id, itemHref(i));
    for (const r of i.rows || []) if (r.id) ABOUT.set(r.id, itemHref(i));
  }

  /* ================= text, drawn ================= */
  function linkTag(attrs: string): string {
    const t = (/data-t="([^"]*)"/.exec(attrs) || [])[1];
    const to = ((/data-to="([^"]*)"/.exec(attrs) || [])[1] || '').replace(/&amp;/g, '&');
    const hr = (/href="([^"]*)"/.exec(attrs) || [])[1];
    if (t === 'ext') return `<a class="ext" href="${hr}" target="_blank" rel="noopener noreferrer">`;
    if (t === 'term') {
      const tm = findTerm(to);
      return tm
        ? `<a class="term" data-term="${esc(tm.id)}" href="${U('glossary', tm.id)}">`
        : `<a class="lnk" href="${U('glossary')}">`;
    }
    const h =
      t === 'rule'
        ? ANCH.get(to) || H('rules')
        : t === 'compare'
          ? H('rules', 'compare', to)
          : t === 'about'
            ? ABOUT.get(to) || H('about')
            : t === 'read'
              ? H('learn', 'read', to.split('#')[0])
              : t === 'prover'
                ? H('p', to)
                : t === 'model'
                  ? H('m', to)
                  : t === 'learn'
                    ? H('learn')
                    : t === 'auto'
                      ? H('autoresearch')
                      : '/';
    return `<a class="lnk" href="${url(h)}">`;
  }
  /* names the text may hold without a link: a prover, a model, a system not run, a check, a criterion, a figure, a term */
  const reOf = (n: string, flags?: string): RegExp =>
    new RegExp(`(^|[^A-Za-z0-9-])(${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![A-Za-z0-9])`, flags || '');
  type Named = { n: string; kind: 'prover' | 'model' | 'notrun'; id: string; href: string };
  const NAMED: Named[] = [];
  for (const s of systems()) NAMED.push({ n: s.name, kind: 'prover', id: s.id, href: H('p', s.id) });
  for (const r of B.rungs) {
    NAMED.push({ n: r.model, kind: 'model', id: r.id, href: H('m', r.id) });
    if (shortModel(r.model) !== r.model)
      NAMED.push({ n: shortModel(r.model), kind: 'model', id: r.id, href: H('m', r.id) });
  }
  for (const n of IP.not_run) NAMED.push({ n: n.name, kind: 'notrun', id: n.id, href: H('not-run', slug(n.reason)) });
  type Ref = { n: string; self: string; href: string };
  const REFS: Ref[] = [];
  for (const [id, n] of Object.entries(IP.check_names)) {
    REFS.push({ n: `${n} check`, self: id, href: H('rules', 'checks', id) });
    if (/ /.test(n)) REFS.push({ n, self: id, href: H('rules', 'checks', id) });
  }
  for (const [id, n] of Object.entries(IP.criteria_names))
    REFS.push({ n: n === 'Fidelity' ? 'Fidelity criterion' : n, self: id, href: H('rules', 'criteria', id) });
  REFS.push(
    { n: 'Fidelity figure', self: 'fidelity-figure', href: H('rules', 'figures', 'fidelity-figure') },
    { n: 'Cost vs serving', self: 'multiple', href: H('rules', 'figures', 'multiple') },
    { n: 'Proving vs serving', self: 'proving', href: H('rules', 'figures', 'proving') },
  );
  /* glossary terms that are safe to find in running text: more than one word, or a word that means one thing */
  const ONE_WORD = [
    'Soundness',
    'Completeness',
    'Commitment',
    'Quantization',
    'Harness',
    'Adapter',
    'Sumcheck',
    'Witness',
    'Lean',
    'Fiat-Shamir',
    'FRI',
    'AIR',
  ];
  const NO_TERM = [
    'Not decided',
    'Not met',
    'Not stated',
    'Next step',
    'Read as',
    'Number format',
    'Shown above',
    'Missing for Met',
    'Not decided (check)',
    'Passed (check)',
    'Failed (check)',
    'Met, Mostly met, Partly met',
    'Cost vs serving',
    'Proving vs serving',
    'Fidelity figure',
    'Trust assumptions',
    'Formally verified',
    'Glyph',
  ];
  const AUTO = R.glossary.terms
    .filter(
      (t) =>
        !NO_TERM.includes(t.name) &&
        !/ check$/.test(t.name) &&
        (/[ -]/.test(t.name) || ONE_WORD.includes(t.name)) &&
        t.name.length < 34,
    )
    .map((t) => ({ n: t.name, term: t.id }));
  type Pat = { re: RegExp; n: string; kind?: string; id?: string; self?: string; href?: string; term?: string };
  const PATS: Pat[] = [
    ...NAMED.map((x) => ({ re: reOf(x.n), ...x })),
    ...REFS.map((x) => ({ re: reOf(x.n), ...x })),
    ...AUTO.map((x) => ({ re: reOf(x.n, 'i'), ...x })),
  ].sort((a, b) => b.n.length - a.n.length);

  const SELF_OF: Record<string, string> = { 'cost-vs-serving': 'multiple', 'proving-vs-serving': 'proving' };
  const LET = new Map<string, Def>();
  const mRow = (CK.figures.entries.find((e) => e.id === 'multiple')?.rows || []).find((r) => r.k === 'm');
  if (mRow) LET.set('m', { id: 'm', dn: 'm', h: mRow.h ?? '', rule: ['figures', 'multiple'] });
  const M_RE = /\b(session|steady multiple|Steady GPU time) m\b/;
  /* rich(html, ctx): ctx {self: the item's own id, seen: a term is linked once an item, auto: false leaves names alone} */
  function rich(h: string | null | undefined, ctx: Ctx = {}): string {
    const seen = ctx.seen || new Set<string>();
    const local = new Set<string>();
    const keep: string[] = [];
    const hold = (html: string): string => {
      keep.push(html);
      return `\uE000${keep.length - 1}\uE001`;
    };
    let inA = 0;
    const out = named(h)
      .replace(/&#x27;/g, "'")
      .split(/(<[^>]+>)/)
      .map((part) => {
        if (part[0] === '<') {
          if (/^<a\b/.test(part)) {
            inA++;
            return linkTag(part);
          }
          if (part === '</a>') {
            inA = Math.max(0, inA - 1);
            return part;
          }
          const g = /^<span data-grade="([^"]*)">/.exec(part);
          if (g) return `${grade(g[1] ?? '')}<span class="rules-gsp">`;
          return part;
        }
        let t = words(part);
        if (inA || ctx.auto === false) return t;
        for (const p of PATS) {
          if (p.self && (p.self === ctx.self || p.self === SELF_OF[ctx.self ?? ''])) continue;
          const key = p.term ? `t:${p.term}` : `${p.kind || 'r'}:${p.id || p.self}`;
          if (p.term ? seen.has(key) || ctx.self === p.term : local.has(key)) continue;
          const m = p.re.exec(t);
          if (!m) continue;
          const at = m.index + (m[1] ?? '').length;
          const word = m[2] ?? '';
          const a = p.term
            ? `<a class="term" data-term="${esc(p.term)}" href="${U('glossary', p.term)}">${word}</a>`
            : `<a class="rules-ref" href="${url(p.href ?? '/')}">${word}</a>`;
          t = t.slice(0, at) + hold(a) + t.slice(at + word.length);
          (p.term ? seen : local).add(key);
        }
        if (LET.has('m') && ctx.self !== 'multiple' && !seen.has('l:m') && M_RE.test(t)) {
          seen.add('l:m');
          t = t.replace(
            M_RE,
            (_all, w: string) =>
              `${w} ${hold(`<a class="term" data-term="m" href="${U('rules', 'figures', 'multiple')}">m</a>`)}`,
          );
        }
        return t;
      })
      .join('');
    return out.replace(/\uE000(\d+)\uE001/g, (_m, i: string) => keep[+i] ?? '');
  }
  const bare = (h: string | null | undefined): string =>
    plain(rich(String(h || '').replace(/<span data-grade="[^"]*"><\/span>/g, ''), { auto: false }));
  /* the cards a text names: provers, models, systems not run */
  function namedIn(h: string): CardRef[] {
    const t = plain(h);
    const out: Array<CardRef & { at: number }> = [];
    const got = new Set<string>();
    for (const x of NAMED) {
      if (got.has(x.kind + x.id)) continue;
      const m = reOf(x.n).exec(t);
      if (m) {
        got.add(x.kind + x.id);
        out.push({ kind: x.kind, id: x.id, at: m.index });
      }
    }
    return out.sort((a, b) => a.at - b.at).map(({ kind, id }) => ({ kind, id }));
  }
  const cardsOn = (list: CardRef[], ctx: Ctx): CardRef[] => {
    const cards = ctx.cards ?? new Set<string>();
    const l = list.filter((x) => !cards.has(x.kind + x.id));
    for (const x of l) cards.add(x.kind + x.id);
    return l;
  };

  /* ================= how a prover stands on a rule ================= */
  const figText = (o: Val, f: (v: number) => string): string | null => {
    const v = val(o);
    return v == null ? null : f(v);
  };
  const nil = '<span class="rules-nil">not measured</span>';
  const bareNum = (t: string): string => String(t).replace(/[^\d.,]+$/, '');
  type Spread = { n: number | null; min: number | null; max: number | null } | null | undefined;
  const range = (o: Spread, f: (v: number) => string): string[] =>
    !o?.n
      ? []
      : [
          (o.min != null && o.max != null && o.min !== o.max ? `${bareNum(f(o.min))} to ${f(o.max)}, ` : '') +
            `n = ${o.n}`,
        ];
  const SCOPE: Record<string, string> = {
    'prove.session': 'one more proved reply',
    'prove.steady': 'steady',
    whole_wall: 'whole sessions',
  };
  const record = (s: BoardSystem, key: string) => viewRow(s)?.figures?.[key] ?? null;
  const scopeOf = (s: BoardSystem, key: string): string => {
    const f = record(s, key);
    return (f?.scope ? SCOPE[f.scope] : undefined) || SCOPE['prove.session'] || '';
  };
  type Pair = { k: string; v: string };
  const defined = (s: BoardSystem, key: string, f: (v: number) => string): Pair[] => {
    const r = record(s, key);
    return r
      ? [
          {
            k: (r.scope ? SCOPE[r.scope] : undefined) || String(r.scope || ''),
            v: r.value == null ? String(r.null_reason || 'none').replace(/_/g, ' ') : f(r.value),
          },
        ]
      : [];
  };
  const gpuOf = (r: Rung): string => String(r.serving.gpu_model || 'GPU').replace(/^NVIDIA\s+/, '');
  const rateUnit = (s: BoardSystem): string => `tokens/s per ${gpuOf(s.rungRef)}`;
  const figU = (n: string, unit: string): string => `<span class="fig is-u"><b>${esc(n)}</b><i>${esc(unit)}</i></span>`;
  type Stand = {
    html: string;
    rest?: string[];
    more?: string[];
    pairs?: Pair[];
    href?: string;
    group?: string;
    grade?: string;
    reason?: string | null;
  };
  type FigX = { html?: string; rest?: string[]; range?: string[]; more?: string[]; pairs?: Pair[] };
  const figCell = (o: Val, f: (v: number) => string, x: FigX = {}): Stand => {
    const t = figText(o, f);
    const spread: Spread = o && typeof o === 'object' ? o : null;
    return {
      html: t ? x.html || fig(t) : nil,
      rest: t ? x.rest || [] : [],
      more: [...(t ? x.range || range(spread, f) : []), ...(x.more || [])],
      pairs: x.pairs || [],
    };
  };
  const FIG: Record<string, (s: BoardSystem) => Stand> = {
    proving: (s) =>
      figCell(s.proving_x, F.x, {
        rest: [scopeOf(s, 'further_reply_proving_multiple')],
        more: [`${s.replies_per_proof} ${s.replies_per_proof === 1 ? 'reply' : 'replies'} per proof`],
      }),
    multiple: (s) =>
      figCell(s.total_x, F.x, {
        rest: [scopeOf(s, 'further_reply_multiple')],
        pairs: [...defined(s, 'multiple', F.x), ...defined(s, 'session_multiple', F.x)],
      }),
    'one-time': (s) => {
      const m = val(s.once.mark_replies);
      return figCell(s.once.gpu_s, F.gpuh, {
        more: m != null ? [`at most 5 % of the total from ${num(m)} replies`] : [],
      });
    },
    rate: (s) => {
      const u = rateUnit(s);
      const o = s.tokens_per_gpu_s;
      const f = (v: number): string => `${num(v)} ${u}`;
      const served = val(s.rungRef.serving.tokens_per_gpu_s);
      return figCell(o, f, {
        html: figU(num(val(o)), u),
        rest: [scopeOf(s, 'further_reply_tokens_per_gpu_second')],
        range: o?.n
          ? [
              (o.min != null && o.max != null && o.min !== o.max ? `${num(o.min)} to ${num(o.max)}, ` : '') +
                `n = ${o.n}`,
            ]
          : [],
        pairs: [
          ...defined(s, 'session_reply_tokens_per_gpu_second', f),
          ...(served != null ? [{ k: 'served', v: f(served) }] : []),
        ],
      });
    },
    cost: (s) => {
      const f = (v: number): string => `${num(v)} USD`;
      return figCell(s.usd_per_reply, f, {
        rest: [scopeOf(s, 'further_reply_usd_per_reply')],
        more: [`at ${num(IP.usd_per_gpu_hour)} USD per GPU-hour`],
        pairs: [...defined(s, 'steady_usd_per_reply', f), ...defined(s, 'session_usd_per_reply', f)],
      });
    },
    'check-time': (s) => figCell(s.verify_s, F.s),
    'proof-size': (s) => figCell(s.proof_bytes, F.mb),
    'fidelity-figure': (s) => {
      const f = s.fidelity;
      const t = f.percent == null ? null : F.pct(f.percent);
      return {
        html: t ? fig(t) : nil,
        rest: [],
        more:
          t && f.n ? [`${f.interval ? `${num(f.interval[0])} to ${F.pct(f.interval[1] ?? 0)}, ` : ''}n = ${f.n}`] : [],
        pairs: [],
      };
    },
    kl: (s) => {
      const fd = viewRow(s)?.fidelity;
      const k = fd?.kl;
      const kl = k == null ? null : typeof k === 'number' ? k : k.v;
      return {
        html: kl != null ? fig(`${num(kl)} nats`) : nil,
        rest: [],
        more: fd?.kl_note ? [String(fd.kl_note).replace(/^not measured:\s*/, '')] : [],
        pairs: [],
      };
    },
  };
  const FIG_SECTION: Record<string, string> = { 'fidelity-figure': 'fidelity', kl: 'fidelity' };
  type Ruled = Pick<Item, 'id' | 'sec' | 'check' | 'criterion'>;
  function stands(item: Ruled, s: BoardSystem): Stand | null {
    const sec = item.sec.id;
    if (item.check) {
      const c = s.checks.find((x) => x.id === item.check);
      if (!c) return null;
      const [w, k] = CHECK[c.state] || CHECK.undecided || ['Not decided', 'is-hollow'];
      return {
        html: `<span class="mark">${cell(k)}<b>${w}</b></span>${causeWords(c) ? `<small>${esc(causeWords(c))}</small>` : ''}`,
        group: w,
        more: [c.note].filter((x): x is string => !!x),
        href: H('p', s.id, 'checks'),
      };
    }
    if (sec === 'checks' && item.id === 'undecided') {
      const und = s.checks.filter((c) => c.state === 'undecided');
      return {
        html: `<span class="rules-count"><b>${und.length}</b> of ${s.checks.length}</span>`,
        more: und.map((c) => c.name + (causeWords(c) ? `: ${causeWords(c)}` : '')),
        href: H('p', s.id, 'checks'),
      };
    }
    const fg = FIG[item.id];
    if (sec === 'figures' && fg) return { ...fg(s), href: H('p', s.id, FIG_SECTION[item.id] || 'cost') };
    if (item.criterion) {
      const c = s.criteria.find((x) => x.id === item.criterion);
      if (!c) return null;
      const g = viewRow(s)?.glyph.find((x) => x.id === c.id);
      return {
        html: `<span class="mark">${cell(gradeInk(c))}<b>${esc(c.grade)}</b></span>${g?.reading ? '<small>our reading</small>' : ''}`,
        grade: c.grade,
        group: c.grade,
        reason: c.reason,
        href: H('p', s.id, 'criteria'),
      };
    }
    if (sec === 'order' && item.id === 'position') {
      const passed = s.rungRef.systems.filter((x) => x.passed).length;
      return s.position
        ? {
            html: `<span class="rules-count"><b>${s.position}</b> of ${passed}</span>`,
            more: [`passed on ${shortModel(s.rungRef.model)}`],
          }
        : { html: '<span class="rules-nil">No position</span>', more: [s.standing.toLowerCase()] };
    }
    if (sec === 'order' && item.id === 'ranked') return { html: standing(s), more: [] };
    return null;
  }

  /* ================= drawing: the pieces of an item ================= */
  const dated = (t: string): boolean => /^\s*\d{4}-\d{2}-\d{2}\b/.test(plain(t));
  /* a row of an item: its classes, its anchor, what it holds (a string), and the small cards beside it */
  function rowsOf(
    item: Ruled & Pick<Item, 'rows' | 'also' | 'reason' | 'quiet' | 'table' | 'blocks'>,
    ctx: Ctx,
  ): RowVM[] {
    const out: RowVM[] = [];
    const sec = item.sec.id;
    const own = [item.id, ...(item.also || [])];
    (item.rows || []).forEach((r, n) => {
      const sys = item.reason != null && r.k ? IP.not_run.find((x) => x.name === r.k) : undefined;
      const k = KEY_NAME[r.k ?? ''] || r.k || '';
      const label = r.grade
        ? grade(r.grade)
        : r.k && !(n === 0 && own.includes(slug(r.k)))
          ? `<span class="rules-k label">${r.klink ? `${linkTag(`data-t="${r.klink.t}" data-to="${r.klink.to || ''}"`)}${esc(shown(k))}</a>` : esc(shown(k))}</span>`
          : '';
      const src = (r.src || [])
        .map(
          (x) =>
            `<a class="rules-src" href="${esc(x.href)}" target="_blank" rel="noopener noreferrer">${esc(x.label)}</a>`,
        )
        .join('');
      const names = r.id === 'partners';
      const c2: Ctx = sys || names ? { ...ctx, auto: false } : ctx;
      const body =
        (r.h ? `<p>${rich(r.h, c2)}</p>` : '') +
        (r.list
          ? `<ul class="rules-ul${names ? ' is-names' : ''}">${r.list.map((li) => `<li>${rich(li, c2)}</li>`).join('')}</ul>`
          : '');
      /* a tick a prover at the grade it stands at, while the board holds no more provers than the margin has columns */
      const at =
        r.grade && item.criterion && cols().length ? systems().filter((s) => stands(item, s)?.grade === r.grade) : [];
      const ticks = at.length
        ? `<span class="rules-ticks" aria-hidden="true">${at.map((s) => `<i class="${mv(s)}"></i>`).join('')}</span>`
        : '';
      const head = sys
        ? `<span class="rules-sys d">${esc(r.k)}</span>`
        : label || src
          ? `<span class="rules-kl">${label}${src}</span>`
          : '';
      const row: RowVM = {
        cls: `rules-r${r.grade ? ' is-grade' : ''}${at.length ? ' is-at-grade' : ''}${sys ? ' is-sys' : ''}`,
        a: r.id || null,
        fig: null,
        inner: `${ticks}${head}<div class="rules-v">${body}</div>`,
        on: [],
      };
      /* beside a row of a text: the small cards of what it names */
      if (sys) row.on = cardsOn([{ kind: 'notrun', id: sys.id }], ctx);
      else if (!item.sec.stand && !names && !item.quiet)
        row.on = cardsOn(namedIn([r.h || '', ...(r.list || [])].filter((t) => !dated(t)).join(' ')), ctx);
      out.push(row);
    });
    if (item.table)
      out.push({
        cls: 'rules-r is-wide',
        a: null,
        fig: null,
        inner: `<table class="ledger rules-tb"><thead><tr>${item.table.head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${item.table.rows.map((tr) => `<tr>${tr.map((td) => `<td>${rich(td, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
        on: [],
      });
    for (const b of item.blocks || []) {
      const items = b.items || [];
      if (b.t === 'p') {
        const h = typeof b.h === 'string' ? b.h : '';
        out.push({
          cls: 'rules-r',
          a: null,
          fig: null,
          inner: `<div class="rules-v"><p>${rich(h, ctx)}</p></div>`,
          on: sec === 'autoresearch' ? [] : cardsOn(namedIn(h), ctx),
        });
      } else if (b.t === 'ul')
        out.push({
          cls: 'rules-r',
          a: null,
          fig: null,
          inner: `<div class="rules-v"><ul class="rules-ul">${items.map((li) => `<li>${rich(typeof li === 'string' ? li : '', ctx)}</li>`).join('')}</ul></div>`,
          on: [],
        });
      else if (b.t === 'note') {
        const hs = Array.isArray(b.h) ? b.h : [];
        out.push({
          cls: 'rules-r',
          a: null,
          fig: null,
          inner: `<aside class="rules-note"><span class="label">${esc(b.title)}</span>${hs.map((p) => `<p>${rich(p, ctx)}</p>`).join('')}</aside>`,
          on: [],
        });
      } else if (b.t === 'cells') {
        for (const c of items)
          if (typeof c !== 'string')
            out.push({
              cls: 'rules-r is-step',
              a: null,
              fig: null,
              inner: `<span class="rules-kl"><span class="rules-n">${esc(c.n)}</span><span class="d">${esc(c.name)}</span></span><div class="rules-v"><p>${rich(c.h, ctx)}</p></div>`,
              on: [],
            });
      } else if (b.t === 'fig' && b.id === 'mea-rows')
        out.push({ cls: 'rules-r is-wide', a: null, fig: 'board', inner: boardFig(), on: [] });
      else if (b.t === 'fig' && b.id === 'mea-baselines')
        out.push({ cls: 'rules-r', a: null, fig: 'serving', inner: servingFig(), on: [] });
    }
    return out;
  }
  /* what HTML could not hold in the old app (fill): the figures drawn from the board */
  function boardFig(): string {
    const CAP = 4;
    const heads: Array<[string, string]> = [
      ['Cost vs serving', H('rules', 'figures', 'multiple')],
      ['Proving vs serving', H('rules', 'figures', 'proving')],
    ];
    const cellOf = (o: Val, l: string): string => {
      const t = figText(o, F.x);
      return `<td class="n" data-l="${esc(l)}">${t ? fig(t) : nil}</td>`;
    };
    const h0 = heads[0]?.[0] ?? '';
    const h1 = heads[1]?.[0] ?? '';
    return `<p class="label">From the board, release ${esc(IP.release.id)}</p><table class="ledger rules-bt"><thead><tr><th>Model</th><th>Prover</th>${heads.map(([n, h]) => `<th class="n"><a class="term" href="${url(h)}">${esc(n)}</a></th>`).join('')}</tr></thead>
        ${B.rungs
          .map((r) => {
            const list = r.systems.slice(0, CAP);
            const more = r.systems.length - list.length;
            const n = Math.max(1, list.length + (more > 0 ? 1 : 0));
            const tag = `<th scope="rowgroup" rowspan="${n}"><a class="rules-tag ${mv(r)}" href="${U('m', r.id)}">${esc(shortModel(r.model))}</a></th>`;
            const rows = list.map(
              (s) =>
                `<td data-l="Prover"><a class="rules-bn d" href="${U('p', s.id)}">${esc(s.name)}</a>${standing(s)}</td>${cellOf(s.total_x, h0)}${cellOf(s.proving_x, h1)}`,
            );
            if (!list.length) rows.push('<td colspan="3"><span class="rules-nil">No prover run yet</span></td>');
            if (more > 0)
              rows.push(`<td colspan="3"><a class="lnk rules-morep" href="${url('/')}">and ${more} more</a></td>`);
            return `<tbody>${rows.map((x, i) => `<tr>${i ? '' : tag}${x}</tr>`).join('')}</tbody>`;
          })
          .join('')}</table>`;
  }
  function servingFig(): string {
    return `<p class="label">From the board, release ${esc(IP.release.id)}</p><dl class="ledger rules-serv">${B.rungs
      .map((r) => {
        const sv = r.serving;
        const t = figText(sv.gpu_s, F.gpus);
        return `<div><dt><a class="rules-tag ${mv(r)}" href="${U('m', r.id)}">${esc(shortModel(r.model))}</a><span>${t ? `${sv.gpus} × ${esc(sv.gpu_model)}, ${esc(String(sv.concurrency))} replies served at once` : esc(sv.cause || 'not measured')}</span></dt><dd>${t ? fig(t) : nil}</dd></div>`;
      })
      .join('')}</dl>`;
  }

  /* the margin: how each prover stands on a rule, a column a prover; or how many systems a reason holds */
  function cellsOf(item: Item, open: boolean): CellsVM | null {
    if (!item.sec.stand) {
      if (item.reason != null) {
        const n = IP.not_run.filter((x) => x.reason === item.reason).length;
        return { one: true, html: `<span class="rules-count"><b>${n}</b> of ${IP.not_run.length}</span>` };
      }
      return null;
    }
    const list = cols().map((s) => ({ s, st: stands(item, s) }));
    if (!list.length) return null;
    const flat = !!item.sec.flat;
    return {
      one: false,
      cols: list.map(({ s, st }, i) => ({
        i,
        m: mv(s),
        inner: st
          ? `<span class="rules-who">${esc(s.name)}</span>${st.html}${(st.rest || []).map((m) => `<small>${esc(m)}</small>`).join('')}${open && flat ? `${(st.more || []).map((m) => `<small class="is-more">${esc(words(m))}</small>`).join('')}${st.href ? `<a class="lnk rules-to" href="${url(st.href)}">${esc(s.name)}, ${esc(st.href.split('/').pop())}</a>` : ''}` : ''}`
          : '',
      })),
    };
  }
  /* an opened rule starts with how every prover on the board stands on it: a band in the text column, one row a
     prover; with more provers than the margin has columns, a grid of them after the rule's text */
  const GROUPS: Record<'check' | 'grade', string[]> = {
    check: ['Passed', 'Not decided', 'Failed'],
    grade: ['Met', 'Mostly met', 'Partly met', 'Not met', 'Not stated', 'Failed', 'Not decided'],
  };
  function bandOf(item: Item): BandVM | null {
    if (!item.sec.stand || item.sec.flat) return null;
    const list = systems()
      .map((s) => ({ s, st: stands(item, s) }))
      .filter((x): x is { s: BoardSystem; st: Stand } => !!x.st);
    if (!list.length) return null;
    const to = (s: BoardSystem, st: Stand): string =>
      st.href
        ? `<a class="lnk rules-to" href="${url(st.href)}">${esc(s.name)}, ${esc(st.href.split('/').pop())}</a>`
        : '';
    const how = (st: Stand): string => `${st.html}${(st.rest || []).map((m) => `<small>${esc(m)}</small>`).join('')}`;
    if (cols().length)
      return {
        many: false,
        rows: list.map(({ s, st }) => {
          const lines = [st.reason, ...(st.more || [])].filter((x): x is string => !!x);
          const pairs = st.pairs || [];
          return {
            m: mv(s),
            inner: `<div class="rules-hw">${inked(s, esc(s.name))}${how(st)}</div><div class="rules-ht">${lines.map((l) => `<p>${esc(words(l))}</p>`).join('')}${pairs.length ? `<dl class="rules-hp">${pairs.map((p) => `<div><dt>${esc(p.k)}</dt><dd>${esc(p.v)}</dd></div>`).join('')}</dl>` : ''}${to(s, st)}</div>`,
          };
        }),
      };
    const order = GROUPS[item.check ? 'check' : 'grade'];
    const by = list.length > 6 && list.every((x) => x.st.group);
    const groups: Array<[string | null, typeof list]> = by
      ? order.map((g): [string, typeof list] => [g, list.filter((x) => x.st.group === g)]).filter((g) => g[1].length)
      : [[null, list]];
    return {
      many: true,
      groups: groups.map(([g, l]) => ({
        label: g,
        cells: l.map(({ s, st }) => ({ m: mv(s), inner: `${inked(s, esc(s.name))}${how(st)}${to(s, st)}` })),
      })),
    };
  }
  function onward(item: Item): Array<{ href: string; text: string }> {
    const out: Array<{ href: string; text: string }> = [];
    if (item.reason != null && IP.not_run.some((n) => n.reason === item.reason))
      out.push({ href: H('not-run', slug(item.reason)), text: `Systems not run: ${item.reason}` });
    const g = item.term || item.gloss;
    const t = g ? TERM.get(g) : undefined;
    if (g && t) out.push({ href: H('glossary', g), text: `Glossary: ${t.dn.toLowerCase()}` });
    return out;
  }

  /* an item, drawn (itemHTML): the pieces of its rest in the order the old string held them */
  const lay = (rows: RowVM[], from: number): Piece[] =>
    rows.flatMap((r, i): Piece[] => [
      { t: 'row', row: r, gr: from + i },
      ...(r.on.length ? [{ t: 'on' as const, cards: r.on, gr: from + i }] : []),
    ]);
  function itemVM(item: Item, open0: boolean, at: boolean): ItemVM {
    const sec = item.sec;
    const flat = !!sec.flat;
    const ctx: Ctx = {
      self: item.check || item.criterion || item.term || item.id,
      seen: new Set(),
      cards: new Set(),
    };
    const open = open0 && !flat;
    const to = open ? secHref(sec) : itemHref(item);
    const rows = open || flat ? rowsOf(item, ctx) : [];
    const band = open ? bandOf(item) : null;
    const b = band ? 1 : 0;
    const r0 = (item.rows || [])[0];
    const count = item.count ? `<span class="rules-count"><b>${item.count[0]}</b> ${esc(item.count[1])}</span>` : '';
    const say =
      count ||
      `<p>${item.say ? esc(item.say) : item.lead ? (open ? rich(item.lead, ctx) : bare(item.lead)) : plainHalf(first(bare(r0 ? r0.h : '')))}</p>`;
    const after = !!band && !cols().length;
    const bt = after ? 0 : b;
    const top: Piece[] = band && !after ? [{ t: 'band', vm: band, gr: 2 }] : [];
    const end: Piece[] = band && after ? [{ t: 'band', vm: band, gr: rows.length + 3 }] : [];
    const cellsAt = (o: boolean, span: number): Piece[] => {
      const vm = cellsOf(item, o);
      return vm ? [{ t: 'cells', vm, span }] : [];
    };
    const toggle: Piece = { t: 'toggle', href: to };
    let rest: Piece[];
    if (flat) rest = [...lay(rows.slice(0, 1), 1), ...cellsAt(true, rows.length), ...lay(rows.slice(1), 2)];
    else if (!open) rest = [{ t: 'say', html: say }, ...cellsAt(false, 0), toggle];
    else if (item.lead || item.say || count)
      rest = [
        { t: 'say', html: say },
        ...cellsAt(true, rows.length + 1 + b),
        toggle,
        ...top,
        ...lay(rows, 2 + bt),
        ...end,
      ];
    else
      rest = [
        ...lay(rows.slice(0, 1), 1),
        ...cellsAt(true, rows.length + b),
        toggle,
        ...top,
        ...lay(rows.slice(1), 2 + bt),
        ...end,
      ];
    return {
      id: item.id,
      cls: `rules-item${flat ? ' is-flat' : ' is-fold'}${open ? ' is-open' : ''}${item.bare ? ' is-bare' : ''}${at ? ' is-at' : ''}`,
      label: item.bare ? item.name : null,
      name: item.bare ? null : { flat, href: flat ? itemHref(item) : to, text: item.name, open },
      sub: item.sub || null,
      card: item.card || null,
      onward: open ? onward(item) : [],
      rest,
    };
  }
  const TERM_FIND: Record<string, string> = {
    'cost-vs-serving': FIG_FIND.multiple ?? '',
    'proving-vs-serving': FIG_FIND.proving ?? '',
  };
  /* the grades in one order on every screen: the scale, then the three that are off it */
  const ON_SCALE = ['Met', 'Mostly met', 'Partly met', 'Not met'];
  const OFF_SCALE = ['Not stated', 'Failed', 'Not decided'];
  const scaleHTML = (list: string[]): string => {
    const part = (names: string[]): string =>
      names
        .filter((g) => list.includes(g))
        .map((g) => grade(g))
        .join('');
    const rest = list
      .filter((g) => !ON_SCALE.includes(g) && !OFF_SCALE.includes(g))
      .map((g) => grade(g))
      .join('');
    return `<p class="rules-scale"><span>${part(ON_SCALE)}</span><span>${part(OFF_SCALE)}${rest}</span></p>`;
  };
  const GRADES_TERM = 'met-mostly-met-partly-met';
  function termVM(t: TermX, at: boolean): TermVM {
    const ctx: Ctx = { self: t.id, seen: new Set(), cards: new Set() };
    const v = `${t.id === GRADES_TERM && CK.glyph.scale ? scaleHTML(CK.glyph.scale) : ''}<p>${rich(t.h, ctx)}</p>`;
    return { id: t.id, dn: t.dn, href: H('glossary', t.id), at, v, on: cardsOn(namedIn(t.h), ctx) };
  }
  /* the head of a section */
  function headVM(sec: Sec): HeadVM {
    const seen = new Set<string>();
    const margin = !!sec.stand && cols().length > 0;
    const side = (sec.side || []).flatMap((x) => {
      const m = /data-to="([^"]*)"[^>]*>([^<]*)</.exec(x);
      return m ? [{ href: H('learn', 'read', m[1]), text: `Learn: ${(m[2] ?? '').toLowerCase()}` }] : [];
    });
    const list = sec.stand ? cols() : [];
    const two = list.length === 2 && list[0]?.rung !== list[1]?.rung && (sec.id === 'figures' || sec.id === 'order');
    const rule = CK.order.rows.find((r) => r.k === 'models')?.h;
    return {
      title: sec.title,
      side,
      lead: sec.lead.map((l) => rich(l, { seen })),
      scale: sec.scale ? scaleHTML(sec.scale) : null,
      letters: sec.id === 'glossary' ? letters() : null,
      margin,
      heads: list.map((s, i) => ({ i, m: mv(s) })),
      across: two && rule ? rich(rule, { auto: false }) : null,
    };
  }
  /* the section's list: its items, or the glossary's letters and terms */
  function listVM(sec: Sec, openItem: Item | null, atItem: Item | null, atTerm: TermX | null): ListEntry[] {
    const out: ListEntry[] = [];
    if (sec.id === 'glossary') {
      let last = '';
      for (const t of TERMS) {
        const L = letterKey(t);
        if (L !== last) {
          out.push({ t: 'letter', L });
          last = L;
        }
        out.push({ t: 'term', vm: termVM(t, atTerm === t) });
      }
    } else
      for (const item of sec.items)
        out.push({ t: 'item', vm: itemVM(item, openItem === item, !!sec.flat && atItem === item && !item.bare) });
    return out;
  }
  /* the contents of the reference */
  function indexVM() {
    return {
      lead: rich(esc(R.method.summary), { auto: false }),
      rows: ROW.map((s) => ({
        id: s.id,
        title: s.title,
        href: secHref(s),
        letters: s.id === 'glossary' ? letters() : null,
        items: s.items.map((i) => ({ href: itemHref(i), name: i.name })),
        n: s.id === 'glossary' ? `${TERMS.length} terms` : '',
      })),
    };
  }

  /* a term opened in place */
  function defHTML(t: Def): string {
    const body = t.short ? esc(words(t.short)) : first(bare(t.h));
    const ri = t.rule ? findItem(SEC.get(t.rule[0]), t.rule[1]) : null;
    return `<aside class="rules-def" data-def="${esc(t.id)}"><span class="d${t.rule ? ' is-letter' : ''}">${esc(t.dn)}</span><p>${body}</p>${ri ? `<a class="lnk" href="${url(itemHref(ri))}">Rules: ${esc(ri.name.toLowerCase())}</a>` : `<a class="lnk" href="${U('glossary', t.id)}">Glossary: ${esc(t.dn.toLowerCase())}</a>`}<button class="rules-defx" type="button" aria-label="Close ${esc(t.dn)}">${xSVG}</button></aside>`;
  }
  const defOf = (id: string | null | undefined): Def | null => (id ? LET.get(id) || findTerm(id) : null);

  /* ================= addresses ================= */
  const letterOf = (at: string | null | undefined): string | null => {
    const L = String(at || '').toUpperCase();
    return LETTERS.includes(L) ? L : null;
  };
  /* an address of this place, read (read() of rules.js): null when the chapter is unknown */
  function read(
    path: ReadonlyArray<string | undefined>,
    q: { term?: string | null; at?: string | null },
  ): Params | null {
    const [a, b, c] = path;
    const term = q.term ?? null;
    const at = q.at ?? null;
    if (a === 'rules' && !b) return { sec: null, item: null, term, at: null };
    if (a === 'rules') {
      const s = findSec(b);
      if (!s) return null;
      return { sec: s.id, item: c || null, term, at };
    }
    if (a === 'about') return { sec: 'about', item: b || null, term, at: null };
    if (a === 'glossary') return { sec: 'glossary', item: b || null, term, at };
    return null;
  }
  /* the address, written one way */
  function canon(p: Params): string {
    const s = p.sec ? SEC.get(p.sec) : undefined;
    const q: Record<string, string> = {};
    const d = defOf(p.term);
    if (p.term && d) q.term = d.id;
    if (!s) return href(['rules'], q);
    if (s.id === 'glossary') {
      const t = findTerm(p.item);
      const L = letterOf(p.at);
      if (!t && L) q.at = L;
      return href(['glossary', t?.id], q);
    }
    const i = findItem(s, p.item);
    return href(s.id === 'about' ? ['about', i?.id] : ['rules', s.id, i?.id], q);
  }
  function title(p: Params): string {
    const s = p.sec ? SEC.get(p.sec) : undefined;
    if (!s) return 'Rules';
    if (s.id === 'glossary') {
      const t = findTerm(p.item);
      return t ? `${t.dn}, Glossary` : s.title;
    }
    const i = findItem(s, p.item);
    return i && !i.bare ? `${i.name}, ${s.title}` : s.title;
  }
  function up(p: Params): string {
    const s = p.sec ? SEC.get(p.sec) : undefined;
    if (!s || s.apart) return '/';
    return p.item && (s.id === 'glossary' ? findTerm(p.item) : findItem(s, p.item)) ? secHref(s) : H('rules');
  }
  /* a row's tag says only what its group's head does not: a rule's chapter; nothing on a check, a criterion, a term */
  function finder(): FinderEntry[] {
    const out: FinderEntry[] = [];
    for (const s of SECS) {
      if (!s.apart && s.id !== 'glossary')
        out.push({
          label: s.title,
          kind: 'rule',
          href: secHref(s),
          keys: s.id === 'not-run' ? 'systems not run reasons' : '',
        });
      for (const i of s.items) {
        if (i.bare) continue;
        out.push({
          label: i.name,
          kind: i.check ? 'check' : i.criterion ? 'criterion' : 'rule',
          href: itemHref(i),
          sub: i.check || i.criterion ? '' : s.title,
          keys: [
            i.sub || '',
            i.card || '',
            i.find || '',
            (i.also || []).join(' '),
            i.criterion ? (ASK[i.criterion] ?? '') : '',
            plain(i.lead || ''),
            (i.rows || []).map((r) => r.k ?? '').join(' '),
          ].join(' '),
        });
      }
    }
    for (const t of TERMS)
      out.push({ label: t.dn, kind: 'term', href: H('glossary', t.id), keys: `${t.name} ${TERM_FIND[t.id] || ''}` });
    return out;
  }
  /* every address these views write: each chapter, rule, part of Who runs it, term */
  function addresses(): string[] {
    const out = ['/rules'];
    for (const s of ROW) if (s.id !== 'glossary') out.push(secHref(s));
    for (const s of SECS) for (const i of s.items) out.push(itemHref(i));
    out.push('/about', '/glossary');
    for (const t of TERMS0) out.push(H('glossary', t.id));
    out.push('/autoresearch');
    return [...new Set(out)];
  }

  /* ================= Autoresearch ================= */
  function autoresearch() {
    const A = R.autoresearch;
    const M = A.mock;
    const ctx = (): Ctx => ({ seen: new Set(), cards: new Set() });
    const CELL: Record<string, string> = { ca: 'is-yes', cr: 'is-no', ck: 'is-kept', crun: 'is-run' };
    /* the last squares of the strip are the rows of the table: square i is try i + 1 */
    const nOf = (i: number): string => M.rows.find((r) => +r.n === i + 1)?.n ?? '';
    const mock = `<p class="rules-mock-bar"><span class="d">${esc(M.app)}</span><span class="label">${M.path}</span><span class="tag">${esc(M.note)}</span></p>
        <div class="rules-mock-in"><div class="rules-mock-task"><p class="label">${esc(M.heads[0])}</p><p class="rules-mock-st">${M.statement}</p><p class="label">${esc(M.heads[1])}</p><pre class="rules-code scroll">${esc(M.code)}</pre>
          <dl class="ledger">${M.facts.map((f) => `<div><dt>${esc(f.k)}</dt><dd>${esc(f.v)}</dd></div>`).join('')}</dl></div>
        <div class="rules-mock-loop"><p class="label">${esc(M.heads[2])}</p><p class="rules-mock-cells" aria-hidden="true">${M.cells.map((c, i) => `<span><i class="${CELL[c] || ''}"></i>${nOf(i) ? `<b>${esc(nOf(i))}</b>` : ''}</span>`).join('')}</p>
          <div class="rules-mock-tw scroll"><table class="ledger rules-mock-t"><thead><tr>${M.head.map((x, i) => `<th>${i === 0 || i === M.head.length - 1 ? `<span class="sr">${esc(x)}</span>` : esc(x)}</th>`).join('')}</tr></thead>
          <tbody>${M.rows.map((r) => `<tr class="is-${esc(r.state)}"><td class="n">${esc(r.n)}</td><td>${esc(r.variant)}</td><td><span class="rules-verdict">${esc(r.verdict)}</span></td>${r.nil.map((x) => `<td>${x ? `<span class="rules-nil">${esc(r.nil_words)}</span>` : ''}</td>`).join('')}<td>${r.kept ? `<span class="tag">${esc(r.kept)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div></div></div>`;
    const auto: Sec = { id: 'autoresearch', title: A.title, lead: [], items: [] };
    const parts = A.parts.map((p) => ({
      id: p.id,
      name: p.name,
      rest: lay(rowsOf({ id: p.id, sec: auto, blocks: p.blocks }, ctx()), 1),
    }));
    return {
      title: A.title,
      soon: A.soon,
      lead: rich(esc(A.summary), ctx()),
      label: M.label,
      mock,
      parts,
    };
  }

  return {
    SECS,
    SEC,
    ROW,
    TERMS,
    letters,
    letterOf,
    secHref,
    itemHref,
    findSec,
    findItem,
    findTerm,
    defOf,
    defHTML,
    read,
    canon,
    title,
    up,
    finder,
    addresses,
    headVM,
    listVM,
    indexVM,
    autoresearch,
    autoTitle: R.autoresearch.title,
    ink,
    cols,
    systems,
  };
}
