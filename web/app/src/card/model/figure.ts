/* A figure as a card prints it: a numeral and its unit, or the words that stand where it would. */
import type { Figure } from '../../data/ip';
import { sig } from '../../lib/format';
import { leadSize, nilSize } from './fit';
import { NIL, splitUnit, val } from './read';
import type { PartName } from './types';

export type Value = { at: 'nil'; words: string } | { at: 'figure'; numeral: string; unit: string };
/* a value of a row of figures: its key (what rolls when it changes), its part, its name */
export type Fig = { k: string; part: PartName; label: string; value: Value };

/* a formatted figure ('18.78 MB'), or the words for a missing one */
export function value(text: string | null, missing: string = NIL): Value {
  if (text == null) return { at: 'nil', words: missing };
  const [numeral, unit] = splitUnit(text);
  return { at: 'figure', numeral, unit };
}
export const formatted = (o: Figure | number | null, f: (x: number) => string): string | null => {
  const x = val(o);
  return x == null ? null : f(x);
};

/* The sentence of a field: its words, the numeral, its last words; `note` travels with the figure, against the right
   margin of the last line. With no figure there is no sentence to keep: the quantity is named (`noun`), the words
   stand where the numeral would, then the cause. */
export type Sentence =
  | { at: 'nil'; noun: string; words: string; size: number; cause: string }
  | { at: 'figure'; before: string; numeral: string; size: number; after: string; note: string };
export function sentence(o: {
  before: string;
  figure: Figure | null;
  after: string;
  max: number;
  cause: string | null;
  note: string;
  noun: string;
}): Sentence {
  const x = val(o.figure);
  if (x == null) return { at: 'nil', noun: o.noun, words: NIL, size: nilSize(NIL, o.max * 0.54), cause: o.cause ?? '' };
  const numeral = sig(x);
  return { at: 'figure', before: o.before, numeral, size: leadSize(numeral, o.max), after: o.after, note: o.note };
}
