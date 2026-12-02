/* The rules' model: the reference read once for a board, a view and the rules' words, and every page of Rules, Who
   runs it, the glossary and Autoresearch drawn from it. Pure: the server and the browser draw the same pages. */
import type { Board, BoardSystem } from '../../app/board';
import { ink, world } from '../../card/model';
import type { Note } from '../../data/note';
import type { RulesWords } from '../../data/rules';
import type { View } from '../../data/view';
import { type Addresses, addresses, type Params } from './address';
import { type AutoVM, autoresearchVM } from './autoresearch';
import { boardFig, servingFig } from './figs';
import type { ItemDeps } from './item';
import { markup } from './markup';
import {
  type DefVM,
  defVM,
  firstSpot,
  type IndexVM,
  indexSpots,
  indexVM,
  type PageDeps,
  type SecVM,
  type Spots,
  secSpots,
  secVM,
} from './page';
import { type Reference, reference } from './reference';
import type { Item, Sec, SecId } from './sections';
import { stands } from './stands';
import type { TermX } from './terms';

/* what an address of these places draws, its query aside: the chapter (null: the contents), the rule it opens or the
   part it names, the glossary's term it names, the page, and the texts a term opens under */
export type Screen =
  | { t: 'index'; index: IndexVM; spots: Spots }
  | { t: 'sec'; sec: Sec; item: Item | null; termAt: TermX | null; page: SecVM; spots: Spots };

export type Model = {
  ref: Reference;
  addr: Addresses;
  screen(sec: SecId | null, item: string | null): Screen;
  /* the address written one way (addr.canon), a term opened where the page holds no link to it dropped */
  canon(p: Params): string;
  /* the provers of the margin: the board's, while it holds two at most */
  cols: readonly BoardSystem[];
  /* a prover's model's ink */
  ink(s: BoardSystem): string;
  sec(s: Sec, open: Item | null, at: Item | null, atTerm: TermX | null): SecVM;
  def(id: string | null): DefVM | null;
  autoresearch(): AutoVM;
};

/* the margin has two columns */
const COLS = 2;

/* built once a view's data is in (the view keeps it while its data stays the same) */
export function model(B: Board, V: View, R: RulesWords, note?: Note): Model {
  const W = world({ ip: B.ip });
  const inkOf = (rungId: string): string => ink(W, { id: rungId });
  const ref = reference(B.ip, R);
  const M = markup(B, ref);
  const stand = stands(V, B.ip.usd_per_gpu_hour);
  const cols = B.systems.length <= COLS ? B.systems : [];
  const sysInk = (s: BoardSystem): string => inkOf(s.rungRef.id);
  const tag = note?.tag ?? null;
  const deps: ItemDeps = {
    IP: B.ip,
    M,
    ref,
    stands: stand,
    systems: B.systems,
    cols,
    ink: sysInk,
    /* no rule of an article names a grade */
    ticks: () => [],
    board: () => boardFig(B, inkOf, tag),
    serving: () => servingFig(B, inkOf, tag),
  };
  const page: PageDeps = {
    ...deps,
    summary: R.method.summary,
    across: orderRule(R) ?? null,
  };
  const addr = addresses(ref);
  const screen = (id: SecId | null, itemId: string | null): Screen => {
    if (!id) {
      const index = indexVM(page);
      return { t: 'index', index, spots: indexSpots(index) };
    }
    const sec = ref.sec(id);
    const flat = sec.form === 'flat';
    const item = sec.id === 'glossary' ? null : ref.findItem(sec, itemId);
    const termAt = sec.id === 'glossary' ? ref.terms.find(itemId) : null;
    const vm = secVM(page, sec, flat ? null : item, flat ? item : null, termAt);
    return { t: 'sec', sec, item, termAt, page: vm, spots: secSpots(vm) };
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
    cols,
    ink: sysInk,
    sec: (s, open, at, atTerm) => secVM(page, s, open, at, atTerm),
    def: (id) => defVM(page, id),
    autoresearch: () => autoresearchVM(deps, R),
  };
}

const orderRule = (R: RulesWords): string | undefined =>
  R.checks.sections.find((s) => s.id === 'order')?.rows.find((r) => r.k === 'models')?.h;
