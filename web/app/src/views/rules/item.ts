/* A rule, a part or a term's entry as the page lays it: its name, what it says closed, its rows, how each prover on the
   board stands on it (in the margin, a column a prover; or in a band of the opened rule, a row a prover; or, with more
   provers than the margin has columns, a grid after the rule's text), its links onward. The pieces of its body stand
   on the rows of the item's grid (gr), in the order the page reads them. */
import { href, slug } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { words } from '../../app/words';
import type { SafeHtml } from '../../lib/safe-html';
import { type CardRef, ctxOf } from './markup';
import type { Reference } from './reference';
import { type Laid, type Para, type Row, type RowsDeps, rowsOf } from './rows';
import type { Item, Sec } from './sections';
import type { Stand, Stands } from './stands';

/* a prover as the margin and the band name it */
export type Who = { id: string; name: string; ink: string };
/* how one prover stands, with the way to its page */
export type StandVM = {
  who: Who;
  stand: Stand;
  /* the lines said under it when the rule is open, its words changed */
  more: string[];
  to: { href: string; text: string } | null;
};

export type Cells =
  | { t: 'count'; n: string; of: string }
  /* full: the opened rule of a flat chapter says more under each state, and the way to the prover's page */
  | { t: 'cols'; full: boolean; cols: Array<{ col: number; who: Who; stand: StandVM | null }> };
export type Band =
  | { t: 'rows'; rows: Array<{ vm: StandVM; lines: string[] }> }
  | { t: 'grid'; groups: Array<{ key: string; label: string | null; cells: StandVM[] }> };
export type Say =
  | { t: 'count'; n: number; what: string }
  | { t: 'ask'; text: string }
  | { t: 'html'; p: Para | { slot: string; html: SafeHtml; terms: readonly string[] } };

export type Piece =
  | { t: 'row'; key: string; row: Row; gr: number }
  | { t: 'on'; key: string; cards: CardRef[]; gr: number }
  | { t: 'say'; key: string; say: Say }
  | { t: 'cells'; key: string; cells: Cells; span: number }
  | { t: 'toggle'; key: string; href: string }
  | { t: 'band'; key: string; band: Band; gr: number };

export type ItemVM = {
  id: string;
  /* flat: always open; fold: opens in place */
  form: 'flat' | 'fold';
  open: boolean;
  /* the part the address names, in a flat chapter */
  at: boolean;
  /* headed by the page's h1: its name is its label */
  bare: boolean;
  label: string | null;
  name: { href: string; text: string } | null;
  sub: string | null;
  card: string | null;
  onward: Array<{ href: string; text: string }>;
  rest: Piece[];
};

/* the groups of the grid, in the one order of the states and of the grades */
const GROUPS: Readonly<Record<'check' | 'grade', readonly string[]>> = {
  check: ['Passed', 'Not decided', 'Failed'],
  grade: ['Met', 'Mostly met', 'Partly met', 'Not met', 'Not stated', 'Failed', 'Not decided'],
};
/* with more provers than this, the grid is cut into the groups */
const GROUPED = 6;

export type ItemDeps = RowsDeps & {
  ref: Reference;
  stands: Stands;
  systems: readonly BoardSystem[];
  /* the provers of the margin: the board's, while it holds two at most */
  cols: readonly BoardSystem[];
  ink(s: BoardSystem): string;
};

/* the pieces of the rows, each row followed by its small cards, from a row of the grid on */
export const lay = (rows: Laid[], from: number): Piece[] =>
  rows.flatMap((r, i): Piece[] => [
    { t: 'row', key: r.row.key, row: r.row, gr: from + i },
    ...(r.on.length ? [{ t: 'on' as const, key: `${r.row.key}/on`, cards: r.on, gr: from + i }] : []),
  ]);

export function itemVM(d: ItemDeps, sec: Sec, item: Item, open0: boolean, at: boolean): ItemVM {
  const { M, ref } = d;
  const flat = sec.form === 'flat';
  const r = item.ruled;
  const self = (r.t === 'check' || r.t === 'criterion' ? r.id : null) ?? item.term ?? item.id;
  const ctx = ctxOf(self);
  const cards = new Set<string>();
  const open = open0 && !flat;
  const to = open ? ref.secHref(sec) : ref.itemHref(item);
  const who = (s: BoardSystem): Who => ({ id: s.id, name: s.name, ink: d.ink(s) });
  const standVM = (s: BoardSystem, st: Stand): StandVM => ({
    who: who(s),
    stand: st,
    more: st.more.map((m) => words(m)),
    to: st.to ? { href: st.to, text: `${s.name}, ${st.to.split('/').pop() ?? ''}` } : null,
  });

  const rows =
    open || flat
      ? rowsOf({ ...item, where: sec.id, stand: sec.stand }, ctx, cards, {
          ...d,
          /* a tick a prover at the grade it stands at, while the margin has a column for each prover */
          ticks: (grade) =>
            d.cols.length
              ? d.systems.filter((s) => d.stands(item, s)?.grade === grade).map((s) => ({ id: s.id, ink: d.ink(s) }))
              : [],
        })
      : [];

  /* the margin */
  const cellsOf = (): Cells | null => {
    if (!sec.stand) {
      if (r.t !== 'reason') return null;
      const n = d.IP.not_run.filter((x) => x.reason === r.reason).length;
      return { t: 'count', n: String(n), of: String(d.IP.not_run.length) };
    }
    if (!d.cols.length) return null;
    return {
      t: 'cols',
      full: flat,
      cols: d.cols.map((s, col) => {
        const st = d.stands(item, s);
        return { col, who: who(s), stand: st ? standVM(s, st) : null };
      }),
    };
  };
  /* the band of an opened rule */
  const bandOf = (): Band | null => {
    if (!sec.stand || flat) return null;
    const list = d.systems.flatMap((s) => {
      const st = d.stands(item, s);
      return st ? [standVM(s, st)] : [];
    });
    if (!list.length) return null;
    if (d.cols.length)
      return {
        t: 'rows',
        rows: list.map((vm) => ({
          vm,
          lines: [vm.stand.reason, ...vm.stand.more].filter((x): x is string => !!x).map((l) => words(l)),
        })),
      };
    const order = GROUPS[r.t === 'check' ? 'check' : 'grade'];
    const by = list.length > GROUPED && list.every((x) => x.stand.group);
    const groups = by
      ? order
          .map((g) => ({ key: slug(g), label: g, cells: list.filter((x) => x.stand.group === g) }))
          .filter((g) => g.cells.length)
      : [{ key: 'all', label: null, cells: list }];
    return { t: 'grid', groups };
  };
  const onward = (): Array<{ href: string; text: string }> => {
    const out: Array<{ href: string; text: string }> = [];
    if (r.t === 'reason' && d.IP.not_run.some((n) => n.reason === r.reason))
      out.push({ href: href(['not-run', slug(r.reason)]), text: `Systems not run: ${r.reason}` });
    const g = item.term || item.gloss;
    const t = g ? ref.terms.byId(g) : null;
    if (g && t) out.push({ href: href(['glossary', g]), text: `Glossary: ${t.dn.toLowerCase()}` });
    return out;
  };

  const band = open ? bandOf() : null;
  const b = band ? 1 : 0;
  const ask = r.t === 'criterion' ? r.say : null;
  let say: Say;
  if (item.count) say = { t: 'count', n: item.count.n, what: item.count.what };
  else if (ask) say = { t: 'ask', text: ask };
  else if (item.lead)
    say = {
      t: 'html',
      p: open
        ? { ...M.rich(item.lead, ctx), slot: `${item.id}/say` }
        : { html: M.bare(item.lead, 'all'), terms: [], slot: `${item.id}/say` },
    };
  else say = { t: 'html', p: { html: M.bare(item.rows[0]?.h, 'half'), terms: [], slot: `${item.id}/say` } };
  /* with no margin, the band follows the rule's text */
  const after = !!band && !d.cols.length;
  const bt = after ? 0 : b;
  const top: Piece[] = band && !after ? [{ t: 'band', key: 'band', band, gr: 2 }] : [];
  const end: Piece[] = band && after ? [{ t: 'band', key: 'band', band, gr: rows.length + 3 }] : [];
  const cellsAt = (span: number): Piece[] => {
    const c = cellsOf();
    return c ? [{ t: 'cells', key: 'cells', cells: c, span }] : [];
  };
  const sayP: Piece = { t: 'say', key: 'say', say };
  const toggle: Piece = { t: 'toggle', key: 'toggle', href: to };
  const led = !!(item.lead || ask || item.count);
  let rest: Piece[];
  if (flat) rest = [...lay(rows.slice(0, 1), 1), ...cellsAt(rows.length), ...lay(rows.slice(1), 2)];
  else if (!open) rest = [sayP, ...cellsAt(0), toggle];
  else if (led) rest = [sayP, ...cellsAt(rows.length + 1 + b), toggle, ...top, ...lay(rows, 2 + bt), ...end];
  else
    rest = [
      ...lay(rows.slice(0, 1), 1),
      ...cellsAt(rows.length + b),
      toggle,
      ...top,
      ...lay(rows.slice(1), 2 + bt),
      ...end,
    ];

  return {
    id: item.id,
    form: sec.form,
    open,
    at,
    bare: item.bare,
    label: item.bare ? item.name : null,
    name: item.bare ? null : { href: flat ? ref.itemHref(item) : to, text: item.name },
    sub: item.sub,
    card: item.card,
    onward: open ? onward() : [],
    rest,
  };
}
