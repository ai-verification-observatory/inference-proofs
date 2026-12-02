/* A row of figures as a card prints it, three or two: a value and its name each, the figures at one size, and under
   the row why the ones missing are. Sizes in hundredths of the card's width. */
import { figSize, line } from './fit';
import { NIL, splitUnit } from './read';
import type { PartName, Size } from './types';

/* a missing figure: its words, the size that holds them in their column (card.css: the small size, or this size where
   the small size would not), and its cause as the record names it ('' for none) */
export type Value =
  | { at: 'nil'; words: string; size: number; cause: string }
  | { at: 'figure'; numeral: string; unit: string };
/* a value of a row: its key (what rolls when it changes), its part, its name */
export type Fig = { k: string; part: PartName; label: string; value: Value };

/* Why the figures missing are: one line under the row, printed while one of its figures (parts) is. One cause is the
   line; figures missing for more than one cause are named, each with its cause ("Proof size: does not apply; To
   check it: the step that records it failed"). `size` holds the line on one line of the sheet (card.css: the small
   size, or this size where the small size would not). */
export type RowCause = { parts: readonly PartName[]; text: string; size: number };
export type FigRow = { size: number; items: Fig[]; cause: RowCause | null };

/* a figure of a row as read from the record: its formatted text ('18.78 MB') or null, the words for it missing ("not
   measured" unless said), and the cause the record names for it ('' for none) */
export type Entry = { k: string; part: PartName; label: string; text: string | null; missing?: string; cause: string };

/* a line of small type (card.css .ipc-lab) set on `room`: the size at which it fills it, taken down to a hundredth */
const fill = (t: string, room: number): number => Math.floor((room / line(t, 800, 0.035)) * 100) / 100;
/* the print's width, less a margin for another engine's widths */
const SHEET = 87;

/* `room`: a column's, where its figure is set (24 in a row of three, 38 in a row of two) */
export function figRow(entries: readonly Entry[], room: number, size: Size): FigRow {
  const items = entries.map(({ k, part, label, text, missing = NIL, cause }): Fig => {
    if (text == null) return { k, part, label, value: { at: 'nil', words: missing, size: fill(missing, room), cause } };
    const [numeral, unit] = splitUnit(text);
    return { k, part, label, value: { at: 'figure', numeral, unit } };
  });
  return {
    size: figSize(
      entries.map((e) => e.text),
      room,
      8.6,
      size,
    ),
    items,
    cause: causeLine(items),
  };
}

/* none when no figure of the row is missing, or when the record names no cause */
function causeLine(items: readonly Fig[]): RowCause | null {
  const by = new Map<string, Fig[]>();
  for (const f of items)
    if (f.value.at === 'nil' && f.value.cause) by.set(f.value.cause, [...(by.get(f.value.cause) ?? []), f]);
  if (!by.size) return null;
  const named = by.size > 1;
  const text = [...by]
    .map(([cause, figs]) => (named ? `${figs.map((f) => f.label).join(', ')}: ${cause}` : cause))
    .join('; ');
  return { parts: [...by.values()].flat().map((f) => f.part), text, size: fill(text, SHEET) };
}
