/* The reference looked up: Who runs it, its parts and the glossary's terms by any name an address or the site's text
   gives them, the address of each, and a definition opened in place. */
import { href } from '../../app/addr';
import { type Item, type Sec, type SecId, sections } from './sections';
import type { Source } from './source';
import { type Terms, terms } from './terms';

/* a definition opened in place: a glossary term */
export type Def = { id: string; dn: string; h: string };

export type Reference = {
  secs: readonly Sec[];
  terms: Terms;
  /* the grades the glossary's term of the grades draws over its text */
  grades: readonly string[];
  sec(id: SecId): Sec;
  findItem(s: Sec, id: string | null | undefined): Item | null;
  secHref(s: Sec): string;
  itemHref(i: Item): string;
  /* the part of Who runs it an anchor of that page names */
  aboutAnchor(id: string): string | null;
  def(id: string | null): Def | null;
  /* the letter of the glossary ?at= names, or null */
  letterOf(at: string | null): string | null;
};

/* grades: the board's, in their order (the scale the glossary's term of the grades draws over its text) */
export function reference(S: Source, grades: readonly string[]): Reference {
  const T = terms(S);
  const secs = sections(S);
  const byId = new Map(secs.map((s) => [s.id, s]));
  const sec = (id: SecId): Sec => {
    const s = byId.get(id);
    if (!s) throw new Error(`no section ${id}`);
    return s;
  };
  /* a part answers to its own id and to the ids of its rows */
  const findItem = (s: Sec, id: string | null | undefined): Item | null => {
    if (!id) return null;
    return s.items.find((i) => i.id === id) ?? s.items.find((i) => i.rows.some((r) => r.id === id)) ?? null;
  };
  const secHref = (s: Sec): string => href([s.id]);
  const itemHref = (i: Item): string => href([i.sec, i.id]);

  const about = new Map<string, string>();
  for (const i of sec('about').items) {
    about.set(i.id, itemHref(i));
    for (const r of i.rows) if (r.id) about.set(r.id, itemHref(i));
  }

  const def = (id: string | null): Def | null => {
    const t = T.find(id);
    return t ? { id: t.id, dn: t.dn, h: t.h } : null;
  };

  return {
    secs,
    terms: T,
    grades,
    sec,
    findItem,
    secHref,
    itemHref,
    aboutAnchor: (id) => about.get(id) ?? null,
    def,
    letterOf: (at) => {
      const L = (at ?? '').toUpperCase();
      return T.letters.includes(L) ? L : null;
    },
  };
}
