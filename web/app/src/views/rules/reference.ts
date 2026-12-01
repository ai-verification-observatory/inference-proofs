/* The reference looked up: a chapter, a rule or a term by any name an address or the site's text gives it, the
   address of each, the anchors of the site's pages as addresses here, and a definition opened in place. */
import { href, slug } from '../../app/addr';
import type { IP } from '../../data/ip';
import type { RulesWords } from '../../data/rules';
import { type Item, type Sec, type SecId, sections } from './sections';
import { type Terms, terms } from './terms';

/* a definition opened in place: a glossary term, or a letter of a formula that opens its rule */
export type Def = { id: string; dn: string; h: string; short: string | null; rule: Item | null };

export type Reference = {
  secs: readonly Sec[];
  /* the chapters of the row: every place but Who runs it */
  row: readonly Sec[];
  terms: Terms;
  sec(id: SecId): Sec;
  findSec(id: string | null | undefined): Sec | null;
  findItem(s: Sec | null, id: string | null | undefined): Item | null;
  secHref(s: Sec): string;
  itemHref(i: Item): string;
  /* an anchor of the site's pages (a chapter, a rule, a row of one), as an address here */
  anchor(id: string): string | null;
  /* the part of Who runs it an anchor of that page names */
  aboutAnchor(id: string): string | null;
  /* the name of what an anchor opens */
  nameAt(id: string): string | null;
  def(id: string | null): Def | null;
  /* a letter of a formula that opens its rule */
  letter(id: string): Def | null;
  /* the letter of the glossary ?at= names, or null */
  letterOf(at: string | null): string | null;
};

const SEC_ALIAS: Readonly<Record<string, SecId>> = {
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
const ITEM_ALIAS: Readonly<Record<string, string>> = {
  once: 'one-time',
  'one-time-work': 'one-time',
  sessions: 'the-figure',
  glyph: 'criteria',
  'order-and-the-glyph': 'order-and-the-criteria',
};

export function reference(IP: IP, R: RulesWords): Reference {
  const T = terms(R);
  const secs = sections(IP, R, T);
  const byId = new Map(secs.map((s) => [s.id, s]));
  const sec = (id: SecId): Sec => {
    const s = byId.get(id);
    if (!s) throw new Error(`no section ${id}`);
    return s;
  };
  const findSec = (id: string | null | undefined): Sec | null => {
    if (!id) return null;
    const alias = SEC_ALIAS[id];
    return secs.find((s) => s.id === id) ?? (alias ? sec(alias) : null);
  };
  const findItem = (s: Sec | null, id: string | null | undefined): Item | null => {
    if (!id || !s) return null;
    const al = ITEM_ALIAS[id];
    return (
      s.items.find((i) => i.id === id) ??
      (al ? s.items.find((i) => i.id === al) : undefined) ??
      s.items.find((i) => i.also.includes(id) || slug(i.name) === id || slug(i.name.replace(/ check$/i, '')) === id) ??
      s.items.find((i) => i.rows.some((r) => r.id === id)) ??
      null
    );
  };
  const secHref = (s: Sec): string => {
    if (s.id === 'about') return href(['about']);
    if (s.id === 'glossary') return href(['glossary']);
    return href(['rules', s.id]);
  };
  const itemHref = (i: Item): string => (i.sec === 'about' ? href(['about', i.id]) : href(['rules', i.sec, i.id]));

  const anchors = new Map<string, string>();
  for (const s of secs) {
    anchors.set(s.id, secHref(s));
    for (const i of s.items) {
      anchors.set(i.id, itemHref(i));
      for (const r of i.rows) if (r.id) anchors.set(r.id, itemHref(i));
      for (const a of i.also) if (!anchors.has(a)) anchors.set(a, itemHref(i));
    }
  }
  anchors.set('glyph', secHref(sec('criteria')));
  anchors.set('passed', secHref(sec('checks')));
  anchors.set('checks', secHref(sec('checks')));

  const names = new Map<string, string>();
  for (const s of secs) for (const i of s.items) for (const a of i.also) if (a) names.set(a, i.name);
  for (const s of secs) for (const i of s.items) names.set(i.id, i.name);
  for (const s of secs) names.set(s.id, s.title);
  names.set('glyph', sec('criteria').title);
  names.set('passed', sec('checks').title);

  const about = new Map<string, string>();
  for (const i of sec('about').items) {
    about.set(i.id, itemHref(i));
    for (const r of i.rows) if (r.id) about.set(r.id, itemHref(i));
  }

  /* the letter m of the multiple's formula opens its rule */
  const mRow = sec('figures')
    .items.find((i) => i.id === 'multiple')
    ?.rows.find((r) => r.k === 'm');
  const letters = new Map<string, Def>();
  if (mRow)
    letters.set('m', {
      id: 'm',
      dn: 'm',
      h: mRow.h ?? '',
      short: null,
      rule: findItem(sec('figures'), 'multiple'),
    });
  const def = (id: string | null): Def | null => {
    if (!id) return null;
    const l = letters.get(id);
    if (l) return l;
    const t = T.find(id);
    return t ? { id: t.id, dn: t.dn, h: t.h, short: t.short ?? null, rule: null } : null;
  };

  return {
    secs,
    row: secs.filter((s) => !s.apart),
    terms: T,
    sec,
    findSec,
    findItem,
    secHref,
    itemHref,
    anchor: (id) => anchors.get(id) ?? null,
    aboutAnchor: (id) => about.get(id) ?? null,
    nameAt: (id) => names.get(id) ?? null,
    def,
    letter: (id) => letters.get(id) ?? null,
    letterOf: (at) => {
      const L = (at ?? '').toUpperCase();
      return T.letters.includes(L) ? L : null;
    },
  };
}
