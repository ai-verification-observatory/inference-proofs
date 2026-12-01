/* On two axes: the drawing of the plots (js/provers.js `axes` draw()), as pure functions of the board, the two
   measures and what was measured on the page (the width of the plane and of each plot, the window's height, the width
   of the labels of the scale, the size of each mark's name). One column a model; a prover is a mark at its value, with
   its small card; provers that stand on each other are one mark that says how many it is. */
import type { Board, BoardSystem } from '../../app/board';
import { standing, type World } from '../../card';
import type { Rung } from '../../data/ip';
import type { Measure, YMeasure } from './def';
import { clamp, MEAS, type MeasureDef, type Scale, SIZE_NAME, scaleOf, short } from './model';

export const PAD = 30;

/* what is measured on the page */
export type Frame = {
  /* plots one under the other (a phone, or a column under 300 px) */
  ph: boolean;
  /* the height of a plot */
  Hh: number;
  /* the column of the scale's labels, at the left of each plot */
  G: number;
  /* the width of each plot */
  W: number[];
  /* the reader's text size, in rem of 16 px */
  rem: number;
};

export const nameOf = (k: Measure): string => (k === 'size' ? SIZE_NAME : MEAS[k].name);

/* the frame from the page's measures: the plane's width, the window's height, the widest label of the scale */
export function frameOf(o: {
  b: Board;
  x: Measure;
  y: YMeasure;
  phone: boolean;
  plane: number;
  innerHeight: number;
  label: number;
  W: number[];
  rem: number;
}): Frame {
  const facet = o.x !== 'size';
  const mY = MEAS[o.y];
  const n = o.b.rungs.length;
  const ph = o.phone || (o.plane - (n - 1) * 24) / n < 300;
  const most = Math.max(
    1,
    ...o.b.rungs.map(
      (r) =>
        r.systems.filter((s) => mY.get(s) != null && (!facet || (o.x !== 'size' && MEAS[o.x].get(s) != null))).length,
    ),
  );
  const Hh = ph ? clamp(260, 80 + Math.min(most, 8) * 88, 640) : clamp(320, o.innerHeight - (facet ? 468 : 432), 660);
  const G = Math.max(ph ? 62 : 68, Math.ceil(Math.max(0, o.label)) + (ph ? 8 : 12));
  return { ph, Hh, G, W: o.W, rem: o.rem };
}

export type Scales = { sy: Scale; sx: Scale | null; mY: MeasureDef; mX: MeasureDef | null; facet: boolean };
export function scales(b: Board, x: Measure, y: YMeasure): Scales {
  const mY = MEAS[y];
  const facet = x !== 'size';
  const mX = x === 'size' ? null : MEAS[x];
  const vals = (m: MeasureDef): number[] => b.systems.map(m.get).filter((v): v is number => v != null);
  return { sy: scaleOf(mY, vals(mY)), sx: mX ? scaleOf(mX, vals(mX), true) : null, mY, mX, facet };
}
export const yAt = (f: Frame, at: number): number => PAD + (1 - at) * (f.Hh - PAD);

/* ---------- the marks of a column ---------- */
type On = { s: BoardSystem; x: number; y: number; px: number; py: number };
export type Guide = { px: number; py: number; xt: string; yt: string };
export type Mark = {
  /* the mark's key: its prover, or the first of its group */
  key: string;
  px: number;
  py: number;
  /* one prover */
  one: On | null;
  /* several at one place, passed first */
  group: On[] | null;
  v: number;
  label: string;
  /* the value printed beside the card (by model), or the span of a group's values */
  text: string[];
  passed: 'all' | 'some' | 'none';
  guide: Guide;
};
export type Column = {
  r: Rung;
  W: number;
  lineX: number;
  /* the values of the scale across, and the lines of the panel */
  xts: { x: string; t: string; cls: string }[];
  gx: string[];
  marks: Mark[];
  crowd: boolean;
  /* the provers with a value missing, by what is missing */
  out: { k: string; list: BoardSystem[] }[];
  void: boolean;
  none: boolean;
};

export function column(b: Board, w: World, r: Rung, i: number, f: Frame, sc: Scales): Column {
  const { sy, sx, mY, mX, facet } = sc;
  const W = f.W[i] ?? f.W[0] ?? 0;
  const G = f.G;
  /* by model, the marks stand on one line: in the middle when small cards fit on both sides of it, else to the left */
  const lineX = Math.round(f.ph ? G + 14 : W >= G + 440 ? G + 220 : G + (W - G) * 0.4);
  const xOf = (v: number): number => (facet && sx ? G + sx.pos(v) * (W - G) : lineX);
  const yOf = (v: number): number => yAt(f, sy.pos(v));
  const xts: Column['xts'] = [];
  const gx: string[] = [];
  /* across a panel the scale runs from its left edge to its right edge: the first value starts at one, the last ends at
     the other, and a value between them is printed where it touches neither its neighbour nor the last */
  if (facet && sx) {
    const last = sx.ticks.length - 1;
    const wide = (s: string): number => s.length * 7.4 * f.rem + 14;
    let free = -1e9;
    sx.ticks.forEach((t, ti) => {
      const x = G + t.at * (W - G);
      const wd = wide(t.t);
      const from = ti === 0 ? x : ti === last ? x - wd : x - wd / 2;
      gx.push(x.toFixed(1));
      const lt = sx.ticks[last];
      if (ti !== last && (from < free || from + wd > W - wide(lt ? lt.t : ''))) return;
      free = from + wd;
      xts.push({ x: x.toFixed(1), t: t.t, cls: ti === last ? 'is-end' : ti ? '' : 'is-start' });
    });
  }
  const sys = r.systems.map((s) => b.system(s.id)).filter((s): s is BoardSystem => !!s);
  const base = { r, W, lineX, xts, gx, crowd: false };
  if (!sys.length) return { ...base, marks: [], out: [], void: true, none: true };
  const on: On[] = [];
  const out: { s: BoardSystem; x: number | null; y: number | null }[] = [];
  for (const s of sys) {
    const y = mY.get(s);
    const x = facet && mX ? mX.get(s) : 0;
    if (y == null || x == null) out.push({ s, x, y });
    else on.push({ s, x, y, px: xOf(x), py: yOf(y) });
  }
  /* marks that stand on each other are one mark that says how many it is; in a column of more than twelve, so are marks
     within 10 px */
  const crowd = on.length > 12;
  const near = crowd ? 10 : 2.5;
  const groups: { px: number; py: number; list: On[] }[] = [];
  on.slice()
    .sort((a, c) => a.py - c.py || a.px - c.px)
    .forEach((m) => {
      const g = groups.find((g) => Math.abs(g.py - m.py) <= near && Math.abs(g.px - m.px) <= near);
      if (g) g.list.push(m);
      else groups.push({ px: m.px, py: m.py, list: [m] });
    });
  for (let again = crowd; again; ) {
    again = false;
    for (let i2 = 0; i2 < groups.length && !again; i2++)
      for (let j = i2 + 1; j < groups.length && !again; j++) {
        const a = groups[i2];
        const c = groups[j];
        if (!a || !c || (a.list.length < 2 && c.list.length < 2)) continue;
        const reach = (a.list.length > 1 ? 11 : 5) + (c.list.length > 1 ? 11 : 5) + 2;
        const mid = (g: typeof a): number => g.list.reduce((s, m) => s + m.py, 0) / g.list.length;
        const midx = (g: typeof a): number => g.list.reduce((s, m) => s + m.px, 0) / g.list.length;
        if (Math.abs(mid(a) - mid(c)) < reach && Math.abs(midx(a) - midx(c)) < reach) {
          a.list.push(...c.list);
          groups.splice(j, 1);
          again = true;
        }
      }
  }
  const model = short(r.model);
  const marks: Mark[] = groups.map((g) => {
    if (g.list.length === 1 && g.list[0]) {
      const m = g.list[0];
      const s = m.s;
      const st = standing(w, s);
      const text = mY.fmt(m.y);
      return {
        key: s.id,
        px: m.px,
        py: m.py,
        one: m,
        group: null,
        v: m.y,
        label: `${s.name} on ${model}, ${st.word}. ${mY.name}: ${text}${facet && mX ? `. ${mX.name}: ${mX.fmt(m.x)}` : ''}`,
        text: [text],
        passed: s.passed ? 'all' : 'none',
        guide: { px: m.px, py: m.py, xt: facet && mX ? mX.fmt(m.x) : '', yt: text },
      };
    }
    /* several provers at one place: a square with their number, one line in place of their names, and their small cards
       one gesture down */
    const list = g.list
      .slice()
      .sort((a, c) => Number(c.s.passed) - Number(a.s.passed) || (a.s.position || 1e9) - (c.s.position || 1e9));
    const k = list.length;
    const passed = list.filter((m) => m.s.passed).length;
    const px = list.reduce((a, m) => a + m.px, 0) / k;
    const py = list.reduce((a, m) => a + m.py, 0) / k;
    const span = (fm: (v: number) => string, get: (m: On) => number): string[] => {
      const vs = list.map(get);
      const a = fm(Math.min(...vs));
      const c = fm(Math.max(...vs));
      return a === c ? [a] : [a, c];
    };
    const ys = span(mY.fmt, (m) => m.y);
    const xs = facet && mX ? span(mX.fmt, (m) => m.x) : [];
    const said = `${k} provers`;
    return {
      key: list[0]?.s.id ?? '',
      px,
      py,
      one: null,
      group: list,
      v: Math.min(...list.map((m) => m.y)),
      label: `${said} on ${model}${passed === k ? ', Passed' : passed ? `, ${passed} Passed` : ', Not passed yet'}. ${mY.name}: ${ys.join(' to ')}${facet && mX ? `. ${mX.name}: ${xs.join(' to ')}` : ''}`,
      text: ys,
      passed: passed === k ? 'all' : passed ? 'some' : 'none',
      guide: { px, py, xt: xs.join(' to '), yt: ys.join(' to ') },
    };
  });
  const outs = new Map<string, BoardSystem[]>();
  for (const o of out) {
    const k = [o.x == null && facet && mX ? mX.name : '', o.y == null ? mY.name : ''].filter(Boolean).join(' and ');
    const l = outs.get(k);
    if (l) l.push(o.s);
    else outs.set(k, [o.s]);
  }
  return {
    ...base,
    crowd,
    marks,
    out: [...outs].map(([k, list]) => ({ k, list })),
    void: !on.length,
    none: false,
  };
}

/* ---------- the names: each mark's card placed where it lies on nothing ---------- */
export type Line = { cls: string; x1: string; y1: string; x2: string; y2: string };
export type Placed = {
  lineX: number;
  /* by key: where the mark stands, where its name is, whether its name comes only with the pointer */
  marks: Record<string, { left: string; top: string; tx: string; ty: string; left2: boolean; bare: boolean }>;
  lines: Line[];
};
/* sizes: each mark's name (its tag), in px, by key */
export function place(c: Column, f: Frame, facet: boolean, sizes: Record<string, { w: number; h: number }>): Placed {
  const { W, crowd } = c;
  const G = f.G;
  const Hh = f.Hh;
  const size = (m: Mark): { w: number; h: number } => sizes[m.key] ?? { w: 0, h: 0 };
  let lineX = c.lineX;
  const px = new Map<Mark, number>(c.marks.map((m) => [m, m.px]));
  const pos = new Map<Mark, { left: string; top: string }>(
    c.marks.map((m) => [m, { left: m.px.toFixed(1), top: m.py.toFixed(1) }]),
  );
  const lines: Line[] = c.gx.map((x) => ({ cls: 'provers-gx', x1: x, x2: x, y1: '0', y2: String(Hh) }));
  /* a model with no prover: the lines of its panel, nothing on them */
  if (c.none) return { lineX, marks: {}, lines };
  /* by model: the line stands where the longest name still fits at its right, further left than its place when it must */
  if (!facet && c.marks.length) {
    const need = Math.max(...c.marks.map((m) => (m.group ? 20 : 16) + size(m).w));
    const fit = Math.max(G + 14, Math.min(lineX, Math.floor(W - need)));
    if (fit !== lineX) {
      lineX = fit;
      for (const m of c.marks) {
        px.set(m, fit);
        const p = pos.get(m);
        if (p) p.left = String(fit);
      }
    }
  }
  if (!facet) lines.push({ cls: 'provers-ml', x1: String(lineX), x2: String(lineX), y1: '0', y2: String(Hh) });
  const xm = (m: Mark): number => px.get(m) ?? m.px;
  const byV = c.marks.slice().sort((a, b) => a.v - b.v);
  const ends = new Set([byV[0], byV[byV.length - 1]]);
  const rank = (m: Mark): number => (m.group ? 0 : crowd ? (ends.has(m) ? 1 : 2) : 1);
  const order = c.marks
    .slice()
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Number(!!b.group) - Number(!!a.group) ||
        (a.group && b.group
          ? b.group.length - a.group.length
          : Number(b.one?.s.passed) - Number(a.one?.s.passed) ||
            (a.one?.s.position || 1e9) - (b.one?.s.position || 1e9)),
    );
  const dots = c.marks.map((m) => ({ x: xm(m), y: m.py, r: m.group ? 14 : 7 }));
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const out: Placed['marks'] = {};
  const set = (m: Mark, tx: string, ty: string, left2: boolean, bare: boolean): void => {
    const p = pos.get(m);
    out[m.key] = { left: p?.left ?? '0', top: p?.top ?? '0', tx, ty, left2, bare };
  };
  const bare = (m: Mark): void => {
    const { w, h } = size(m);
    const off = m.group ? 20 : 16;
    const left = xm(m) + off + w > W;
    set(m, String(left ? -off - w : off), String(-h / 2), left, true);
  };
  if (!facet) {
    /* by model the marks stand on one line: their names stand in one column beside it, each as near its mark as the
       others leave it, a line leading to it when it had to move; a name with no room left comes with the pointer */
    const top0 = -10;
    const top1 = Hh + 10;
    const gap = 6;
    const chosen: { m: Mark; w: number; h: number; top: number }[] = [];
    let need = 0;
    for (const m of order) {
      const { w, h } = size(m);
      const room = (top1 - top0) * (crowd && rank(m) === 2 ? 0.7 : 1);
      if (xm(m) + (m.group ? 20 : 16) + w <= W + 2 && need + h <= room) {
        chosen.push({ m, w, h, top: 0 });
        need += h + gap;
      } else bare(m);
    }
    chosen.sort((a, b) => a.m.py - b.m.py);
    let edge = top0;
    for (const c2 of chosen) {
      c2.top = Math.max(c2.m.py - c2.h / 2, edge);
      edge = c2.top + c2.h + gap;
    }
    edge = top1;
    for (let i = chosen.length - 1; i >= 0; i--) {
      const c2 = chosen[i];
      if (!c2) continue;
      c2.top = Math.min(c2.top, edge - c2.h);
      edge = c2.top - gap;
    }
    for (const { m, h, top } of chosen) {
      const off = m.group ? 20 : 16;
      const dy = top + h / 2 - m.py;
      const far = Math.abs(dy) > 5;
      const mx = xm(m);
      const x = mx + off + (far ? 10 : 0);
      set(m, (x - mx).toFixed(1), (top - m.py).toFixed(1), false, false);
      if (far)
        lines.push({
          cls: 'provers-ld',
          x1: (mx + (m.group ? 12 : 6)).toFixed(1),
          y1: m.py.toFixed(1),
          x2: (x - 3).toFixed(1),
          y2: (top + h / 2).toFixed(1),
        });
    }
  } else
    for (const m of order) {
      const { w, h } = size(m);
      const step = 18;
      const off = m.group ? 20 : 16;
      const steps = crowd && rank(m) === 2 ? [0] : [0, 1, -1, 2, -2, 3, -3, 4, -4];
      const mx = xm(m);
      let put: { x: number; y: number; w: number; h: number; k: number; sideR: boolean } | null = null;
      /* on its mark to the right, then to the left, then moved by steps on either side */
      for (const k of steps) {
        for (const sideR of [true, false]) {
          const bx0 = sideR ? mx + off : mx - off - w;
          const by0 = m.py - h / 2 + k * step;
          if (bx0 < G - 2 || bx0 + w > W + 2 || by0 < -8 || by0 + h > Hh + 8) continue;
          if (boxes.some((b) => bx0 < b.x + b.w + 6 && bx0 + w + 6 > b.x && by0 < b.y + b.h + 3 && by0 + h + 3 > b.y))
            continue;
          if (
            dots.some(
              (d) =>
                !(d.x === mx && d.y === m.py) &&
                d.x > bx0 - d.r &&
                d.x < bx0 + w + d.r &&
                d.y > by0 - d.r &&
                d.y < by0 + h + d.r,
            )
          )
            continue;
          put = { x: bx0, y: by0, w, h, k, sideR };
          break;
        }
        if (put) break;
      }
      if (!put) {
        bare(m);
        continue;
      }
      boxes.push(put);
      set(m, (put.x - mx).toFixed(1), (put.y - m.py).toFixed(1), !put.sideR, false);
      if (put.k)
        lines.push({
          cls: 'provers-ld',
          x1: mx.toFixed(1),
          y1: m.py.toFixed(1),
          x2: (put.sideR ? put.x : put.x + w).toFixed(1),
          y2: (put.y + Math.min(h / 2, 20)).toFixed(1),
        });
    }
  return { lineX, marks: out, lines };
}
