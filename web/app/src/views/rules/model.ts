/* The model of these places: the reference read once for a board and the source (source.ts), and every page of Who runs it,
   the glossary and Autoresearch drawn from it. Pure: the server and the browser draw the same pages. */
import type { Board } from '../../app/board';
import { type Addresses, addresses, type Params } from './address';
import { type AutoVM, autoresearchVM } from './autoresearch';
import { markup } from './markup';
import { type DefVM, defVM, firstSpot, type PageDeps, type SecVM, type Spots, secSpots, secVM } from './page';
import { type Reference, reference } from './reference';
import type { Item, Sec, SecId } from './sections';
import type { Source } from './source';
import type { TermX } from './terms';

/* what an address of these places draws, its query aside: Who runs it or the glossary, the part or the term it names,
   the page, and the texts a term opens under */
export type Screen = { sec: Sec; item: Item | null; termAt: TermX | null; page: SecVM; spots: Spots };

export type Model = {
  ref: Reference;
  addr: Addresses;
  screen(sec: SecId, item: string | null): Screen;
  /* the address written one way (addr.canon), a term opened where the page holds no link to it dropped */
  canon(p: Params): string;
  def(id: string | null): DefVM | null;
  autoresearch(): AutoVM;
};

/* built once a view's data is in (the view keeps it while its data stays the same) */
export function model(B: Board, S: Source): Model {
  const ref = reference(S, B.ip.grades);
  const page: PageDeps = { M: markup(B, ref), ref };
  const addr = addresses(ref);
  const screen = (id: SecId, itemId: string | null): Screen => {
    const sec = ref.sec(id);
    const item = sec.id === 'glossary' ? null : ref.findItem(sec, itemId);
    const termAt = sec.id === 'glossary' ? ref.terms.find(itemId) : null;
    const vm = secVM(page, sec, item, termAt);
    return { sec, item, termAt, page: vm, spots: secSpots(vm) };
  };
  return {
    ref,
    addr,
    screen,
    canon: (p) => {
      const d = ref.def(p.term);
      const linked = !!d && firstSpot(screen(p.sec, p.item).spots, d.id) != null;
      return addr.canon(linked ? p : { ...p, term: null });
    },
    def: (id) => defVM(page, id),
    autoresearch: () => autoresearchVM(page, S),
  };
}
