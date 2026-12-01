/* The rules' model: the reference read once for a board, a view and the rules' words, and every page of Rules, Who
   runs it, the glossary and Autoresearch drawn from it. Pure: the server and the browser draw the same pages. */
import type { Board, BoardSystem } from '../../app/board';
import { ink, world } from '../../card/model';
import type { RulesWords } from '../../data/rules';
import type { View } from '../../data/view';
import { type Addresses, addresses } from './address';
import { type AutoVM, autoresearchVM } from './autoresearch';
import { boardFig, servingFig } from './figs';
import type { ItemDeps } from './item';
import { markup } from './markup';
import { type DefVM, defVM, type IndexVM, indexVM, type PageDeps, type SecVM, secVM } from './page';
import { type Reference, reference } from './reference';
import type { Item, Sec } from './sections';
import { stands } from './stands';
import type { TermX } from './terms';

export type Model = {
  ref: Reference;
  addr: Addresses;
  /* the provers of the margin: the board's, while it holds two at most */
  cols: readonly BoardSystem[];
  /* a prover's model's ink */
  ink(s: BoardSystem): string;
  sec(s: Sec, open: Item | null, at: Item | null, atTerm: TermX | null): SecVM;
  index(): IndexVM;
  def(id: string | null): DefVM | null;
  autoresearch(): AutoVM;
};

/* the margin has two columns */
const COLS = 2;

/* built once a view's data is in (the view keeps it while its data stays the same) */
export function model(B: Board, V: View, R: RulesWords): Model {
  const W = world({ ip: B.ip });
  const inkOf = (rungId: string): string => ink(W, { id: rungId });
  const ref = reference(B.ip, R);
  const M = markup(B, ref);
  const stand = stands(V, B.ip.usd_per_gpu_hour);
  const cols = B.systems.length <= COLS ? B.systems : [];
  const sysInk = (s: BoardSystem): string => inkOf(s.rungRef.id);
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
    board: () => boardFig(B, inkOf),
    serving: () => servingFig(B, inkOf),
  };
  const page: PageDeps = {
    ...deps,
    summary: R.method.summary,
    across: orderRule(R) ?? null,
  };
  return {
    ref,
    addr: addresses(ref),
    cols,
    ink: sysInk,
    sec: (s, open, at, atTerm) => secVM(page, s, open, at, atTerm),
    index: () => indexVM(page),
    def: (id) => defVM(page, id),
    autoresearch: () => autoresearchVM(deps, R),
  };
}

const orderRule = (R: RulesWords): string | undefined =>
  R.checks.sections.find((s) => s.id === 'order')?.rows.find((r) => r.k === 'models')?.h;
