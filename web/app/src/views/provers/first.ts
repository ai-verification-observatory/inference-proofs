/* On two axes, the first drawing: the plots' geometry and the names' sizes for a window of 1440 by 900 px at the
   default text size, from the faces' table (lib/measure.ts). It is what the prerender places and what the page holds
   until the browser has measured its own (./measure.ts). */
import type { Board } from '../../app/board';
import { splitFig } from '../../lib/format';
import { width } from '../../lib/measure';
import type { AxesParams } from './def';
import type { Sizes } from './place';
import { type Column, type Frame, frameOf, type Scales } from './plots';

/* a small card on a plot (card.css, size plate) */
const PLATE = { w: 124, h: 63 };
/* the page column of a 1440 px window, and the gap between two plots */
const PLANE = 1344;
const GAP = 24;

/* a figure as base.css sets it (.fig b, .fig i, .fig i.x) at a size, in px */
function figWidth(text: string, size: number): number {
  const f = splitFig(text);
  const num = width(f.num, 800, size) - 0.004 * size * [...f.num].length;
  if (f.times) return num + 0.06 * size * 0.6 + width('×', 900, size * 0.6);
  if (!f.unit) return num;
  const u = Math.max(12, size * 0.5);
  return num + 0.24 * u + width(f.unit, 700, u) + 0.03 * u * [...f.unit].length;
}

export function firstFrame(b: Board, p: AxesParams, sc: Scales): Frame {
  const n = b.rungs.length;
  const W = (PLANE - (n - 1) * GAP) / n;
  return frameOf(b, p.x, p.y, {
    phone: false,
    plane: PLANE,
    innerHeight: 900,
    label: Math.max(0, ...sc.sy.ticks.map((t) => Math.round(width(t.t, 500, 12, 'mono')))),
    W: b.rungs.map(() => W),
    rem: 1,
  });
}

/* the value beside a card is set smaller when the last plot is under 452 px (provers.css --tv) */
export const smallValues = (f: Frame): boolean => (f.W[f.W.length - 1] ?? 0) / 2 < 226;

export function firstSizes(cols: Column[], f: Frame, facet: boolean): Sizes {
  const tv = smallValues(f) ? 17 : 22;
  const out: Record<string, { w: number; h: number }> = {};
  for (const c of cols)
    for (const m of c.marks) {
      if (m.kind === 'group') out[m.key] = { w: Math.round(width(`${m.list.length} provers`, 700, 17) * 1.15), h: 29 };
      else if (facet) out[m.key] = PLATE;
      else out[m.key] = { w: Math.round(PLATE.w + 10 + figWidth(m.text[0] ?? '', tv)), h: PLATE.h };
    }
  return out;
}
