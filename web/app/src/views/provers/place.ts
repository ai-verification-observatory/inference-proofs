/* On two axes: each mark's name (its small card, or a group's line) placed where it lies on nothing, as a pure function
   of a column, the plots' geometry and each name's size. By model the names stand in one column beside the line of the
   marks; on two measures each is tried beside its mark, then moved by steps. A name with no room comes with the
   pointer. Positions are in px from a plot's top left corner, to 0.1 px. */
import type { Column, Frame, Mark } from './plots';

const tenth = (n: number): number => Math.round(n * 10) / 10;

export type Size = { w: number; h: number };
export type Sizes = Readonly<Record<string, Size>>;
export const sameSizes = (a: Sizes, b: Sizes): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k]?.w === b[k]?.w && a[k]?.h === b[k]?.h);
};
export type Line = {
  key: string;
  cls: 'provers-gx' | 'provers-ml' | 'provers-ld';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};
/* where a mark stands, where its name is from it, on which side, and whether its name comes only with the pointer */
export type Spot = { left: number; top: number; tx: number; ty: number; left2: boolean; bare: boolean };
export type Placed = { lineX: number; marks: Readonly<Record<string, Spot>>; lines: Line[] };
type Box = { x: number; y: number; w: number; h: number };

/* the room between a mark and its name */
const offOf = (m: Mark): number => (m.kind === 'group' ? 20 : 16);
/* the rank a name is placed at: groups first; in a crowd, the two ends of the scale next and the others last, with less
   room; else every prover's name together */
function ranks(c: Column): (m: Mark) => 0 | 1 | 2 {
  const byV = c.marks.slice().sort((a, b) => a.v - b.v);
  const ends = new Set([byV[0], byV[byV.length - 1]]);
  return (m) => {
    if (m.kind === 'group') return 0;
    if (c.crowd && !ends.has(m)) return 2;
    return 1;
  };
}
/* the order the names are placed in: by rank, then the larger group first, then passed first, then by position */
function placingOrder(c: Column, rank: (m: Mark) => number): Mark[] {
  const tie = (a: Mark, b: Mark): number => {
    if (a.kind === 'group' && b.kind === 'group') return b.list.length - a.list.length;
    if (a.kind === 'group') return -1;
    if (b.kind === 'group') return 1;
    return Number(b.on.s.passed) - Number(a.on.s.passed) || (a.on.s.position || 1e9) - (b.on.s.position || 1e9);
  };
  return c.marks.slice().sort((a, b) => rank(a) - rank(b) || tie(a, b));
}

/* sizes: each mark's name (its tag), in px, by key */
export function place(c: Column, f: Frame, sizes: Sizes, facet: boolean): Placed {
  const { W } = c;
  const { G, Hh } = f;
  const size = (m: Mark): Size => sizes[m.key] ?? { w: 0, h: 0 };
  const lines: Line[] = c.gx.map((g) => ({ key: `gx ${g.t}`, cls: 'provers-gx', x1: g.x, x2: g.x, y1: 0, y2: Hh }));
  /* a model with no prover: the lines of its panel, nothing on them */
  if (c.none) return { lineX: c.lineX, marks: {}, lines };
  /* by model: the line stands where the longest name still fits at its right, further left than its place when it must */
  let lineX = c.lineX;
  if (!facet && c.marks.length) {
    const need = Math.max(...c.marks.map((m) => offOf(m) + size(m).w));
    lineX = Math.max(G + 14, Math.min(lineX, Math.floor(W - need)));
    lines.push({ key: 'ml', cls: 'provers-ml', x1: lineX, x2: lineX, y1: 0, y2: Hh });
  }
  const xm = (m: Mark): number => (facet ? m.px : lineX);
  const rank = ranks(c);
  const order = placingOrder(c, rank);
  const late = (m: Mark): boolean => rank(m) === 2;
  const out: Record<string, Spot> = {};
  const set = (m: Mark, tx: number, ty: number, left2: boolean, bare: boolean): void => {
    out[m.key] = { left: xm(m), top: m.py, tx: tenth(tx), ty: tenth(ty), left2, bare };
  };
  /* a name with no room left comes with the pointer, at its mark */
  const bare = (m: Mark): void => {
    const { w, h } = size(m);
    const off = offOf(m);
    const left = xm(m) + off + w > W;
    set(m, left ? -off - w : off, -h / 2, left, true);
  };
  if (!facet) {
    /* by model the marks stand on one line: their names stand in one column beside it, each as near its mark as the
       others leave it, a line leading to it when it had to move */
    const top0 = -10;
    const top1 = Hh + 10;
    const gap = 6;
    const chosen: { m: Mark; h: number; top: number }[] = [];
    let need = 0;
    for (const m of order) {
      const { w, h } = size(m);
      const room = (top1 - top0) * (late(m) ? 0.7 : 1);
      if (xm(m) + offOf(m) + w <= W + 2 && need + h <= room) {
        chosen.push({ m, h, top: 0 });
        need += h + gap;
      } else bare(m);
    }
    chosen.sort((a, b) => a.m.py - b.m.py);
    let edge = top0;
    for (const x of chosen) {
      x.top = Math.max(x.m.py - x.h / 2, edge);
      edge = x.top + x.h + gap;
    }
    edge = top1;
    for (const x of chosen.slice().reverse()) {
      x.top = Math.min(x.top, edge - x.h);
      edge = x.top - gap;
    }
    for (const { m, h, top } of chosen) {
      const far = Math.abs(top + h / 2 - m.py) > 5;
      const tx = offOf(m) + (far ? 10 : 0);
      set(m, tx, top - m.py, false, false);
      if (far)
        lines.push({
          key: `ld ${m.key}`,
          cls: 'provers-ld',
          x1: lineX + (m.kind === 'group' ? 12 : 6),
          y1: m.py,
          x2: tenth(lineX + tx - 3),
          y2: tenth(top + h / 2),
        });
    }
    return { lineX, marks: out, lines };
  }
  /* on two measures: each name on its mark to the right, then to the left, then moved by steps on either side, where it
     covers no other name and no other mark */
  const dots = c.marks.map((m) => ({ x: m.px, y: m.py, r: m.kind === 'group' ? 14 : 7 }));
  const boxes: Box[] = [];
  const free = (m: Mark, bx: Box): boolean =>
    bx.x >= G - 2 &&
    bx.x + bx.w <= W + 2 &&
    bx.y >= -8 &&
    bx.y + bx.h <= Hh + 8 &&
    !boxes.some(
      (o) => bx.x < o.x + o.w + 6 && bx.x + bx.w + 6 > o.x && bx.y < o.y + o.h + 3 && bx.y + bx.h + 3 > o.y,
    ) &&
    !dots.some(
      (d) =>
        !(d.x === m.px && d.y === m.py) &&
        d.x > bx.x - d.r &&
        d.x < bx.x + bx.w + d.r &&
        d.y > bx.y - d.r &&
        d.y < bx.y + bx.h + d.r,
    );
  for (const m of order) {
    const { w, h } = size(m);
    const off = offOf(m);
    const steps = late(m) ? [0] : [0, 1, -1, 2, -2, 3, -3, 4, -4];
    const tries = steps.flatMap((k) => [true, false].map((right) => ({ k, right })));
    const box = (t: { k: number; right: boolean }): Box => ({
      x: t.right ? m.px + off : m.px - off - w,
      y: m.py - h / 2 + t.k * 18,
      w,
      h,
    });
    const put = tries.find((t) => free(m, box(t)));
    if (!put) {
      bare(m);
      continue;
    }
    const bx = box(put);
    boxes.push(bx);
    set(m, bx.x - m.px, bx.y - m.py, !put.right, false);
    if (put.k)
      lines.push({
        key: `ld ${m.key}`,
        cls: 'provers-ld',
        x1: m.px,
        y1: m.py,
        x2: tenth(put.right ? bx.x : bx.x + w),
        y2: tenth(bx.y + Math.min(h / 2, 20)),
      });
  }
  return { lineX, marks: out, lines };
}
