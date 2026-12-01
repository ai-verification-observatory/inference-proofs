/* The drawing of one request (js/learn.js buildDraw, applyDraw, layHub), laid out without the DOM: every choice is
   taken from the width of the drawing's own box and the widths of its labels, read from the faces' tables
   (lib/measure.ts), so the server and the browser lay it out alike. What learn.js measured on the page (the foot of
   the labels, the boxes of the times under the parts, the top of the captions) is computed from the style sheet's
   sizes (css/learn.css), in px of the reader's rem.

   The width of the box and the height of the window are the browser's (Env): the server lays the drawing out for a
   window of 1440 by 900 (SERVER_ENV); the view measures its box in a layout effect and lays it out again when it
   differs. */
import { width } from '../../lib/measure';
import { ALLP, type Ctx, type It, type Span, type Step } from './steps';

/* the window as the drawing reads it */
export type Env = {
  /* the width of the reading column, px (main.clientWidth) */
  W: number;
  /* the window's height */
  vh: number;
  /* px of 1rem */
  R: number;
  /* the one-column form of css/learn.css: (max-width:1099px),(max-height:649px) */
  one: boolean;
  /* (max-width:760px): the labels are tracked .04em */
  phone: boolean;
  /* --learn-fig, --bar-h, --learn-foot in px; the drawing's margin-top as the style sheet gives it */
  figs: number;
  barH: number;
  foot: number;
  room: number;
};
/* a window of 1440 by 900: two columns, a reading column of 896 px */
export const SERVER_ENV: Env = {
  W: 896,
  vh: 900,
  R: 16,
  one: false,
  phone: false,
  figs: 112,
  barH: 56,
  foot: 0,
  room: 46,
};

export type Box = { x: number; y: number; w: number; h: number };
export type Geo = {
  W: number;
  bh: number;
  small: boolean;
  rows: 1 | 2;
  it: Record<It, Box>;
  tok: { prompt: Box[]; reply: Box[] };
  /* the token bars by line, as rects of the drawing */
  lines: { prompt: Box[][]; reply: Box[][] };
  /* the model's name on its box: its size, or null when it does not fit (the label Model stands under the box) */
  nameFs: number | null;
  tight: boolean;
  /* the unlit model is named under its outline */
  named: boolean;
  /* a count stands under its label */
  under: boolean;
  R: number;
  phone: boolean;
};

/* ---------------- the measures of the style sheet, in px ---------------- */
const MS = (R: number): number => 0.75 * R; /* --m-s */
const LH = (R: number): number => R; /* --lh-s */
const mono = (t: string, weight: number, px: number, track: number): number =>
  width(t, weight, px, 'mono') + track * px * [...t].length;
/* a label of the drawing (.learn-lab: 500 --m-s mono, upper case, tracked .07em, .04em on a phone) */
const labW = (t: string, R: number, phone: boolean): number => mono(t.toUpperCase(), 500, MS(R), phone ? 0.04 : 0.07);
/* the count beside a label (.learn-lab small: tracked .02em, as written) */
const subW = (t: string, R: number): number => mono(t, 500, MS(R), 0.02);

/* ---------------- the drawing's height: room for the figure and its sentence on the first screen ---------------- */
export function drawHeight(e: Env, hub: boolean): { W: number; bh: number } {
  const W = Math.max(200, Math.min(1240, Math.floor(e.W)));
  const avail = e.vh - e.barH - e.foot;
  const bh = e.one
    ? Math.max(64, Math.round(Math.min(W * 0.26, hub ? 200 : avail - (e.figs * 1.1 + 300))))
    : hub
      ? Math.max(96, Math.round(Math.min(W * 0.2, avail - 640)))
      : Math.max(104, Math.round(Math.min(W * 0.27, avail - 120 - (e.figs * 1.1 + 412))));
  return { W, bh };
}

/* ---------------- n token bars set as lines of text: the widths are arbitrary, the count is exact ---------------- */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Tok = { x: number; w: number; y: number; h: number; line: number };
export function tokenLines(n: number, W: number, H: number, seed: number): { lines: number; rects: Tok[] } {
  const rand = rng(seed);
  const lens = [1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7];
  const toks: number[] = [];
  for (let i = 0; i < n; i++) toks.push(lens[Math.floor(rand() * lens.length)] ?? 1);
  const minPitch = H >= 250 ? 8 : H >= 190 ? 6 : H >= 150 ? 5 : H >= 118 ? 4 : H >= 90 ? 3 : 2;
  let capU = 40;
  let lay: { u: number; len: number; line: number }[] = [];
  let count = 1;
  for (; capU < 140; capU += 2) {
    let line = 0;
    let cur = 0;
    lay = [];
    toks.forEach((len, i) => {
      if (cur + len > capU || (i > 0 && i % 97 === 0)) {
        line++;
        cur = 0;
      }
      lay.push({ u: cur, len, line });
      cur += len + 1;
    });
    count = line + 1;
    if ((line + 1) * minPitch <= H) break;
  }
  const unit = W / capU;
  const pitch = Math.max(minPitch, Math.floor(H / count));
  const bh = pitch >= 8 ? 3 : pitch >= 5 ? 2 : 1;
  return {
    lines: count,
    rects: lay.map((t) => ({
      x: Math.round(t.u * unit),
      w: Math.max(1, Math.round(t.len * unit)),
      y: t.line * pitch,
      h: bh,
      line: t.line,
    })),
  };
}

/* ---------------- the model's name, set to its box: two lines at most, never broken inside a word ---------------- */
const nameW = (t: string, fs: number): number => width(t, 900, fs, 'disp') + 0.005 * fs * [...t].length;
export function fitName(name: string, iw: number, ih: number, start: number): number | null {
  const ws = name.toUpperCase().split(' ').filter(Boolean);
  for (let fs = start; fs >= 13; fs--) {
    let lines = 0;
    let cur = '';
    let widest = 0;
    for (const w of ws) {
      widest = Math.max(widest, nameW(w, fs));
      const cand = cur ? `${cur} ${w}` : w;
      if (!cur || nameW(cand, fs) <= iw + 0.01) cur = cand;
      else {
        lines++;
        cur = w;
      }
    }
    if (cur) lines++;
    const h = Math.round(lines * 0.94 * fs);
    if (Math.round(widest) <= Math.ceil(iw) && h <= Math.min(ih, fs * 2) + 1) return fs;
  }
  return null;
}

/* ---------------- the parts of the drawing, laid out from the width of its box ---------------- */
export function geometry(e: Env, hub: boolean, c: Ctx, NP: number, NR: number): Geo {
  const { W, bh } = drawHeight(e, hub);
  const R = e.R;
  const small = W < 420;
  const LG = 6;
  const MIN = 84;
  const wd = (t: string): number => Math.ceil(labW(t, R, e.phone));
  const LW = {
    once: Math.max(wd('One-time'), wd('work')),
    prompt: wd('Prompt'),
    model: wd('Model'),
    reply: wd('Reply'),
    proof: wd('Proof'),
    verifier: wd('Verifier'),
    sub: Math.max(Math.ceil(subW(`${NP} tokens`, R)), Math.ceil(subW(`${NR} tokens`, R))),
  };
  const sg = Math.max(5, Math.round(W * 0.02));
  const once = Math.round((small ? 0.078 : 0.095) * W);
  let pf = Math.round((small ? 0.117 : 0.08) * W);
  let vf = Math.round((small ? 0.162 : 0.08) * W);
  let xs: { prompt: number; model: number; reply: number; proof: number };
  let ws: { prompt: number; model: number; reply: number };
  let rows: 1 | 2 = 1;
  /* 1. room for all: three equal blocks and five equal gaps, as far apart as the labels under them ask */
  const gmin = Math.max(sg, LW.once + LG - once, LW.verifier + LG + LW.proof - vf - pf);
  const blk = Math.floor(Math.min(0.19 * W, (W - once - pf - vf - 5 * gmin) / 3));
  if (!small && blk >= MIN) {
    const gap = (W - once - 3 * blk - pf - vf) / 5;
    xs = {
      prompt: once + gap,
      model: once + blk + 2 * gap,
      reply: once + 2 * blk + 3 * gap,
      proof: once + 3 * blk + 4 * gap,
    };
    ws = { prompt: blk, model: blk, reply: blk };
  } else {
    /* 2. the model keeps 84 px and the two texts give up width; 3. where their labels would then meet, every other
       label stands a line lower (prompt, reply, verifier above; one-time work, model, proof below) */
    const lay = (two: boolean) => {
      const x0 = two ? once + sg : Math.max(once + sg, LW.once + LG);
      const xp = two ? W - vf - sg - pf : Math.min(W - vf - sg - pf, W - LW.verifier - LG - LW.proof);
      return { x0, xp, p: (xp - x0 - MIN - 3 * sg) / 2 };
    };
    let g = lay(false);
    if (g.p + sg < Math.max(LW.prompt, LW.reply) + LG || g.p < 40) {
      g = lay(true);
      rows = 2;
      /* on two lines the model's label stands beside the first tile's, 12 px clear of it: on the narrowest drawing
         the proof and the verifier give the two texts the width that asks */
      const d = Math.min(8, Math.ceil(LW.once + 12 - sg - g.x0 - g.p));
      if (d > 0) {
        pf -= d;
        vf -= d;
        g = lay(true);
      }
    }
    xs = { prompt: g.x0, model: g.x0 + g.p + sg, reply: g.x0 + g.p + MIN + 2 * sg, proof: g.xp };
    ws = { prompt: g.p, model: MIN, reply: g.p };
  }
  const box = (x: number, w0: number, h0: number): Box => {
    const w = Math.max(1, Math.round(w0));
    const h = Math.round(Math.min(bh, h0));
    return { x: Math.round(x), w, h, y: Math.round((bh - h) / 2) };
  };
  const it: Record<It, Box> = {
    once: box(0, once, once),
    prompt: box(xs.prompt, ws.prompt, bh),
    model: box(xs.model, ws.model, bh),
    reply: box(xs.reply, ws.reply, bh),
    proof: box(xs.proof, pf, pf * 1.25),
    verifier: box(W - vf, vf, vf),
  };
  const bars = (id: 'prompt' | 'reply', seed: number): { flat: Box[]; byLine: Box[][] } => {
    const g = it[id];
    const t = tokenLines(id === 'prompt' ? NP : NR, g.w, g.h, seed);
    const byLine: Box[][] = Array.from({ length: t.lines }, () => []);
    const flat = t.rects.map((q) => {
      const b = { x: g.x + q.x, y: g.y + q.y, w: q.w, h: q.h };
      byLine[q.line]?.push(b);
      return b;
    });
    return { flat, byLine };
  };
  const pr = bars('prompt', 11);
  const rp = bars('reply', 29);
  /* a count stands beside its label where the next label leaves it room, else under it */
  const under =
    rows === 2 ||
    it.prompt.x + LW.prompt + 8 + LW.sub + LG > it.model.x ||
    it.reply.x + LW.reply + 8 + LW.sub + LG > it.proof.x;
  /* the model's name is set to its box: on two lines at most and never broken inside a word, or it is not printed */
  const M = it.model;
  const tight = M.w < 110;
  const pad = tight ? 5 : 12;
  const nameFs = fitName(c.model, M.w - 2 * pad, M.h - 2 * pad, Math.max(15, Math.min(30, Math.round(M.w / 6.6))));
  /* the unlit model is named under its outline, where there is room for the name */
  const named = Math.round(labW(c.model, R, e.phone)) <= (rows === 2 ? it.proof.x : it.reply.x) - M.x - LG;
  return {
    W,
    bh,
    small,
    rows,
    it,
    tok: { prompt: pr.flat, reply: rp.flat },
    lines: { prompt: pr.byLine, reply: rp.byLine },
    nameFs,
    tight,
    named,
    under,
    R,
    phone: e.phone,
  };
}

/* ---------------- the labels: which are low, their foot ---------------- */
export const labTop = (g: Geo): number => g.bh + (g.small ? 10 : 16);
const LOW: Readonly<Record<string, boolean>> = { once: true, model: true, proof: true };
export const isLow = (g: Geo, id: It): boolean => g.rows === 2 && !!LOW[id];
/* the state of the labels for a step (or the hub): lit, off, with their counts */
export type Light = { lit: readonly It[]; off: boolean; subs: boolean };
export function lightOf(g: Geo, st: Step | null): Light {
  return {
    lit: st ? st.lit : ALLP,
    off: !!st && st.labels === false,
    subs: !st || (!!st.subs && g.rows === 1),
  };
}
/* the foot of the labels: what stands under the drawing starts below their last line, at any width */
export function labFoot(g: Geo, l: Light): number {
  if (l.off) return g.bh;
  const top = labTop(g);
  const lh = LH(g.R);
  let foot = g.bh;
  for (const id of ALLP) {
    const on = l.lit.includes(id);
    let lines = id === 'once' ? 2 : 1;
    /* a count under its label, where it is printed (Prompt, Reply) */
    if ((id === 'prompt' || id === 'reply') && g.under && l.subs && on) lines++;
    const mt = isLow(g, id) ? (l.subs ? 2 * lh : lh) : 0;
    foot = Math.max(foot, top + mt + lines * lh);
  }
  return foot;
}

/* ---------------- what stands under and over the drawing for a step ---------------- */
export type Place = { at: It; fig: string; lab: string; lab2?: string };
export type FxItem =
  | { t: 'lab'; x: number; y: number; text: string; wrap?: number; right?: boolean }
  | { t: 'alt'; x: number; y: number; w: number; h: number; uw: number; uh: number; cyc: boolean; n: number }
  | { t: 'line'; x: number; y: number; h: number }
  | { t: 'strike'; x: number; y: number; w: number; h: number }
  | { t: 'verdict'; y: number; text: string };
export type Fx = {
  brk: ({ top: number; x0: number; x1: number } | null)[];
  /* the times under their parts, or as a list under the drawing */
  cols: { top: number; right: boolean; x: number; place: Place }[] | null;
  list: { top: number; places: Place[] } | null;
  /* over the drawing, in the order learn.js wrote them: the replies one proof covers, what a check alters, its
     captions and their lines, the cross over the model, the verifier's answer */
  items: FxItem[];
  height: number;
  /* the drawing starts lower when a caption over it asks for it (null: the style sheet's margin) */
  marginTop: number | null;
};

/* the width of a figure as .fig prints it at a size (its numeral, then its unit after a gap) */
function figW(text: string, px: number): number {
  const i = text.lastIndexOf(' ');
  const times = i < 0 && /×$/.test(text);
  const num = i < 0 ? text.replace(/×$/, '') : text.slice(0, i);
  const unit = i < 0 ? (times ? '×' : '') : text.slice(i + 1);
  let w = width(num, 800, px, 'disp') - 0.004 * px * [...num].length;
  if (times) w += 0.06 * 0.6 * px + width('×', 900, 0.6 * px, 'disp');
  else if (unit) {
    const u = Math.max(12, 0.5 * px);
    w += 0.24 * u + width(unit, 700, u, 'disp') + 0.03 * u * [...unit].length;
  }
  return w;
}
/* the heights of what the style sheet sets (css/learn.css .learn-pf, .learn-pfl p), at 16 px a rem: a time with one
   line under it, with two. The browser measures them again (Measured) */
const PF_H = { one: 51, two: 71 };
const PF_H_PHONE = { one: 47, two: 67 };
const PFL_H = { one: 28, two: 40 };

/* what the browser measured of the drawing as drawn (learn.js measured it so): the foot of the labels, the times set
   as a list, the foot of the times */
export type Measured = { foot: number; list: boolean; bottom: number | null };

export function fx(
  g: Geo,
  e: Env,
  st: Step,
  c: Ctx,
  places: readonly Place[] | null,
  o: {
    verdict: string | null;
    check: string | null;
    alt: 'model' | 'prompt' | 'reply' | null;
    strike: boolean;
    mlt: number | null;
    NP: number;
    NR: number;
    sig: (x: number) => string;
  },
  m: Measured | null = null,
): Fx {
  const k = g.R / 16;
  const l = lightOf(g, st);
  const foot = m ? m.foot : labFoot(g, l);
  const topY = foot + (g.small ? 9 : 12);
  const brk = [0, 1].map((n) => {
    const sp: Span | undefined = st.brk[n];
    if (!sp) return null;
    return { top: topY, x0: g.it[sp[0]].x, x1: g.it[sp[1]].x + g.it[sp[1]].w };
  });
  let y = st.brk.length ? topY + (g.small ? 14 : 20) : st.labels === false ? g.bh + (g.small ? 10 : 22) : foot + 4;
  let cols: Fx['cols'] = null;
  let list: Fx['list'] = null;
  let listTop: number | null = null;
  if (places) {
    let asList = g.small || !!m?.list;
    if (!asList) {
      const cs = places.map((pl) => {
        const qd = g.it[pl.at];
        const right = pl.at === 'proof' && qd.x + 170 > g.W;
        return { top: y, right, x: right ? g.W - qd.x - qd.w : qd.x, place: pl };
      });
      /* where two times would stand closer than 12 px, or one would pass the drawing's edge, they are a list */
      const rs = cs.map((cl) => {
        const w = Math.max(
          figW(cl.place.fig, 2 * g.R),
          mono(cl.place.lab, 400, 0.8125 * g.R, 0),
          cl.place.lab2 ? mono(cl.place.lab2, 400, 0.8125 * g.R, 0) : 0,
        );
        const left = cl.right ? g.W - cl.x - w : cl.x;
        return { left, right: left + w };
      });
      asList = m
        ? m.list
        : rs.some(
            (a, i) =>
              a.left < -1 ||
              a.right > g.W + 1 ||
              rs.some((b, j) => j > i && a.right + 12 > b.left && b.right + 12 > a.left),
          );
      if (!asList) cols = cs;
    }
    const hOf = (two: boolean, H: { one: number; two: number }): number => Math.round((two ? H.two : H.one) * k);
    const top = y;
    if (asList) {
      list = { top: y, places: [...places] };
      listTop = y;
      y = y + places.reduce((a, p) => a + hOf(!!p.lab2, PFL_H), 0) + 12;
    } else y = Math.max(...cs2(cols).map((cl) => cl.top + hOf(!!cl.place.lab2, e.phone ? PF_H_PHONE : PF_H))) + 12;
    if (m?.bottom != null) y = top + m.bottom + 12;
  }
  const ch = (8.6 * g.R) / 16;
  const PF = g.it.proof;
  const RP = g.it.reply;
  const over = g.small ? -20 : -28;
  const line = (16 * g.R) / 16;
  const items: FxItem[] = [];
  const pt = st.ptag?.(c) ?? '';
  if (pt) {
    const tw = pt.length * ch;
    const x = PF.x + tw > g.W ? Math.max(0, g.W - tw) : PF.x;
    items.push({ t: 'lab', x: Math.round(x), y: x < RP.x + RP.w + 4 ? over : PF.y - (g.small ? 22 : 26), text: pt });
  }
  let strike = false;
  if (o.check) {
    const M = g.it.model;
    const VF = g.it.verifier;
    const pad = g.small ? 3 : 5;
    const up = g.small ? -20 : -28;
    const word = o.verdict;
    const vw = word ? word.length * ch + 30 : 0;
    const mk = (qd: Box, cyc = false, n = 0): void => {
      items.push({
        t: 'alt',
        x: qd.x - pad,
        y: qd.y - pad,
        w: qd.w + 2 * pad,
        h: Math.max(2, qd.h) + 2 * pad,
        uw: qd.w,
        uh: Math.max(2, qd.h),
        cyc,
        n,
      });
    };
    /* a caption too wide to stand beside the verifier's answer stands one line over it */
    const lb = (xx: number, t: string, qd?: Box): void => {
      const tw = t.length * ch;
      const hi = tw > g.W - vw;
      const ty = hi ? up - line - 6 : up;
      items.push({ t: 'lab', x: Math.max(0, Math.min(xx, g.W - (hi ? 0 : vw) - tw)), y: ty, text: t });
      if (qd) items.push({ t: 'line', x: Math.round(qd.x + qd.w / 2), y: ty + line, h: qd.y - pad - ty - line });
    };
    if (o.alt === 'prompt') {
      const T = g.tok.prompt;
      const qd = T[Math.floor(o.NP * (0.3 + rng(7)() * 0.3))];
      if (qd) {
        mk(qd);
        lb(Math.round(qd.x + qd.w / 2) + 8, '1 token altered', qd);
      }
    }
    /* three tokens of the reply, altered in turn: the three marks appear one after the other, once, and stay */
    if (o.alt === 'reply') {
      const T = g.tok.reply;
      [0, Math.floor(o.NR * (0.35 + rng(5)() * 0.3)), o.NR - 1].forEach((n, m) => {
        const qd = T[n];
        if (qd) mk(qd, true, m);
      });
      lb(g.it.reply.x, '1 token altered, in turn');
    }
    if (o.alt === 'model') {
      const qd = { x: M.x + Math.round(M.w * 0.6), y: M.y + Math.round(M.h * 0.3), w: 6, h: 6 };
      mk(qd);
      lb(Math.round(qd.x + qd.w / 2) + 8, '1 weight altered', qd);
    }
    if (o.strike) {
      strike = true;
      items.push({ t: 'strike', x: M.x, y: M.y, w: M.w, h: M.h });
      lb(M.x, 'Taken away');
    }
    if (o.check === 'fidelity' && o.mlt != null) {
      /* wider than the drawing: on two lines, over it */
      const t = `${o.sig(o.mlt)} leading tokens match, on average`;
      const wide = t.length * ch > g.W;
      if (wide) items.push({ t: 'lab', x: 0, y: up - line, text: t, wrap: g.W });
      else if (g.it.reply.x + t.length * ch > g.W) items.push({ t: 'lab', x: 0, y: up, text: t, right: true });
      else items.push({ t: 'lab', x: g.it.reply.x, y: up, text: t });
    }
    /* the verifier's answer, on the verifier, there from the first frame */
    if (word) items.push({ t: 'verdict', y: Math.max(up - 4, VF.y - (g.small ? 30 : 38)), text: word });
  }
  const height = Math.ceil(y + 4);
  /* what stands over the drawing keeps clear of the tabs: the drawing starts lower when a caption asks for it */
  const tops = [...items.map((a) => a.y), ...cs2(cols).map((a) => a.top), ...(listTop == null ? [] : [listTop])];
  /* learn.js read the top of each child of the drawing's layer: the cross drawn over the model is an svg, which has
     none, and then no margin is set */
  const need = strike ? Number.NaN : 6 - Math.min(0, ...tops);
  const marginTop = need > e.room ? Math.ceil(need) : null;
  return { brk, cols, list, items, height, marginTop };
}

const cs2 = (c: Fx['cols']): NonNullable<Fx['cols']> => c ?? [];

/* the hub's drawing: every part lit, no figure under it */
export const hubHeight = (g: Geo): number => labFoot(g, lightOf(g, null)) + 8;
