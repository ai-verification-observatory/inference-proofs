/* The width of a line of type, without the DOM: the same number on the server and in the browser, before and after
   the faces load. It is what a browser's canvas measureText gives once the faces are in (js/card.js measured so, in
   the browser it ran in), worked out from metrics.json, one table of the faces measured at 100 px by metrics.gen.ts
   (its head says how to run it again), as each engine's canvas sets it (./canvas.ts). measure.test.ts holds each
   engine's width to what its canvas gave for the data's real strings (metrics.check.json), within 0.01 px.

   A size fitted from a width is worked out once for each engine (perEngine): a page carries the three and the engine
   that draws it takes its own (lib/vars.ts, lib/engine.ts). A choice made from a width (where a line breaks, which
   form of words fits) is the same for the three engines, or the build says which card sets them apart (agreed). */
import { z } from 'zod/mini';
import { setWidth, TABLE_SIZE } from './canvas';
import { ENGINES, type Engine, type PerEngine } from './engine';
import raw from './metrics.json';

const Table = z.object({
  adv: z.record(z.string(), z.number()),
  kern: z.record(z.string(), z.number()),
  sub: z.record(z.string(), z.number()),
});
const Metrics = z.object({
  size: z.literal(TABLE_SIZE),
  faces: z.record(
    z.string(),
    z.object({
      family: z.string(),
      stretch: z.string(),
      upm: z.number(),
      weights: z.record(z.string(), z.string()),
      tables: z.record(z.string(), Table),
    }),
  ),
});
type Table = z.infer<typeof Table>;

const M = Metrics.parse(raw);

export type Face = 'disp' | 'mono';
export { type Engine, mapEngines, type PerEngine } from './engine';

function tableOf(face: Face, weight: number): { t: Table; upm: number } {
  const f = M.faces[face];
  const key = f?.weights[String(weight)];
  const t = key === undefined ? undefined : f?.tables[key];
  if (!f || !t) throw new Error(`no metrics for ${face} ${weight}`);
  return { t, upm: f.upm };
}

/* the width of text set at `size` px, in px, as the engine's canvas gives it (Blink's unless named) */
export function width(
  text: string,
  weight = 900,
  size: number = TABLE_SIZE,
  face: Face = 'disp',
  engine: Engine = 'blink',
): number {
  const { t, upm } = tableOf(face, weight);
  return setWidth(t, upm, text, size, engine);
}

/* a line of the display face, its width in em of its own size, as js/card.js measured it (em(text, weight), at
   100 px, once the faces are in) */
export type Em = (text: string, weight?: number) => number;
const emIn =
  (engine: Engine): Em =>
  (text, weight = 900) =>
    width(text, weight, TABLE_SIZE, 'disp', engine) / TABLE_SIZE;
export const ems: Readonly<Record<Engine, Em>> = { blink: emIn('blink'), webkit: emIn('webkit'), gecko: emIn('gecko') };

/* a value worked out with each engine's measure */
export function perEngine<T>(f: (em: Em, engine: Engine) => T): PerEngine<T> {
  return { blink: f(ems.blink, 'blink'), webkit: f(ems.webkit, 'webkit'), gecko: f(ems.gecko, 'gecko') };
}

/* A choice the engines must make alike: a page can carry a size for each engine, not a line break or a form of words
   for each. The choice is Blink's; when an engine would choose otherwise, the check listening is told (the build and
   the unit tests listen while they draw every card: lib/fit.test, vite/prerender.ts). */
let listener: ((what: string) => void) | null = null;
const json = (x: unknown): string => JSON.stringify(x);
export function agreed<T>(v: PerEngine<T>, what: string): T {
  if (listener) {
    const b = json(v.blink);
    const off = ENGINES.filter((e) => json(v[e]) !== b);
    if (off.length) listener(`${what}: ${ENGINES.map((e) => `${e} ${json(v[e])}`).join(', ')}`);
  }
  return v.blink;
}
/* runs draw with a listener: the choices the engines would make apart, one line each */
export function disagreements(draw: () => void): string[] {
  const out: string[] = [];
  const was = listener;
  listener = (what) => out.push(what);
  try {
    draw();
  } finally {
    listener = was;
  }
  return out;
}

/* true when every character of text is in the table */
export function known(text: string, weight = 900, face: Face = 'disp'): boolean {
  const { t } = tableOf(face, weight);
  return [...text].every((c) => t.adv[c] !== undefined);
}
