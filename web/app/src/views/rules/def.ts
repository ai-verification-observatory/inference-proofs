/* Who runs it, the glossary and Autoresearch as the frame knows them: what each reads of its address, the
   address written one way, its title, the place it lights and its way back, its entries in the finder, and every
   address it writes (for the prerender). The addresses are address.ts's; the reference is read again at each call
   (no state is kept between two), which takes well under a millisecond. The address written one way is the model's:
   a term is kept only where the page links it, which the page drawn says. */
import type { Board } from '../../app/board';
import type { FinderEntry, Meta } from '../../app/views';
import type { RulesWords } from '../../data/rules';
import { addresses as addressesOf, type Params } from './address';
import { model } from './model';
import { reference } from './reference';

type Shared = { board: Board };
export type RulesParams = Params;

const addr = (w: RulesWords) => addressesOf(reference(w));

/* the address read: /glossary[/<term>], else Who runs it */
export function params(
  w: RulesWords,
  path: ReadonlyArray<string | undefined>,
  q: { term?: string | undefined; at?: string | undefined },
): RulesParams {
  return addr(w).read(path, { term: q.term ?? null, at: q.at ?? null });
}
export function canon(d: Shared, w: RulesWords, p: RulesParams): string {
  return model(d.board, w).canon(p);
}
/* Who runs it lights About; the glossary lights no place of the bar. Both lead back to the provers */
export function meta(w: RulesWords, p: RulesParams): Meta {
  return { title: addr(w).title(p), description: '', place: p.sec === 'about' ? 'about' : null, up: '/' };
}
/* reached from the foot: no place of the bar is lit */
export function autoresearchMeta(w: RulesWords): Meta {
  return { title: w.autoresearch.title, description: '', place: null, up: '/' };
}
export function finder(w: RulesWords): FinderEntry[] {
  return addr(w).finder();
}
/* every address of these views, as they write them, for the prerender */
export function addresses(w: RulesWords): string[] {
  return addr(w).list();
}
