/* The values the drawing's style sheet reads (draw.ts), against the drawing's reference arithmetic, written out here
   step by step: the style sheet lays the drawing out (e2e/learn-draw.spec.ts holds its layout at every size); these
   are what it cannot compute. */
import { describe, expect, it } from 'vitest';
import { FS, measureOf, nameFit, rng, setLines, tokenLens } from './draw';

/* the reference's least pitch of a text's lines, by the height of its box */
const PITCH: readonly (readonly [number, number])[] = [
  [250, 8],
  [190, 6],
  [150, 5],
  [118, 4],
  [90, 3],
];
/* the reference's lines of tokens */
function tokenLines(n: number, W: number, H: number, seed: number) {
  const rand = rng(seed);
  const lens = [1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7];
  const toks: number[] = [];
  for (let i = 0; i < n; i++) toks.push(lens[Math.floor(rand() * lens.length)] ?? 1);
  const minPitch = PITCH.find(([h]) => H >= h)?.[1] ?? 2;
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
  return { capU, count, rects: lay.map((t) => ({ x: Math.round(t.u * unit), line: t.line })) };
}

/* the reference's fitting of a name, set on the faces' tables (the box measures the name so) */
function fitName(name: string, iw: number, ih: number, start: number, w: (t: string, fs: number) => number) {
  const ws = name.toUpperCase().split(' ').filter(Boolean);
  for (let fs = start; fs >= 13; fs--) {
    let lines = 0;
    let cur = '';
    let widest = 0;
    for (const x of ws) {
      widest = Math.max(widest, w(x, fs));
      const cand = cur ? `${cur} ${x}` : x;
      if (!cur || w(cand, fs) <= iw + 0.01) cur = cand;
      else {
        lines++;
        cur = x;
      }
    }
    if (cur) lines++;
    const h = Math.round(lines * 0.94 * fs);
    if (Math.round(widest) <= Math.ceil(iw) && h <= Math.min(ih, fs * 2) + 1) return fs;
  }
  return null;
}

describe('a text of tokens', () => {
  for (const seed of [11, 29])
    it(`sets at each height as the reference sets it (seed ${seed})`, () => {
      const lens = tokenLens(512, seed);
      for (let H = 64; H <= 400; H++) {
        const old = tokenLines(512, 150, H, seed);
        const m = measureOf(lens, H);
        expect([m.cap, m.lines]).toEqual([old.capU, old.count]);
        const at = setLines(lens, m.cap).at;
        expect(at.map((a) => a.line)).toEqual(old.rects.map((r) => r.line));
      }
    });
});

describe("the model's name", () => {
  /* the style sheet: the largest size not above round(width / 6.6) (15 to 30) that the box holds */
  const sheet = (
    fit: ReturnType<typeof nameFit>,
    mw: number,
    iw: number,
    ih: number,
    h: (l: number, fs: number) => number,
  ) => {
    let best = 0;
    for (let fs = FS.min; fs <= FS.max; fs++) {
      const f = fit[fs];
      if (!f) continue;
      const start = fs <= 15 || mw > 6.6 * fs - 3.3;
      const fits = iw >= f.w && ((iw >= f.a && ih >= h(1, fs) - 1) || (iw >= f.b && ih >= h(2, fs) - 1));
      if (start && fits) best = fs;
    }
    return best || null;
  };
  it('takes the size the reference takes, in every box', async () => {
    const { width } = await import('../../lib/measure');
    const w = (t: string, fs: number): number => width(t, 900, fs, 'disp') + 0.005 * fs * [...t].length;
    const h = (l: number, fs: number): number => Math.round(l * 0.94 * fs);
    for (const name of ['Llama 4 Maverick', 'Qwen3 30B A3B', 'GPT-2', 'Llama 3.1 8B']) {
      const fit = nameFit(name);
      for (let mw = 84; mw <= 240; mw++)
        for (let bh = 64; bh <= 340; bh += 3) {
          const pad = mw < 110 ? 5 : 12;
          const start = Math.max(15, Math.min(30, Math.round(mw / 6.6)));
          expect(sheet(fit, mw, mw - 2 * pad, bh - 2 * pad, h)).toBe(
            fitName(name, mw - 2 * pad, bh - 2 * pad, start, w),
          );
        }
    }
  });
});
