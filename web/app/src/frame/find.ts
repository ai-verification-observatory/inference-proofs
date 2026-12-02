/* The finder's index, scoring and groups, apart from the page so it can be tested.
   A word of the query matches where a word begins (in the name, the keys, the kind); four letters or more also match
   inside a name. The best match first: by score, then the shorter name, then the order of the index. The groups follow:
   the one that holds the best match is drawn first, so Enter opens what the eye reads first. */
import type { FinderEntry } from '../app/views';

export const GROUPS: ReadonlyArray<readonly [string, string]> = [
  ['prover', 'Provers'],
  ['prover page', 'Prover sections'],
  ['model', 'Models'],
  ['check', 'Checks'],
  ['criterion', 'Criteria'],
  ['rule', 'Rules'],
  ['learn', 'Learn'],
  ['term', 'Glossary'],
  ['not run', 'Systems not run'],
  ['place', 'Pages'],
];

const escapeRe = (w: string): string => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* the score of an entry for the words typed: lower is better, -1 for no match */
export function score(e: FinderEntry, words: readonly string[]): number {
  const label = e.label.toLowerCase();
  const hay = `${e.label} ${e.keys ?? ''} ${e.sub ?? ''} ${e.kind}`.toLowerCase();
  let s = 0;
  for (const w of words) {
    const at = new RegExp(`(^|[^a-z0-9])${escapeRe(w)}`);
    if (label.startsWith(w)) s += 0;
    else if (at.test(label)) s += 1;
    else if (w.length >= 4 && label.includes(w)) s += 2;
    else if (at.test(hay)) s += 4;
    else return -1;
  }
  return s;
}

/* how many entries a group shows: of cards or of rows, with something typed or at rest */
const CAP: Readonly<Record<'cards' | 'rows', Readonly<Record<'typed' | 'rest', number>>>> = {
  cards: { typed: 9, rest: 6 },
  rows: { typed: 6, rest: 8 },
};

export type Group = { kind: string; name: string; entries: FinderEntry[]; more: number; cards: boolean };

/* what the list shows for a query: the groups in order, each with its first entries */
export function find(index: readonly FinderEntry[], query: string): Group[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = index
    .map((e, i) => ({ e, i, s: words.length ? score(e, words) : 0 }))
    .filter((h) => h.s >= 0)
    .sort((a, b) => a.s - b.s || (words.length ? a.e.label.length - b.e.label.length : 0) || a.i - b.i);
  const groups: Array<readonly [string, string]> = GROUPS.map((g) => g);
  for (const h of hits) if (!groups.some((g) => g[0] === h.e.kind)) groups.push([h.e.kind, h.e.kind]);
  if (words.length) {
    const first = (k: string): number => {
      const n = hits.findIndex((h) => h.e.kind === k);
      return n < 0 ? Number.POSITIVE_INFINITY : n;
    };
    const at = new Map(groups.map((g, n) => [g, n]));
    groups.sort((a, b) => first(a[0]) - first(b[0]) || (at.get(a) ?? 0) - (at.get(b) ?? 0));
  }
  const out: Group[] = [];
  for (const [kind, name] of groups) {
    const list = hits.filter((h) => h.e.kind === kind);
    if (!list.length) continue;
    /* at rest: where one can go */
    if (
      !words.length &&
      (kind === 'prover page' || kind === 'not run' || kind === 'term' || kind === 'check' || kind === 'criterion')
    )
      continue;
    const cards = !!list[0]?.e.card;
    const cap = CAP[cards ? 'cards' : 'rows'][words.length ? 'typed' : 'rest'];
    out.push({ kind, name, entries: list.slice(0, cap).map((h) => h.e), more: list.length - cap, cards });
  }
  return out;
}

/* a row's tag says only what the head of its group does not */
export function tagOf(e: FinderEntry, group: string): string {
  const t = String(e.sub ?? '').trim();
  return t && t.toLowerCase() !== String(group).toLowerCase() ? t : '';
}

/* an entry's identity in the list: its address and its name (two entries may share an address, never both) */
export const entryKey = (e: FinderEntry): string => `${e.href} ${e.label}`;
