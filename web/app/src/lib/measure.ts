/* The width of a line of type, without the DOM: the same number on the server and in the browser, before and after
   the faces load. It is what Chrome's canvas measureText gives once the faces are in, read from metrics.json: per
   character advance widths and the kerning of every pair, measured at 100 px by metrics.gen.ts (its head says how to
   run it again). measure.test.ts holds it to the canvas within 0.01 px.

   The table is the one table of every engine, so a page drawn on the server is the page hydrated. Another engine sets
   the same face a little apart (Firefox rounds an advance to whole font units: wider, 0.06% at most on the data's
   strings). A size fitted here is then a few hundredths of a px off there, which no one sees; a choice of words or of
   a line break must not flip, so every choice is drawn again with the type set WIDEN wider (`widened`), and the build
   stops if one would change (entry-server.tsx `unstable`). */
import { z } from 'zod/mini';
import raw from './metrics.json';

/* metrics.json: the characters measured, once; for each table their advances in that order, and the pairs that kern
   (two characters a pair, one string) with how much */
const Stored = z.object({
  adv: z.array(z.number()),
  kern: z.object({ pairs: z.string(), by: z.array(z.number()) }),
});
const Metrics = z.object({
  size: z.number(),
  chars: z.string(),
  faces: z.record(
    z.string(),
    z.object({
      family: z.string(),
      stretch: z.string(),
      weights: z.record(z.string(), z.string()),
      tables: z.record(z.string(), Stored),
    }),
  ),
});
type Table = { adv: ReadonlyMap<string, number>; kern: ReadonlyMap<string, number>; widths: Map<string, number> };

const M = Metrics.parse(raw);
const CHARS = [...M.chars];

function tableFrom(name: string, t: z.infer<typeof Stored>): Table {
  const pairs = [...t.kern.pairs];
  if (t.adv.length !== CHARS.length || pairs.length !== 2 * t.kern.by.length)
    throw new Error(`metrics.json: the table ${name} does not match its characters`);
  return {
    adv: new Map(t.adv.map((w, i) => [CHARS[i] ?? '', w])),
    kern: new Map(t.kern.by.map((k, i) => [`${pairs[2 * i]}${pairs[2 * i + 1]}`, k])),
    widths: new Map(),
  };
}
/* every face and weight a card is set in, by "face weight" (a weight drawn as another one shares its table) */
function tablesOf(): ReadonlyMap<string, Table> {
  const out = new Map<string, Table>();
  for (const [face, f] of Object.entries(M.faces)) {
    const built = new Map(Object.entries(f.tables).map(([w, t]) => [w, tableFrom(`${face} ${w}`, t)]));
    for (const [w, drawnAs] of Object.entries(f.weights)) {
      const t = built.get(drawnAs);
      if (!t) throw new Error(`metrics.json: ${face} ${w} is drawn as ${drawnAs}, which it does not hold`);
      out.set(`${face} ${w}`, t);
    }
  }
  return out;
}
const TABLES = tablesOf();

export type Face = 'disp' | 'mono';

/* how much wider than the table a canvas may set a line: Firefox's 0.06%, with room */
export const WIDEN = 1.001;
/* the factor every width is set at: 1, or WIDEN while `widened` draws (the build's check, synchronous) */
let scale = 1;
export function widened<T>(draw: () => T): T {
  const was = scale;
  scale = WIDEN;
  try {
    return draw();
  } finally {
    scale = was;
  }
}

/* a character the table does not hold (none of the data's): half an em, about a digit */
const MISSING = 0.5;

function tableOf(face: Face, weight: number): Table {
  const t = TABLES.get(`${face} ${weight}`);
  if (!t) throw new Error(`no metrics for ${face} ${weight}`);
  return t;
}

/* the width of text set at `size` px, in px */
export function width(text: string, weight = 900, size: number = M.size, face: Face = 'disp'): number {
  const t = tableOf(face, weight);
  let w = t.widths.get(text);
  if (w === undefined) {
    let prev = '';
    w = 0;
    for (const c of text) {
      if (prev) w += t.kern.get(prev + c) ?? 0;
      w += t.adv.get(c) ?? MISSING * M.size;
      prev = c;
    }
    if (t.widths.size >= 1024) t.widths.clear();
    t.widths.set(text, w);
  }
  return (w * size * scale) / M.size;
}

/* the width of text in em of its own size */
export const em = (text: string, weight = 900, face: Face = 'disp'): number =>
  width(text, weight, M.size, face) / M.size;

/* true when every character of text is in the table */
export function known(text: string, weight = 900, face: Face = 'disp'): boolean {
  const t = tableOf(face, weight);
  return [...text].every((c) => t.adv.has(c));
}
