/* The glossary's terms: each with the name a reader sees and the key it is filed under, in the data's order and in the
   glossary's (by key, letter case ignored), and the letters the glossary is cut at. */
import { slug } from '../../app/addr';
import type { RulesWords, Term } from '../../data/rules';
import { shown } from './text';

/* dn: the name shown; key: the name filed ('The harness' is filed under H) */
export type TermX = Term & { dn: string; key: string };

export type Terms = {
  /* in the data's order */
  list: readonly TermX[];
  /* in the glossary's order */
  sorted: readonly TermX[];
  letters: readonly string[];
  byId(id: string): TermX | null;
  /* a term by its id, or by a name it answers to (a part of its name, its name without "The", a plural) */
  find(id: string | null): TermX | null;
};

export const letterKey = (t: TermX): string => (t.key[0] ?? '').toUpperCase();

export function terms(R: RulesWords): Terms {
  const list: TermX[] = R.glossary.terms.map((t) => {
    const dn = shown(t.name);
    return { ...t, dn, key: dn.replace(/^The /, '') };
  });
  const map = new Map(list.map((t) => [t.id, t]));
  const sorted = list.slice().sort((a, b) => a.key.localeCompare(b.key, 'en', { sensitivity: 'base' }));
  const byId = (id: string): TermX | null => map.get(id) ?? null;
  const find = (id: string | null): TermX | null => {
    if (!id) return null;
    return (
      map.get(id) ??
      list.find((t) => t.name.split(/, | and /).some((p) => slug(p) === id)) ??
      list.find(
        (t) => slug(t.name) === id || slug(t.dn) === id || slug(t.key) === id || slug(t.name) === id.replace(/s$/, ''),
      ) ??
      null
    );
  };
  return { list, sorted, letters: [...new Set(sorted.map(letterKey))], byId, find };
}
