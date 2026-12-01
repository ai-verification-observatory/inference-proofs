/* How each engine's canvas sets a line of a face, from one table of the face measured at 100 px (metrics.json): its
   advances, the kerning of its pairs, and what a substitution does to a pair (ff is set as one narrower glyph).

   The three engines set the same face from the same font data and differ in two ways only:
   - Blink and Gecko shape a line word by word, a space with the word after it: a character before a space is not
     kerned with it. WebKit shapes the line whole and kerns that pair as the font says ("T ", "f ").
   - Gecko rounds the advance of a glyph of a variable face to whole units of the font, and its kerning to Gecko's
     layout unit, 1/60 px. Blink and WebKit keep the fractions.
   metrics.gen.ts holds each engine's canvas to this on every pair and on the data's real strings. */
import type { Engine } from './engine.ts';

export type Table = {
  /* the advance of a character alone, px at 100 px */
  adv: Readonly<Record<string, number>>;
  /* the kerning of a pair */
  kern: Readonly<Record<string, number>>;
  /* the change a substitution makes to a pair's width, set on its first glyph */
  sub: Readonly<Record<string, number>>;
};

/* the size the table is measured at, px */
export const TABLE_SIZE = 100;
/* a character the table does not hold (none of the data's): half an em, the estimate js/card.js used for a digit */
const MISSING = 0.5 * TABLE_SIZE;
/* Gecko's layout unit: 60 to the px */
const APP = 60;

/* the width in px of text set at `size` px by the engine's canvas, from the table of its face and weight; `upm` is the
   face's units per em */
export function setWidth(t: Table, upm: number, text: string, size: number, engine: Engine): number {
  const k = size / TABLE_SIZE;
  const cs = [...text];
  let w = 0;
  if (engine === 'gecko') {
    const unit = size / upm;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i] ?? '';
      const next = cs[i + 1];
      const pair = next === undefined || next === ' ' ? null : c + next;
      const adv = ((t.adv[c] ?? MISSING) + (pair ? (t.sub[pair] ?? 0) : 0)) * k;
      w += Math.round(adv / unit) * unit;
      if (pair) w += Math.round((t.kern[pair] ?? 0) * k * APP) / APP;
    }
    return w;
  }
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i] ?? '';
    w += t.adv[c] ?? MISSING;
    const next = cs[i + 1];
    if (next === undefined || (engine === 'blink' && next === ' ')) continue;
    w += (t.kern[c + next] ?? 0) + (t.sub[c + next] ?? 0);
  }
  return w * k;
}

/* how far a canvas may be from the table on a line: 0.01 px, or on a long line what its sum of the advances in single
   precision can drift, 2^-24 of the width for each character (WebKit's long lines of the mono, 0.02 px in 19,000) */
export const tolerance = (text: string, width: number): number => Math.max(0.01, [...text].length * 2 ** -24 * width);
