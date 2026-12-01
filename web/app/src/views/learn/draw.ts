/* The drawing of one request (js/learn.js buildDraw, applyDraw, layHub) is laid out by the style sheet (css/learn.css,
   "the drawing's arithmetic"): every place and size is computed there from the width of the reading column (a
   container query) and the height of the window, with the arithmetic learn.js used, so the page drawn on the server is
   the page at every size, before and after hydration. What the style sheet cannot know is given here, once, as values:
   the widths of the labels and figures (read from the faces' tables, lib/measure.ts), the text's tokens and how they set
   at each height of their box (a step function of the height, written as rules under a container query), the sizes
   at which the model's name fits its box, and the few columns where learn.js's floating point rounded a tie down.

   learn.js measured with the reader's rem; the tables are read at 16 px a rem, the prerender's. */
import { width } from '../../lib/measure';
import { type Vars, vars, varsWhen } from '../../lib/vars';
import type { It } from './steps';

const R = 16;

/* ---------------- the widths of the labels and figures, in px ---------------- */
const mono = (t: string, weight: number, px: number, track: number): number =>
  width(t, weight, px, 'mono') + track * px * [...t].length;
/* a label of the drawing (.learn-lab: 500 --text-m-s mono, upper case, tracked .07em, .04em on a phone) */
const labW = (t: string, phone: boolean): number => mono(t.toUpperCase(), 500, 0.75 * R, phone ? 0.04 : 0.07);
/* the count beside a label (.learn-lab small: tracked .02em, as written) */
const subW = (t: string): number => mono(t, 500, 0.75 * R, 0.02);
/* a figure as .fig prints it at a size (its numeral, then its unit after a gap) */
export function figW(text: string, px: number): number {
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
/* the length of each token, in units of the line; a line holds `cap` units, a space between two tokens is one */
export function tokenLens(n: number, seed: number): number[] {
  const rand = rng(seed);
  const lens = [1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7];
  return Array.from({ length: n }, () => lens[Math.floor(rand() * lens.length)] ?? 1);
}
/* a token that starts a line whatever the width: every 97th */
export const breaks = (i: number): boolean => i > 0 && i % 97 === 0;
/* the lines of n tokens at `cap` units a line, and the place of each (learn.js tokenLines) */
export function setLines(lens: readonly number[], cap: number): { lines: number; at: { u: number; line: number }[] } {
  let line = 0;
  let cur = 0;
  const at = lens.map((len, i) => {
    if (cur + len > cap || breaks(i)) {
      line++;
      cur = 0;
    }
    const p = { u: cur, line };
    cur += len + 1;
    return p;
  });
  return { lines: line + 1, at };
}
/* the measure the text is set to in a box of height H: the narrowest measure (40 to 138 units, by 2) whose lines fit
   the box at the box's least pitch */
export function measureOf(
  lens: readonly number[],
  H: number,
  linesAt: (cap: number) => number = (cap) => setLines(lens, cap).lines,
): { cap: number; lines: number; mp: number } {
  const mp = H >= 250 ? 8 : H >= 190 ? 6 : H >= 150 ? 5 : H >= 118 ? 4 : H >= 90 ? 3 : 2;
  let cap = 40;
  let lines = 1;
  for (; cap < 140; cap += 2) {
    lines = linesAt(cap);
    if (lines * mp <= H) break;
  }
  return { cap, lines, mp };
}
/* the drawing is never lower than 64 px; its box never higher than this */
const H_MIN = 64;
const H_MAX = 400;

/* the two texts of the request, as the drawing sets them */
export const TEXTS = { prompt: 11, reply: 29 } as const;
export type TextId = keyof typeof TEXTS;

/* the measures of a text, as rules on its box's height (.learn-tg-<id>, under the container ltk: the box is as high as
   the drawing). A token's place is then the grid's: the box is a grid of cap + 1 columns, a token spans its length and
   one space, and the grid places it where learn.js did (a line holds a token whose end is within cap units) */
function measureRules(id: TextId, lens: readonly number[]): number[] {
  const caps = new Set<number>();
  /* the lines at each measure, set once */
  const at = new Map<number, number>();
  const linesAt = (cap: number): number => {
    let n = at.get(cap);
    if (n == null) {
      n = setLines(lens, cap).lines;
      at.set(cap, n);
    }
    return n;
  };
  let from = 0;
  let was = measureOf(lens, H_MIN, linesAt);
  const put = (to: number | null): void => {
    const q = [from > 0 ? `(height >= ${from}px)` : '', to == null ? '' : `(height < ${to}px)`].filter(Boolean);
    varsWhen(`.learn-tg-${id}`, `ltk ${q.join(' and ')}`, {
      '--cap': was.cap,
      '--cap1': was.cap + 1,
      '--tl': was.lines,
      '--mp': was.mp,
    });
    caps.add(was.cap);
  };
  for (let H = H_MIN + 1; H <= H_MAX; H++) {
    const m = measureOf(lens, H, linesAt);
    if (m.cap !== was.cap || m.lines !== was.lines || m.mp !== was.mp) {
      put(H);
      from = H;
      was = m;
    }
  }
  put(null);
  return [...caps];
}

/* The column lines of a measure: column k starts at Math.round(k * (w / cap)), learn.js's double. The style sheet
   rounds the exact ratio, half up; where learn.js's double fell just under a half, it rounded down: those columns are
   listed per width of the box and measure (at most five), and the style sheet takes a px off them. */
export function tiesDown(w: number, cap: number): number[] {
  const out: number[] = [];
  const unit = w / cap;
  for (let k = 0; k <= cap + 1; k++)
    if (Math.round(k * unit) !== Math.floor((2 * k * w + cap) / (2 * cap))) out.push(k);
  return out;
}
const TIES = 5;
/* the widest box a text has (the drawing is 1240 px at most: 19% of it) */
const W_TEXT = 236;
function tieRules(caps: readonly number[]): void {
  for (const cap of caps)
    for (let w = 1; w <= W_TEXT; w++) {
      const ks = tiesDown(w, cap);
      if (!ks.length) continue;
      if (ks.length > TIES) throw new Error(`more than ${TIES} ties at ${w}/${cap}`);
      const v: Record<`--${string}`, number> = {};
      ks.forEach((k, n) => {
        v[`--t${n + 1}`] = k;
      });
      varsWhen('.learn-tr', `style(--dw-tw: ${w}) and style(--cap: ${cap})`, v);
    }
}

/* ---------------- the model's name, set to its box: two lines at most, never broken inside a word ---------------- */
const nameW = (t: string, fs: number): number => width(t, 900, fs, 'disp') + 0.005 * fs * [...t].length;
/* the lines the name takes in a box `iw` px wide at a size (learn.js set it in the box and counted) */
function nameLines(ws: readonly string[], iw: number, fs: number): number {
  let lines = 0;
  let cur = '';
  for (const w of ws) {
    const cand = cur ? `${cur} ${w}` : w;
    if (!cur || nameW(cand, fs) <= iw + 0.01) cur = cand;
    else {
      lines++;
      cur = w;
    }
  }
  return cur ? lines + 1 : lines;
}
export const FS = { min: 13, max: 30 } as const;
/* For each size, from what inner width the name stands on one line (a) and on two (b), and how wide its widest word
   is (w). learn.js tried the sizes from round(width / 6.6) (15 to 30) down to 13 and kept the first at which the name
   was as narrow as the box and no higher than the box, nor than two lines: the style sheet does the same with these. */
export function nameFit(name: string): Record<number, { w: number; a: number; b: number }> {
  const ws = name.toUpperCase().split(' ').filter(Boolean);
  const out: Record<number, { w: number; a: number; b: number }> = {};
  for (let fs = FS.min; fs <= FS.max; fs++) {
    let widest = 0;
    for (const w of ws) widest = Math.max(widest, nameW(w, fs));
    let a = Number.POSITIVE_INFINITY;
    let b = Number.POSITIVE_INFINITY;
    let was = Number.POSITIVE_INFINITY;
    for (let iw = 1; iw <= 1000; iw++) {
      const n = nameLines(ws, iw, fs);
      if (n > was) throw new Error(`the name sets on more lines in a wider box: ${name} at ${fs}`);
      was = n;
      if (n <= 2 && b === Number.POSITIVE_INFINITY) b = iw;
      if (n <= 1) {
        a = iw;
        break;
      }
    }
    out[fs] = { w: Math.round(widest), a, b };
  }
  return out;
}
/* the height the name takes on one line and on two, at each size, as learn.js rounded it (the box must be as high, less
   a px) */
const nameH = (lines: number, fs: number): number => Math.round(lines * 0.94 * fs);

/* ---------------- the values, as classes ---------------- */
export type Text = { id: TextId; lens: number[] };
type Drawn = { cls: string; texts: Text[]; rulers: number };
let drawn: { key: string; v: Drawn } | null = null;
/* what every drawing of one request reads: the labels' widths, the texts' measures and ties, the sheets' and the
   proof's dashes, the heights of the model's name. Once for a request (its counts of tokens) */
export function drawing(NP: number, NR: number): Drawn {
  const key = `${NP}/${NR}`;
  if (drawn?.key === key) return drawn.v;
  const v: Record<`--${string}`, string | number> = {};
  const px = (n: number): string => `${n}px`;
  const labs = { o: ['One-time', 'work'], p: ['Prompt'], r: ['Reply'], f: ['Proof'], v: ['Verifier'] } as const;
  for (const phone of [false, true]) {
    const s = phone ? '-ph' : '';
    for (const [k, ts] of Object.entries(labs))
      v[`--lw${k}${s}`] = px(Math.max(...ts.map((t) => Math.ceil(labW(t, phone)))));
  }
  v['--lws'] = px(Math.max(Math.ceil(subW(`${NP} tokens`)), Math.ceil(subW(`${NR} tokens`))));
  /* the unlit text's five lines and the proof's dashes: their lengths, as shares of their box */
  for (const [id, seed] of [
    ['p', 3],
    ['r', 8],
  ] as const) {
    const r = rng(seed);
    for (let i = 0; i < 4; i++) v[`--sh${id}${i}`] = String(0.7 + r() * 0.3);
  }
  const pr = rng(41);
  for (let i = 1; i < 4; i++) v[`--pd${i}`] = String(0.62 + pr() * 0.38);
  for (let fs = FS.min; fs <= FS.max; fs++) {
    v[`--nh${fs}a`] = nameH(1, fs) - 1;
    v[`--nh${fs}b`] = nameH(2, fs) - 1;
  }
  const texts: Text[] = [];
  const caps = new Set<number>();
  for (const [id, seed] of Object.entries(TEXTS) as [TextId, number][]) {
    const lens = tokenLens(id === 'prompt' ? NP : NR, seed);
    texts.push({ id, lens });
    for (const c of measureRules(id, lens)) caps.add(c);
  }
  tieRules([...caps]);
  const out: Drawn = { cls: vars(v as Vars), texts, rulers: Math.max(...caps) + 2 };
  drawn = { key, v: out };
  return out;
}

/* what the drawing of one prover's model reads: the width of its name as a label (the unlit model is named under its
   outline where there is room), and the sizes at which the name fits its box */
const names = new Map<string, string>();
export function modelName(name: string): string {
  const had = names.get(name);
  if (had != null) return had;
  const v: Record<`--${string}`, string> = {
    '--lwn': `${Math.round(labW(name, false))}px`,
    '--lwn-ph': `${Math.round(labW(name, true))}px`,
  };
  const fit = nameFit(name);
  for (let fs = FS.min; fs <= FS.max; fs++) {
    const f = fit[fs];
    if (!f) continue;
    v[`--nw${fs}`] = `${f.w}px`;
    v[`--na${fs}`] = Number.isFinite(f.a) ? `${f.a}px` : '9999px';
    v[`--nb${fs}`] = Number.isFinite(f.b) ? `${f.b}px` : '9999px';
  }
  const cls = vars(v);
  names.set(name, cls);
  return cls;
}

/* ---------------- what stands under and over the drawing for a step ---------------- */
export type Place = { at: It; fig: string; lab: string; lab2?: string };
/* how wide a time stands under its part (its figure, its line, its second line), at the sizes of a phone and not */
export function placeWidth(p: Place, phone: boolean): number {
  const fig = (phone ? 26 : 32) * (R / 16);
  return Math.max(figW(p.fig, fig), mono(p.lab, 400, 0.8125 * R, 0), p.lab2 ? mono(p.lab2, 400, 0.8125 * R, 0) : 0);
}
