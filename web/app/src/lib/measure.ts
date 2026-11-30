/* The width of a line of type, without the DOM: the same number on the server and in the browser, before and after
   the faces load. It is what Chrome's canvas measureText gives once the faces are in (js/card.js measures so), read
   from metrics.json: per character advance widths and the kerning of every pair, measured at 100 px in a real browser
   by metrics.gen.ts (its head says how to run it again). measure.test.ts holds it to the canvas within 0.01 px.

   WebKit's canvas does not kern across a space and Firefox rounds an advance to 1/60 px: their own canvas can differ
   from this table by a few hundredths of a px a word. The table is Chrome's on every engine, so a page drawn on the
   server is the page hydrated. */
import { z } from 'zod/mini';
import raw from './metrics.json';

const Table = z.object({ adv: z.record(z.string(), z.number()), kern: z.record(z.string(), z.number()) });
const Metrics = z.object({
  size: z.number(),
  faces: z.record(
    z.string(),
    z.object({
      family: z.string(),
      stretch: z.string(),
      weights: z.record(z.string(), z.string()),
      tables: z.record(z.string(), Table),
    }),
  ),
});
type Table = z.infer<typeof Table>;

const M = Metrics.parse(raw);

export type Face = 'disp' | 'mono';

/* a character the table does not hold (none of the data's): half an em, the estimate js/card.js used for a digit */
const MISSING = 0.5;

function tableOf(face: Face, weight: number): Table {
  const f = M.faces[face];
  const key = f?.weights[String(weight)];
  const t = key === undefined ? undefined : f?.tables[key];
  if (!t) throw new Error(`no metrics for ${face} ${weight}`);
  return t;
}

/* the width of text set at `size` px, in px */
export function width(text: string, weight = 900, size: number = M.size, face: Face = 'disp'): number {
  const t = tableOf(face, weight);
  const cs = [...text];
  let w = 0;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i] ?? '';
    w += t.adv[c] ?? MISSING * M.size;
    const next = cs[i + 1];
    if (next !== undefined) w += t.kern[c + next] ?? 0;
  }
  return (w * size) / M.size;
}

/* the width of text in em of its own size: js/card.js em(text, weight) once the faces are in */
export const em = (text: string, weight = 900, face: Face = 'disp'): number =>
  width(text, weight, M.size, face) / M.size;

/* true when every character of text is in the table */
export function known(text: string, weight = 900, face: Face = 'disp'): boolean {
  const t = tableOf(face, weight);
  return [...text].every((c) => t.adv[c] !== undefined);
}
