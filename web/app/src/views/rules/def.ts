/* Who runs it, the glossary and Autoresearch as the frame knows them: what each reads of its address, the
   address written one way, its title, the place it lights and its way back, its entries in the finder, and every
   address it writes (for the prerender). Each reads the source (source.ts: the view's words, read once a view); the
   addresses are address.ts's, and the reference is read again at each call (no state is kept between two), which
   takes well under a millisecond. The address written one way is the model's: a term is kept only where the page
   links it, which the page drawn says. */
import type { Board } from '../../app/board';
import type { FinderEntry, Meta } from '../../app/views';
import type { View } from '../../data/view';
import { addresses as addressesOf, type Params } from './address';
import { model } from './model';
import { reference } from './reference';
import { type Source, source } from './source';

type Shared = { board: Board; view: View };
export type RulesParams = Params;

/* the source of these places, for the data the frame holds */
export const sourceOf = (d: Shared): Source => source(d.view, d.board);
const addr = (d: Shared) => addressesOf(reference(sourceOf(d), d.board.ip.grades));

/* the address read: /glossary[/<term>], else Who runs it */
export function params(
  d: Shared,
  path: ReadonlyArray<string | undefined>,
  q: { term?: string | undefined; at?: string | undefined },
): RulesParams {
  return addr(d).read(path, { term: q.term ?? null, at: q.at ?? null });
}
export function canon(d: Shared, p: RulesParams): string {
  return model(d.board, sourceOf(d)).canon(p);
}
/* Who runs it lights About; the glossary lights no place of the bar. Both lead back to the provers */
export function meta(d: Shared, p: RulesParams): Meta {
  return { title: addr(d).title(p), description: '', place: p.sec === 'about' ? 'about' : null, up: '/' };
}
/* reached from the foot: no place of the bar is lit */
export function autoresearchMeta(d: Shared): Meta {
  return { title: sourceOf(d).autoresearch.title, description: '', place: null, up: '/' };
}
export function finder(d: Shared): FinderEntry[] {
  return addr(d).finder();
}
/* every address of these views, as they write them, for the prerender */
export function addresses(d: Shared): string[] {
  return addr(d).list();
}
