/* Writes metrics.json and metrics.check.json beside this file: the one table of the faces lib/measure.ts sets type
   with, on every engine.

   Run from web/ (the faces in web/fonts/, the data in web/app/data/):
     node --experimental-strip-types app/src/lib/metrics.gen.ts
   Run it again when a face file, the faces' weights or the characters the data can hold change.

   How: a page that loads the two faces as data/fonts.css declares them (the same files, the same unicode ranges) is
   opened in Chrome; every character of the set below is measured alone, and every ordered pair of them, with canvas
   measureText at 100 px. A pair's kerning is its width less its two advances. A weight that draws exactly as another
   one is written as an alias of it. The display face is declared 800 to 900 (data/fonts.css): nothing is set in it
   at another weight.
   metrics.check.json holds real names and figures of the data with the width the canvas gave them: measure.test.ts
   checks the table against them.

   metrics.json holds, in px at 100 px: chars, every character measured; per face and weight, adv, their advances in
   that order, and kern, the pairs whose width is not the sum of their advances (two characters a pair, one string)
   and by how much. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { sig } from './format.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..', '..');
const WEB = path.resolve(APP, '..');
const SIZE = 100;

/* the faces and the weights a card is set in (card.css); the mono for the imprint and the frame */
const FACES = {
  disp: { family: 'Big Shoulders Display', stretch: 'normal', weights: [900, 800] },
  mono: { family: 'Martian Mono', stretch: 'semi-condensed', weights: [500, 400] },
} as const;
type FaceName = keyof typeof FACES;

/* every character the data holds (data/ip.json is plain ASCII), the card's own words (× ’), and the marks of prose */
function charset(): string[] {
  const set = new Set<string>();
  for (let c = 0x20; c <= 0x7e; c++) set.add(String.fromCharCode(c));
  for (const c of '×’‘“”–—…') set.add(c);
  const walk = (x: unknown): void => {
    if (typeof x === 'string')
      for (const c of x) {
        set.add(c);
        set.add(c.toUpperCase());
        set.add(c.toLowerCase());
      }
    else if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  };
  walk(JSON.parse(readFileSync(path.join(APP, 'data', 'ip.json'), 'utf8')));
  return [...set].filter((c) => [...c].length === 1).sort();
}

/* the real strings the check list measures: names, standings, questions, figures as the card prints them */
function strings(): string[] {
  const ip: unknown = JSON.parse(readFileSync(path.join(APP, 'data', 'ip.json'), 'utf8'));
  const out = new Set<string>();
  const add = (t: unknown): void => {
    if (typeof t === 'string' && t) {
      out.add(t);
      out.add(t.toUpperCase());
    }
  };
  const nums: number[] = [];
  const walk = (x: unknown, key: string): void => {
    if (typeof x === 'number' && (key === 'v' || key === 'percent')) nums.push(x);
    else if (Array.isArray(x)) for (const v of x) walk(v, key);
    else if (x && typeof x === 'object')
      for (const [k, v] of Object.entries(x)) {
        if (['name', 'model', 'standing', 'ask', 'grade', 'reason', 'cause', 'publisher', 'label'].includes(k)) add(v);
        walk(v, k);
      }
  };
  walk(ip, '');
  for (const n of nums) {
    add(sig(n));
    add(`${sig(n)}×`);
    add(`${Number(n).toFixed(1)} %`);
  }
  for (const t of [
    'not measured',
    'not stated',
    'Proving one reply costs',
    'Writing a reply this prover’s way, then proving it, costs',
    'Are fake replies ruled out?',
    'Does checking work without a trusted setup or party?',
    'MB',
    's',
    '%',
    'GPU-h',
    'GPU-s',
    '×',
    'on Llama 4 Maverick',
    '4 of our 6 checks not run yet',
    'Fidelity check not run yet',
    '24,020',
    '1st',
    '2nd',
    'of 3 passed',
  ])
    add(t);
  return [...out].sort();
}

const fontsCss = (): string =>
  readFileSync(path.join(APP, 'data', 'fonts.css'), 'utf8').replaceAll('../../fonts/', '/fonts/');

type Raw = { adv: Record<string, number>; pair: Record<string, number> };

async function measureAll(page: Page, chars: string[], texts: string[]) {
  return page.evaluate(
    async ({ faces, chars, texts, size }) => {
      const loads: Promise<unknown>[] = [];
      for (const f of Object.values(faces))
        for (const w of f.weights)
          loads.push(document.fonts.load(`${w} ${f.stretch} 20px "${f.family}"`, chars.join('')));
      await Promise.all(loads);
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) throw new Error('no canvas');
      const tables: Record<string, Record<string, { adv: Record<string, number>; pair: Record<string, number> }>> = {};
      const checks: { face: string; weight: number; text: string; width: number }[] = [];
      for (const [name, f] of Object.entries(faces)) {
        tables[name] = {};
        for (const w of f.weights) {
          ctx.font = `${w} ${f.stretch} ${size}px "${f.family}"`;
          const adv: Record<string, number> = {};
          const pair: Record<string, number> = {};
          for (const a of chars) adv[a] = ctx.measureText(a).width;
          for (const a of chars) for (const b of chars) pair[a + b] = ctx.measureText(a + b).width;
          const t = tables[name];
          if (t) t[String(w)] = { adv, pair };
          for (const text of texts) checks.push({ face: name, weight: w, text, width: ctx.measureText(text).width });
        }
      }
      return { tables, checks };
    },
    { faces: FACES, chars, texts, size: SIZE },
  );
}

/* a ten-thousandth of a px at 100 px: 0.002 px at most on a line of 40 characters */
const round = (x: number): number => Math.round(x * 1e4) / 1e4;

function same(a: Raw, b: Raw): boolean {
  return (
    Object.keys(a.adv).every((k) => a.adv[k] === b.adv[k]) && Object.keys(a.pair).every((k) => a.pair[k] === b.pair[k])
  );
}

/* the table as written: the advances of `chars` in their order, and the pairs whose width is not the sum of their
   advances (two characters a pair, one string) with how much */
type Written = { adv: number[]; kern: { by: number[]; pairs: string } };
function table(raw: Raw, chars: readonly string[]): Written {
  const kern = Object.entries(raw.pair)
    .map(([p, w]): [string, number] => {
      const [a = '', b = ''] = [...p];
      return [p, w - (raw.adv[a] ?? 0) - (raw.adv[b] ?? 0)];
    })
    .filter(([, k]) => Math.abs(k) >= 5e-4)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return {
    adv: chars.map((c) => round(raw.adv[c] ?? 0)),
    kern: { by: kern.map(([, k]) => round(k)), pairs: kern.map(([p]) => p).join('') },
  };
}

/* the repository's canonical JSON (iproofs fmt): keys sorted, two spaces, a final newline */
function canonical(x: unknown): string {
  const sorted = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sorted);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([k, w]) => [k, sorted(w)]),
      );
    return v;
  };
  return `${JSON.stringify(sorted(x), null, 2)}\n`;
}

async function main(): Promise<void> {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.route('http://metrics.test/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.startsWith('/fonts/'))
      return route.fulfill({ body: readFileSync(path.join(WEB, p)), contentType: 'font/woff2' });
    return route.fulfill({ body: `<!doctype html><style>${fontsCss()}</style><p>.</p>`, contentType: 'text/html' });
  });
  await page.goto('http://metrics.test/');
  const chars = charset();
  const texts = strings();
  const { tables, checks } = await measureAll(page, chars, texts);
  await browser.close();

  const faces: Record<
    string,
    {
      family: string;
      stretch: string;
      weights: Record<string, string>;
      tables: Record<string, Written>;
    }
  > = {};
  for (const name of ['disp', 'mono'] satisfies FaceName[]) {
    const f = FACES[name];
    const raw = tables[name] ?? {};
    const weights: Record<string, string> = {};
    const kept: Record<string, Written> = {};
    for (const w of f.weights) {
      const r = raw[String(w)];
      if (!r) continue;
      const twin = Object.keys(kept).find((k) => {
        const o = raw[k];
        return o !== undefined && same(o, r);
      });
      if (twin) weights[String(w)] = twin;
      else {
        weights[String(w)] = String(w);
        kept[String(w)] = table(r, chars);
      }
    }
    faces[name] = { family: f.family, stretch: f.stretch, weights, tables: kept };
  }

  /* no prose in the table: the client bundles it whole (this head says what it holds) */
  writeFileSync(path.join(HERE, 'metrics.json'), canonical({ chars: chars.join(''), faces, size: SIZE }));
  const checked =
    'Generated by app/src/lib/metrics.gen.ts: real strings and the width Chrome canvas gave them at 100 px.';
  writeFileSync(
    path.join(HERE, 'metrics.check.json'),
    canonical({ about: checked, checks: checks.map((c) => ({ ...c, width: round(c.width) })) }),
  );
  console.log(`metrics: ${chars.length} characters, ${checks.length} checks written`);
}

await main();
