/* The table against the canvas: every real name, standing, question and figure of metrics.check.json, at every weight
   a card is set in, measured as Chrome's canvas measured it (metrics.gen.ts). */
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
    /* 600 and 700 are drawn at 800: the face is declared 800 to 900 */
    expect(em('Are fake replies ruled out?', 600)).toBe(em('Are fake replies ruled out?', 800));
  });
});
