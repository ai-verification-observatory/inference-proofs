/* The addresses of Who runs it and the glossary: an address read, the address written one way, its title, its way
   back, the finder's entries of these places and every address they write.

   /about[/<part>], /glossary[/<term>]; ?term=<id> on either (a term opened in place), ?at=<letter> on the glossary. */
import { href } from '../../app/addr';
import type { FinderEntry } from '../../app/views';
import type { Reference } from './reference';
import type { SecId } from './sections';

/* an address of these places: Who runs it or the glossary, and what it names */
export type Params = { sec: SecId; item: string | null; term: string | null; at: string | null };

export type Addresses = {
  read(path: ReadonlyArray<string | undefined>, q: { term: string | null; at: string | null }): Params;
  /* a part, a term or a letter these places do not have is dropped (the page stays) */
  canon(p: Params): string;
  title(p: Params): string;
  finder(): FinderEntry[];
  list(): string[];
};

/* other names the finder looks a term up by: never printed */
const TERM_FIND: ReadonlyMap<string, string> = new Map([
  ['cost-vs-serving', 'multiple generating proving total'],
  ['proving-vs-serving', 'proving cost proving multiple'],
]);

export function addresses(ref: Reference): Addresses {
  const T = ref.terms;

  function read(path: ReadonlyArray<string | undefined>, q: { term: string | null; at: string | null }): Params {
    const [a, b] = path;
    return a === 'glossary'
      ? { sec: 'glossary', item: b || null, term: q.term, at: q.at }
      : { sec: 'about', item: b || null, term: q.term, at: null };
  }
  function canon(p: Params): string {
    const q: { term?: string; at?: string } = {};
    const d = ref.def(p.term);
    if (d) q.term = d.id;
    if (p.sec === 'glossary') {
      const t = T.find(p.item);
      const L = ref.letterOf(p.at);
      if (!t && L) q.at = L;
      return href(['glossary', t?.id], q);
    }
    return href(['about', ref.findItem(ref.sec('about'), p.item)?.id], q);
  }
  function title(p: Params): string {
    const s = ref.sec(p.sec);
    if (p.sec === 'glossary') {
      const t = T.find(p.item);
      return t ? `${t.dn}, Glossary` : s.title;
    }
    const i = ref.findItem(s, p.item);
    return i && !i.bare ? `${i.name}, ${s.title}` : s.title;
  }
  /* a part of Who runs it is listed as a rule of it; a term under its own head */
  function finder(): FinderEntry[] {
    const about = ref.sec('about');
    const out: FinderEntry[] = about.items
      .filter((i) => !i.bare)
      .map((i) => ({ label: i.name, kind: 'about', href: ref.itemHref(i), sub: about.title, keys: '' }));
    for (const t of T.sorted)
      out.push({
        label: t.dn,
        kind: 'term',
        href: href(['glossary', t.id]),
        keys: `${t.name} ${TERM_FIND.get(t.id) ?? ''}`,
      });
    return out;
  }
  /* every address these places write: Who runs it and each part, the glossary and each term, and Autoresearch */
  function list(): string[] {
    const out = ['/about', '/glossary'];
    for (const i of ref.sec('about').items) out.push(ref.itemHref(i));
    for (const t of T.list) out.push(href(['glossary', t.id]));
    out.push('/autoresearch');
    return [...new Set(out)];
  }
  return { read, canon, title, finder, list };
}
