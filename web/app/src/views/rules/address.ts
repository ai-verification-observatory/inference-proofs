/* The addresses of Rules, Who runs it and the glossary: an address read, the address written one way, its title, its
   way back, the finder's entries of these places and every address they write.

   /rules, /rules/<chapter>[/<rule>], /about[/<part>], /glossary[/<term>]; ?term=<id> on any of them (a term opened in
   place), ?at=<letter> on a chapter and the glossary. */
import { href } from '../../app/addr';
import type { FinderEntry } from '../../app/views';
import type { Reference } from './reference';
import { FIG_FIND, type SecId } from './sections';
import { plain } from './text';

/* an address of these places: the contents (sec null), or a chapter, Who runs it or the glossary, and what it names */
export type Params = { sec: SecId | null; item: string | null; term: string | null; at: string | null };

export type Addresses = {
  /* a chapter these places do not have is the contents (D1.6: the valid parent) */
  read(path: ReadonlyArray<string | undefined>, q: { term: string | null; at: string | null }): Params;
  /* an item, a term, a part or a letter these places do not have is dropped (the chapter stays), a rule answers to
     its own id, Who runs it is /about, the glossary /glossary */
  canon(p: Params): string;
  title(p: Params): string;
  up(p: Params): string;
  closed(p: Params): string | null;
  finder(): FinderEntry[];
  list(): string[];
};

const TERM_FIND: ReadonlyMap<string, string> = new Map([
  ['cost-vs-serving', FIG_FIND.get('multiple') ?? ''],
  ['proving-vs-serving', FIG_FIND.get('proving') ?? ''],
]);

export function addresses(ref: Reference): Addresses {
  const T = ref.terms;
  const secOf = (p: Params) => (p.sec ? ref.sec(p.sec) : null);

  function read(path: ReadonlyArray<string | undefined>, q: { term: string | null; at: string | null }): Params {
    const [a, b, c] = path;
    const { term, at } = q;
    switch (a) {
      case 'about':
        return { sec: 'about', item: b || null, term, at: null };
      case 'glossary':
        return { sec: 'glossary', item: b || null, term, at };
      default: {
        const s = ref.findSec(b);
        return s ? { sec: s.id, item: c || null, term, at } : { sec: null, item: null, term, at: null };
      }
    }
  }
  function canon(p: Params): string {
    const s = secOf(p);
    const q: { term?: string; at?: string } = {};
    const d = ref.def(p.term);
    if (d) q.term = d.id;
    if (!s) return href(['rules'], q);
    if (s.id === 'glossary') {
      const t = T.find(p.item);
      const L = ref.letterOf(p.at);
      if (!t && L) q.at = L;
      return href(['glossary', t?.id], q);
    }
    const i = ref.findItem(s, p.item);
    return href(s.id === 'about' ? ['about', i?.id] : ['rules', s.id, i?.id], q);
  }
  function title(p: Params): string {
    const s = secOf(p);
    if (!s) return 'Rules';
    if (s.id === 'glossary') {
      const t = T.find(p.item);
      return t ? `${t.dn}, Glossary` : s.title;
    }
    const i = ref.findItem(s, p.item);
    return i && !i.bare ? `${i.name}, ${s.title}` : s.title;
  }
  /* the crumb's (D1.3): the contents from a chapter and the glossary, whatever they name; Provers from the contents
     and Who runs it */
  function up(p: Params): string {
    const s = secOf(p);
    return !s || s.apart ? '/' : href(['rules']);
  }
  /* the rule an address opens, closed: its chapter, the way a click on the rule's name closes it (a replace); null when
     no rule is open */
  function closed(p: Params): string | null {
    const s = secOf(p);
    return s && s.form === 'fold' && ref.findItem(s, p.item) ? ref.secHref(s) : null;
  }
  /* a row's tag says only what its group's head does not: a rule's chapter; nothing on a check, a criterion, a term */
  function finder(): FinderEntry[] {
    const out: FinderEntry[] = [];
    for (const s of ref.secs) {
      if (!s.apart && s.id !== 'glossary')
        out.push({
          label: s.title,
          kind: 'rule',
          href: ref.secHref(s),
          keys: s.id === 'not-run' ? 'systems not run reasons' : '',
        });
      for (const i of s.items) {
        if (i.bare) continue;
        const r = i.ruled;
        const kind = r.t === 'check' || r.t === 'criterion' ? r.t : 'rule';
        out.push({
          label: i.name,
          kind,
          href: ref.itemHref(i),
          sub: kind === 'rule' ? s.title : '',
          keys: [
            i.sub ?? '',
            i.card ?? '',
            i.find,
            i.also.join(' '),
            r.t === 'criterion' ? (r.say ?? '') : '',
            plain(i.lead ?? ''),
            i.rows.map((x) => x.k ?? '').join(' '),
          ].join(' '),
        });
      }
    }
    for (const t of T.sorted)
      out.push({
        label: t.dn,
        kind: 'term',
        href: href(['glossary', t.id]),
        keys: `${t.name} ${TERM_FIND.get(t.id) ?? ''}`,
      });
    return out;
  }
  /* every address these places write: each chapter, rule, part of Who runs it, term, and Autoresearch */
  function list(): string[] {
    const out = ['/rules'];
    for (const s of ref.row) if (s.id !== 'glossary') out.push(ref.secHref(s));
    for (const s of ref.secs) for (const i of s.items) out.push(ref.itemHref(i));
    out.push('/about', '/glossary');
    for (const t of T.list) out.push(href(['glossary', t.id]));
    out.push('/autoresearch');
    return [...new Set(out)];
  }
  return { read, canon, title, up, closed, finder, list };
}
