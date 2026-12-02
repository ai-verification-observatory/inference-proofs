/* A part of Who runs it as the page lays it: its name and the pieces of its body, on the rows of the item's grid (gr),
   in the order the page reads them. */
import { type CardRef, ctxOf } from './markup';
import type { Reference } from './reference';
import { type Laid, type Row, type RowsDeps, rowsOf } from './rows';
import type { Item } from './sections';

export type Piece =
  | { t: 'row'; key: string; row: Row; gr: number }
  | { t: 'on'; key: string; cards: CardRef[]; gr: number };

export type ItemVM = {
  id: string;
  /* the part the address names */
  at: boolean;
  /* headed by the page's h1: its name is its label */
  bare: boolean;
  label: string | null;
  name: { href: string; text: string } | null;
  rest: Piece[];
};

export type ItemDeps = RowsDeps & { ref: Reference };

/* the pieces of the rows, each row followed by its small cards, from a row of the grid on */
export const lay = (rows: Laid[], from: number): Piece[] =>
  rows.flatMap((r, i): Piece[] => [
    { t: 'row', key: r.row.key, row: r.row, gr: from + i },
    ...(r.on.length ? [{ t: 'on' as const, key: `${r.row.key}/on`, cards: r.on, gr: from + i }] : []),
  ]);

export function itemVM(d: ItemDeps, item: Item, at: boolean): ItemVM {
  const rows = rowsOf({ ...item, where: 'about' }, ctxOf(item.id), new Set(), d);
  return {
    id: item.id,
    at: at && !item.bare,
    bare: item.bare,
    label: item.bare ? item.name : null,
    name: item.bare ? null : { href: d.ref.itemHref(item), text: item.name },
    rest: lay(rows, 1),
  };
}
