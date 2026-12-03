/* The table against the canvas: every real name, standing, question and figure of metrics.check.json, at every weight
   a card is set in, measured as Chrome's canvas measured it (metrics.gen.ts). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod/mini';
import { em, known, width } from './measure';
import checks from './metrics.check.json';

const Checks = z.object({
  checks: z.array(
    z.object({ face: z.enum(['disp', 'mono']), weight: z.number(), text: z.string(), width: z.number() }),
  ),
});
const list = Checks.parse(checks).checks;

describe('measure', () => {
  it('holds a real list of strings', () => {
    expect(list.length).toBeGreaterThan(1000);
    expect(list.some((c) => c.text === 'FLASHPROVE' && c.weight === 900)).toBe(true);
  });
  it('gives the canvas width within 0.01 px, for every string and weight', () => {
    const off = list.filter((c) => Math.abs(width(c.text, c.weight, 100, c.face) - c.width) > 0.01);
    expect(off.map((c) => `${c.face} ${c.weight} ${c.text}`)).toEqual([]);
  });
  it('knows every character of the strings', () => {
    expect(list.filter((c) => !known(c.text, c.weight, c.face)).map((c) => c.text)).toEqual([]);
  });
  it('scales with the size, and reads em at its own size', () => {
    expect(width('SASH', 900, 50)).toBeCloseTo(width('SASH', 900, 100) / 2, 10);
    expect(em('SASH')).toBeCloseTo(width('SASH') / 100, 10);
  });
});

/* public/fonts/faces.css declares the display face from 800 to 900: a weight outside is drawn at 800. The card, the frame and
   the views set it, and the table measures it, only at a weight it is drawn at. */
describe('the display face', () => {
  const read = (...p: string[]): string => readFileSync(path.resolve(__dirname, '..', ...p), 'utf8');
  const declared = [
    ...read('..', 'public', 'fonts', 'faces.css').matchAll(/Big Shoulders Display";[^}]*font-weight:(\d+) (\d+)/g),
  ];
  it('is declared from 800 to 900', () => {
    expect(declared.length).toBeGreaterThan(0);
    for (const m of declared) expect([m[1], m[2]]).toEqual(['800', '900']);
  });
  it('is set at 800 or 900 in every style sheet', () => {
    const sheets = readdirSync(path.resolve(__dirname, '..', 'styles'), { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.css'),
    );
    expect(sheets).toContain('rules.css');
    const set = sheets.flatMap((sheet) =>
      [...read('styles', sheet).matchAll(/font: (\d+) [^;]*var\(--font-disp\)/g)].map((m) => `${sheet} ${m[1]}`),
    );
    expect(set.length).toBeGreaterThan(20);
    expect(set.filter((s) => !/ (800|900)$/.test(s))).toEqual([]);
  });
  it('is measured at 800 or 900 only', () => {
    expect(known('SASH', 800) && known('SASH', 900)).toBe(true);
    expect(() => width('SASH', 700)).toThrow();
  });
});
