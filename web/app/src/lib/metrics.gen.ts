/* Writes metrics.json and metrics.check.json beside this file: the widths lib/measure.ts sets type with.

   Run from web/ (the faces in web/fonts/, the data in web/app/data/):
     node --experimental-strip-types app/src/lib/metrics.gen.ts                  measure in Chrome, write both files
     node --experimental-strip-types app/src/lib/metrics.gen.ts --check webkit   measure in another engine, write nothing:
                                                                                print how far its canvas is from the table
                                                                                (--list: each string more than 0.01 px off)
   Run it again when a face file, the faces' weights or the characters the data can hold change.

   How: a page that loads the two faces as data/fonts.css declares them (the same files, the same unicode ranges) is
   opened in a real browser; every character of the set below is measured alone, and every ordered pair of them, with
   canvas measureText at 100 px. A pair's kerning is its width less its two advances. A weight
   that draws exactly as another one (the display face is declared 800 to 900: 600 and 700 are drawn at 800) is written
   as an alias of it. metrics.check.json holds real names and figures of the data with the width the canvas gave them:
   measure.test.ts checks the table against them. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, type Page, webkit } from '@playwright/test';
import { sig } from './format.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..', '..');
const WEB = path.resolve(APP, '..');
const SIZE = 100;

/* the faces and the weights a card is set in (lib/measure.ts em(), card.css); the mono for the imprint and the frame */
type FaceName = 'disp' | 'mono';
const FACES: Readonly<Record<FaceName, { family: string; stretch: string; weights: readonly number[] }>> = {
  disp: { family: 'Big Shoulders Display', stretch: 'normal', weights: [900, 800, 700, 600] },
  mono: { family: 'Martian Mono', stretch: 'semi-condensed', weights: [500, 400] },
};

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

/* a width to a ten-thousandth of a px at 100 px: a line of 40 characters is off the canvas by 0.002 px at most */
const round = (x: number): number => Math.round(x * 1e4) / 1e4;

function same(a: Raw, b: Raw): boolean {
  return (
    Object.keys(a.adv).every((k) => a.adv[k] === b.adv[k]) && Object.keys(a.pair).every((k) => a.pair[k] === b.pair[k])
  );
}

/* the table as written: advances, and the kerning of the pairs whose width is not the sum of their advances */
function table(raw: Raw): { adv: Record<string, number>; kern: Record<string, number> } {
  const adv: Record<string, number> = {};
  const kern: Record<string, number> = {};
  for (const [c, w] of Object.entries(raw.adv)) adv[c] = round(w);
  for (const [p, w] of Object.entries(raw.pair)) {
    const [a, b] = [...p];
    if (a === undefined || b === undefined) continue;
    const k = w - (raw.adv[a] ?? 0) - (raw.adv[b] ?? 0);
    if (Math.abs(k) >= 5e-4) kern[p] = round(k);
  }
  return { adv, kern };
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--check');
  const engine = at >= 0 ? (process.argv[at + 1] ?? 'webkit') : 'chrome';
  const types: Readonly<Record<string, typeof chromium>> = { webkit, firefox, chrome: chromium };
  const type = types[engine] ?? chromium;
  const browser = await type.launch(engine === 'chrome' ? { channel: 'chrome' } : {});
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
      tables: Record<string, ReturnType<typeof table>>;
    }
  > = {};
  for (const name of ['disp', 'mono'] satisfies FaceName[]) {
    const f = FACES[name];
    const raw = tables[name] ?? {};
    const weights: Record<string, string> = {};
    const kept: Record<string, ReturnType<typeof table>> = {};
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
        kept[String(w)] = table(r);
      }
    }
    faces[name] = { family: f.family, stretch: f.stretch, weights, tables: kept };
  }

  if (at >= 0) {
    /* another engine: how far its canvas is from the committed table */
    const committed: { faces: typeof faces } = JSON.parse(readFileSync(path.join(HERE, 'metrics.json'), 'utf8'));
    let worst = 0;
    let off = 0;
    for (const c of checks) {
      const f = committed.faces[c.face];
      const key = f?.weights[String(c.weight)];
      const t = key ? f?.tables[key] : undefined;
      if (!t) continue;
      const cs = [...c.text];
      let w = 0;
      cs.forEach((ch, i) => {
        w += t.adv[ch] ?? 0;
        const next = cs[i + 1];
        if (next !== undefined) w += t.kern[ch + next] ?? 0;
      });
      const d = Math.abs(w - c.width);
      worst = Math.max(worst, d);
      if (d > 0.01) {
        off++;
        if (process.argv.includes('--list'))
          console.log(c.face, c.weight, JSON.stringify(c.text), w.toFixed(3), c.width.toFixed(3));
      }
    }
    console.log(
      `${engine}: ${checks.length} strings, ${off} more than 0.01 px from the table, the widest gap ${worst.toFixed(4)} px`,
    );
    return;
  }
  /* no prose in the table: the client bundles it whole (this head says what it holds) */
  writeFileSync(path.join(HERE, 'metrics.json'), `${JSON.stringify({ size: SIZE, faces })}\n`);
  writeFileSync(
    path.join(HERE, 'metrics.check.json'),
    `${JSON.stringify({ about: 'Generated by app/src/lib/metrics.gen.ts: real strings and the width Chrome canvas gave them at 100 px.', checks: checks.map((c) => ({ ...c, width: round(c.width) })) }, null, 0)}\n`,
  );
  /* written as the repository formats JSON */
  execFileSync('npx', ['biome', 'format', '--write', 'metrics.json', 'metrics.check.json'], {
    cwd: HERE,
    stdio: 'ignore',
  });
  console.log(`metrics: ${chars.length} characters, ${checks.length} checks written`);
}

await main();
