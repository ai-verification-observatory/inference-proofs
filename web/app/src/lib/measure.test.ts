/* The table against the canvases: every real name, standing, question and figure of metrics.check.json, at every
   weight a card is set in, as each engine's canvas measured it (metrics.gen.ts). */
import { describe, expect, it } from 'vitest';
import { z } from 'zod/mini';
import { tolerance } from './canvas';
import { ENGINES, engineOf } from './engine';
import { agreed, disagreements, ems, known, perEngine, width } from './measure';
import checks from './metrics.check.json';

const Checks = z.object({
  checks: z.array(
    z.object({
      face: z.enum(['disp', 'mono']),
      weight: z.number(),
      text: z.string(),
      blink: z.number(),
      webkit: z.number(),
      gecko: z.number(),
    }),
  ),
});
const list = Checks.parse(checks).checks;

describe('measure', () => {
  it('holds a real list of strings', () => {
    expect(list.length).toBeGreaterThan(1000);
    expect(list.some((c) => c.text === 'FLASHPROVE' && c.weight === 900)).toBe(true);
  });
  for (const e of ENGINES)
    it(`gives ${e}'s canvas width, for every string and weight`, () => {
      const off = list.filter(
        (c) => Math.abs(width(c.text, c.weight, 100, c.face, e) - c[e]) > tolerance(c.text, c[e]),
      );
      expect(off.map((c) => `${c.face} ${c.weight} ${c.text}`)).toEqual([]);
    });
  it('sets the engines apart where their canvases differ', () => {
    /* WebKit kerns a character with the space after it; Gecko rounds to the face's units and to 1/60 px */
    const at = (e: (typeof ENGINES)[number], t: string, w: number) =>
      list.find((c) => c.text === t && c.weight === w)?.[e];
    expect(at('webkit', 'NOT MEASURED', 900)).not.toBe(at('blink', 'NOT MEASURED', 900));
    expect(at('gecko', '0.0 %', 800)).not.toBe(at('blink', '0.0 %', 800));
  });
  it('knows every character of the strings', () => {
    expect(list.filter((c) => !known(c.text, c.weight, c.face)).map((c) => c.text)).toEqual([]);
  });
  it('scales with the size and reads em as card.js did', () => {
    expect(width('SASH', 900, 50)).toBeCloseTo(width('SASH', 900, 100) / 2, 10);
    expect(ems.gecko('SASH')).toBeCloseTo(width('SASH', 900, 100, 'disp', 'gecko') / 100, 10);
    /* 600 and 700 are drawn at 800: the face is declared 800 to 900 */
    expect(ems.blink('Are fake replies ruled out?', 600)).toBe(ems.blink('Are fake replies ruled out?', 800));
  });
  it('works a value out for each engine, and tells a choice the engines make apart', () => {
    const v = perEngine((em) => em('NOT MEASURED'));
    expect(v.blink).not.toBe(v.webkit);
    expect(
      disagreements(() =>
        agreed(
          perEngine((em) => em('A') > 0),
          'a choice',
        ),
      ),
    ).toEqual([]);
    expect(disagreements(() => agreed(v, 'a width'))).toHaveLength(1);
    /* nobody listening: Blink's, and nothing kept */
    expect(agreed(v, 'a width')).toBe(v.blink);
  });
});

describe('engine', () => {
  it('reads the engine from the product tokens of the user agent', () => {
    const ua = {
      chrome:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      android:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      safari:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      chromeIos:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
      firefoxIos:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15',
      firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
      firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
      none: '',
    };
    expect(engineOf(ua.chrome)).toBe('blink');
    expect(engineOf(ua.edge)).toBe('blink');
    expect(engineOf(ua.android)).toBe('blink');
    expect(engineOf(ua.safari)).toBe('webkit');
    expect(engineOf(ua.chromeIos)).toBe('webkit');
    expect(engineOf(ua.firefoxIos)).toBe('webkit');
    expect(engineOf(ua.firefox)).toBe('gecko');
    expect(engineOf(ua.firefoxAndroid)).toBe('gecko');
    expect(engineOf(ua.none)).toBe('blink');
  });
});
