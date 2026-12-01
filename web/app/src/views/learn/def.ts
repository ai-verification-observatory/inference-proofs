/* Learn as the frame knows it (js/learn.js, App.view('learn')): what it reads of its address, the address written one
   way, its title, the place it lights and its way back, its entries in the finder, every address it writes.

   Addresses   /learn[?prover=<id>][&side=back]                              the hub
               /learn/<step>[?prover=<id>][&side=back|front][&open=rule]   a step; side only when the card is not on
                                                                            the side the step prints
               /learn/read/<article>[?from=<step>&prover=<id>]              an article
   An address read another way is written one way (canon): an unknown step or article is the hub, an unknown prover or
   key is dropped, a step named by an alias or a number takes its own name. */
import { href } from '../../app/addr';
import type { Board, BoardSystem } from '../../app/board';
import type { FinderEntry, Meta } from '../../app/views';
import { words } from '../../app/words';
import type { Note } from '../../data/note';
import type { View } from '../../data/view';
import { chosen } from './chosen';
import { CH, steps } from './steps';

type Shared = { board: Board; view: View; note: Note };
export type LearnSearch = {
  prover?: string | undefined;
  side?: string | undefined;
  open?: string | undefined;
  from?: string | undefined;
};
export type LearnParams = { at: 'hub' | 'step' | 'read'; step: string | null; article: string | null };

const pages = (d: Shared) => d.view.learn.tracks.flatMap((t) => t.pages.map((p) => ({ ...p, track: t.name })));
const page = (d: Shared, slug: string) => pages(d).find((p) => p.slug === slug) ?? null;

/* the prover a step is walked with: the address's, else the one last walked with, else the board's first */
export function proverOf(b: Board, id: string | null | undefined): BoardSystem | null {
  return (id ? b.system(id) : null) ?? (chosen.id ? b.system(chosen.id) : null) ?? b.systems[0] ?? null;
}

export const stepHref = (id: string, q?: Record<string, string | null | undefined>): string => href(['learn', id], q);

/* the path read (match of js/learn.js): an article, a step anyone knows, else the hub */
export function params(d: Shared, p: { a?: string | undefined; b?: string | undefined }, _q: LearnSearch): LearnParams {
  const hub: LearnParams = { at: 'hub', step: null, article: null };
  const a = p.a ? p.a.toLowerCase() : '';
  const art = a === 'read' ? (p.b ?? '').toLowerCase() : /^read\//.test(a) ? a.slice(5) : null;
  if (art != null) return page(d, art) ? { at: 'read', step: null, article: art } : hub;
  return a && steps(d.board.ip).index(a) >= 0 ? { at: 'step', step: a, article: null } : hub;
}

/* the address as this view reads it: the step by its own name, a prover the board knows, the side of the card only
   when it is not the one the step prints, the rule open only on a step that has one, nothing else */
export function canon(d: Shared, p: LearnParams, q: LearnSearch): string {
  const sys = q.prover ? d.board.system(q.prover) : null;
  const prover = sys ? sys.id : null;
  const S = steps(d.board.ip);
  if (p.at === 'read') {
    const f = q.from;
    const fi = f ? S.index(f) : -1;
    const st = fi >= 0 ? S.list[fi] : undefined;
    return href(['learn', 'read', p.article], st ? { from: st.id, prover } : undefined);
  }
  if (p.at === 'hub') return href('learn', { prover, side: q.side === 'back' ? 'back' : null });
  const i = S.index(p.step);
  const st = S.list[i];
  if (!st) return href('learn');
  const side = (q.side === 'back' || q.side === 'front') && q.side !== S.sideAt(i) ? q.side : null;
  return stepHref(st.id, { prover, side, open: q.open === 'rule' && (st.check || st.crit) ? 'rule' : null });
}

export function meta(d: Shared, p: LearnParams, q: LearnSearch): Meta {
  const L = d.view.learn;
  const S = steps(d.board.ip);
  let title = L.title;
  if (p.at === 'read') title = page(d, p.article ?? '')?.title || L.title;
  else if (p.at === 'step') {
    const i = S.index(p.step);
    const s = proverOf(d.board, q.prover);
    title = `${S.list[Math.max(i, 0)]?.title ?? ''}, ${s ? `${s.name}, ` : ''}${L.title}`;
  }
  return { title, description: '', place: 'learn', up: up(d, p, q) };
}

/* the way back: the hub for a step or an article, the step an article was opened from, Provers for the hub */
function up(d: Shared, p: LearnParams, q: LearnSearch): string {
  if (p.at === 'hub') return '/';
  const S = steps(d.board.ip);
  const f = q.from;
  const fi = f ? S.index(f) : -1;
  const st = S.list[fi];
  return p.at === 'read' && f && st ? stepHref(st.id, q.prover ? { prover: q.prover } : undefined) : '/learn';
}

/* a retired word of the site's text changed at display (the article titles are the site's): learn.js `retire` */
export const RETIRED: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bThe petals are\b/g, 'The criteria are'],
  [/\bthe glyph never changes\b/g, 'they never change'],
  [/\bthe glyph grades\b/g, 'the criteria grade'],
  [/\bthe glyph records\b/g, 'the criteria record'],
  [/\bthe \[glyph petal\]\([^)]*\)/g, 'the criterion'],
  [/\bglyph petal\b/g, 'criterion'],
  [/\bthe glyph\b/g, 'the criteria'],
  [/\bThe glyph\b/g, 'The criteria'],
  [/\bglyph\b/g, 'criteria'],
  [/\bA petal grade\b/g, 'A grade'],
  [/\bpetals\b/g, 'criteria'],
  [/\bpetal\b/g, 'criterion'],
  [/\bAt Level 1, /g, 'On the ladder, '],
  [/\bLevel 1\b/g, 'the ladder'],
  [/\bmodel rung\b/g, 'model'],
  [/\bOn a system page, the proof file\b/g, 'The proof file'],
  /* the site's rows are cards here */
  [/\bwhich the row states\b/g, 'which the card states'],
];
export const retire = (t: string | null | undefined): string =>
  words(RETIRED.reduce((a, [re, to]) => a.replace(re, to), String(t ?? '')));

/* a row's tag says what the head of its group (Learn) does not: which step, or that it is an article */
export function finder(d: Shared): FinderEntry[] {
  const S = steps(d.board.ip);
  const nth = (i: number): string => `Step ${i + 1} of ${S.list.length}`;
  const q = chosen.id ? { prover: chosen.id } : undefined;
  const pi = S.list.findIndex((s) => s.id === 'proving');
  return [
    ...S.list.map((s, i) => ({
      label: s.title,
      kind: 'learn',
      sub: nth(i),
      keys: `steps walk request ${CH[s.ch]?.[0] ?? ''} ${s.id} ${s.tab ?? ''}`,
      href: stepHref(s.id, q),
    })),
    ...pages(d).map((pg) => ({
      label: retire(pg.title),
      kind: 'learn',
      sub: 'Article',
      keys: `article ${pg.track} ${pg.slug}`,
      href: href(['learn', 'read', pg.slug]),
    })),
    {
      label: 'Replies per proof',
      kind: 'learn',
      sub: nth(pi),
      keys: `replies per proof reply batch proving batch ${S.list[pi]?.title ?? ''}`,
      href: stepHref('proving', q),
    },
  ];
}

/* every address of Learn without a query, for the prerender: the hub, each step, each article */
export function addresses(d: Shared): string[] {
  return [
    href('learn'),
    ...steps(d.board.ip).list.map((s) => stepHref(s.id)),
    ...pages(d).map((p) => href(['learn', 'read', p.slug])),
  ];
}

/* every address of Learn with a query, as canon() writes it: the hub with a prover or the card's back, a step with a
   prover, the side the step does not print and its rule open, an article opened from a step (with its prover) */
export function queryAddresses(d: Shared): string[] {
  const S = steps(d.board.ip);
  const provers = [undefined, ...d.board.systems.map((s) => s.id)];
  const out = new Set<string>();
  const add = (p: LearnParams, q: LearnSearch): void => {
    const a = canon(d, p, q);
    if (a.includes('?')) out.add(a);
  };
  for (const prover of provers)
    for (const side of [undefined, 'back']) add({ at: 'hub', step: null, article: null }, { prover, side });
  for (const st of S.list)
    for (const prover of provers)
      for (const side of [undefined, 'front', 'back'])
        for (const open of [undefined, 'rule']) add({ at: 'step', step: st.id, article: null }, { prover, side, open });
  for (const pg of pages(d))
    for (const st of S.list)
      for (const prover of provers) add({ at: 'read', step: null, article: pg.slug }, { from: st.id, prover });
  return [...out];
}
