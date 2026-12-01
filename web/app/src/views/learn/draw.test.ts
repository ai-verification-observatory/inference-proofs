/* The values the drawing's style sheet reads (draw.ts), against learn.js's own arithmetic: the style sheet lays the
   drawing out (e2e/learn-draw.spec.ts holds it to the hand-written app at every size); these are what it cannot
   compute. */
import { describe, expect, it } from 'vitest';
import { FS, measureOf, nameFit, rng, setLines, tiesDown, tokenLens } from './draw';

/* learn.js tokenLines, as it was */
function tokenLines(n: number, W: number, H: number, seed: number) {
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
  return { capU, count, rects: lay.map((t) => ({ x: Math.round(t.u * unit), line: t.line })) };
}

/* learn.js fitName, set on the faces' tables (the box measured the name so) */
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
    it(`sets at each height as learn.js set it (seed ${seed})`, () => {
      const lens = tokenLens(512, seed);
      for (let H = 64; H <= 400; H++) {
        const old = tokenLines(512, 150, H, seed);
        const m = measureOf(lens, H);
        expect([m.cap, m.lines]).toEqual([old.capU, old.count]);
        const at = setLines(lens, m.cap).at;
        expect(at.map((a) => a.line)).toEqual(old.rects.map((r) => r.line));
      }
    });
  it('starts a column where learn.js put a token, a px off where its double rounded a half down', () => {
    const wrong: string[] = [];
    let most = 0;
    for (let cap = 40; cap <= 138; cap += 2)
      for (let w = 1; w <= 236; w++) {
        const ties = tiesDown(w, cap);
        most = Math.max(most, ties.length);
        for (let k = 0; k <= cap + 1; k++) {
          const exact = Math.floor((2 * k * w + cap) / (2 * cap));
          if (exact - (ties.includes(k) ? 1 : 0) !== Math.round(k * (w / cap))) wrong.push(`${w}/${cap}/${k}`);
        }
      }
    expect(wrong).toEqual([]);
    expect(most).toBeLessThanOrEqual(5);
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
  it('takes the size learn.js took, in every box', async () => {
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
