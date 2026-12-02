/* Rules, Who runs it, the glossary and Autoresearch as the frame knows them: what each reads of its address, the
   address written one way, its title, the place it lights and its way back, its entries in the finder, and every
   address it writes (for the prerender). The addresses are address.ts's; the reference is read again at each call
   (no state is kept between two), which takes well under a millisecond. The address written one way is the model's:
   a term is kept only where the page links it, which the page drawn says. */
import type { Board } from '../../app/board';
import type { FinderEntry, Meta } from '../../app/views';
import type { Note } from '../../data/note';
import type { RulesWords } from '../../data/rules';
import type { View } from '../../data/view';
import { addresses as addressesOf, type Params } from './address';
import { model } from './model';
import { reference } from './reference';

type Shared = { board: Board; view: View; note: Note };
export type RulesParams = Params;

const addr = (d: Shared, w: RulesWords) => addressesOf(reference(d.board.ip, w));

/* the address read: null when the chapter is one this place does not have (the frame's page of nothing) */
export function params(
  d: Shared,
  w: RulesWords,
  path: ReadonlyArray<string | undefined>,
  q: { term?: string | undefined; at?: string | undefined },
): RulesParams | null {
  return addr(d, w).read(path, { term: q.term ?? null, at: q.at ?? null });
}
export function canon(d: Shared, w: RulesWords, p: RulesParams): string | null {
  return model(d.board, d.view, w).canon(p);
}
export function meta(d: Shared, w: RulesWords, p: RulesParams): Meta {
  const a = addr(d, w);
  return { title: a.title(p), description: '', place: p.sec === 'about' ? 'about' : 'rules', up: a.up(p) };
}
/* reached from the foot: no place of the bar is lit */
export function autoresearchMeta(w: RulesWords): Meta {
  return { title: w.autoresearch.title, description: '', place: null, up: '/' };
}
export function finder(d: Shared, w: RulesWords): FinderEntry[] {
  return addr(d, w).finder();
}
/* every address of these views, as they write them, for the prerender */
export function addresses(d: Shared, w: RulesWords): string[] {
  return addr(d, w).list();
}
