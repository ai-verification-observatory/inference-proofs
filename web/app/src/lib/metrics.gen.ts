/* Writes metrics.json and metrics.check.json beside this file: the widths lib/measure.ts sets type with.

   Run from web/ (the faces in web/fonts/, the data in web/app/data/):
     node --experimental-strip-types app/src/lib/metrics.gen.ts            measure, check the three engines, write
     node --experimental-strip-types app/src/lib/metrics.gen.ts --verify   check the committed table, write nothing
   Run it again when a face file, the faces' weights or the characters the data can hold change.

   How: a page that loads the two faces as data/fonts.css declares them (the same files, the same unicode ranges) is
   opened in a real browser, and type is measured with canvas measureText at 100 px, as js/card.js measures.
   - Chrome (Blink) gives the table: every character of the set below alone, and every ordered pair of them with the
     font's kerning on and off. A pair's kerning is the difference; what is left of the pair less its two advances is
     what a substitution does to it (ff is set as one narrower glyph).
   - Blink shapes a line word by word, a space with the word after it, so it never kerns a character with the space
     after it. WebKit shapes the line whole: the kerning of those pairs ("T ", "f ") is read from WebKit's canvas.
   - The font's units per em are read from its file (its head table): Gecko rounds a variable glyph's advance to them.
   Then each engine's canvas is held to the table as ./canvas.ts sets a line for that engine, on every pair and on the
   data's real strings (names, standings, questions, figures): nothing is written if one is off by more than 0.01 px
   (on a long line, by more than its sum in single precision can drift: canvas.ts tolerance).
   A weight that draws exactly as another one (the display face is declared 800 to 900: 600 and 700 are drawn at 800)
   is written as an alias of it. metrics.check.json keeps the real strings with the width each engine's canvas gave
   them: measure.test.ts holds the table to them. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { type Browser, chromium, firefox, type Page, webkit } from '@playwright/test';
import { setWidth, type Table, tolerance } from './canvas.ts';
import { ENGINES, type Engine } from './engine.ts';
import { sig } from './format.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..', '..');
const WEB = path.resolve(APP, '..');
const SIZE = 100;

/* the faces and the weights a card is set in (js/card.js em(), card.css); the mono for the imprint and the frame */
const FACES = {
  disp: { family: 'Big Shoulders Display', stretch: 'normal', weights: [900, 800, 700, 600] },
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
    'off the shelf',
    'NOT PASSED YET',
  ])
    add(t);
  return [...out].sort();
}

const fontsCss = (): string =>
  readFileSync(path.join(APP, 'data', 'fonts.css'), 'utf8').replaceAll('../../fonts/', '/fonts/');

/* the units per em of a face, from the head table of its woff2 file: the table directory, then the brotli stream of the
   tables in its order */
function unitsPerEm(family: string): number {
  const faces: { faces: { fam: string; file: string; subset: string }[] } = JSON.parse(
    readFileSync(path.join(WEB, 'fonts', 'faces.json'), 'utf8'),
  );
  const f = faces.faces.find((x) => x.fam === family && x.subset === 'latin');
  if (!f) throw new Error(`no file for ${family}`);
  const b = readFileSync(path.join(WEB, 'fonts', f.file));
  if (b.toString('latin1', 0, 4) !== 'wOF2') throw new Error(`${f.file} is not a woff2 file`);
  let p = 48;
  const base128 = (): number => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const x = b[p++] ?? 0;
      v = v * 128 + (x & 0x7f);
      if (!(x & 0x80)) return v;
    }
    throw new Error(`a bad length in the table directory of ${f.file}`);
  };
  /* a table is named by an index into the format's list (head is 1, glyf 10, loca 11) or by its tag (index 63) */
  const dir: { known: number; len: number }[] = [];
  for (let i = 0, n = b.readUInt16BE(12); i < n; i++) {
    const flags = b[p++] ?? 0;
    const known = flags & 0x3f;
    if (known === 63) p += 4;
    const orig = base128();
    /* a transformed table carries its transformed length: glyf and loca are transformed unless their version is 3,
       any other table when its version is not 0 */
    const version = (flags >> 6) & 3;
    const transformed = known === 10 || known === 11 ? version === 0 : version !== 0;
    dir.push({ known, len: transformed ? base128() : orig });
  }
  const tables = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20)));
  let at = 0;
  for (const t of dir) {
    if (t.known === 1) return tables.readUInt16BE(at + 18);
    at += t.len;
  }
  throw new Error(`no head table in ${f.file}`);
}

type Raw = { adv: Record<string, number>; pair: Record<string, number>; flat: Record<string, number> };
type Measured = {
  tables: Record<string, Record<string, Raw>>;
  checks: { face: string; weight: number; text: string; width: number }[];
};

/* measure in an open page: every character, every pair (with the kerning off too when `flat`), the check strings */
async function measure(page: Page, chars: string[], texts: string[], o: { flat: boolean }) {
  return page.evaluate(
    async ({ faces, chars, texts, size, o }): Promise<Measured> => {
      const loads: Promise<unknown>[] = [];
      for (const f of Object.values(faces))
        for (const w of f.weights)
          loads.push(document.fonts.load(`${w} ${f.stretch} 20px "${f.family}"`, chars.join('')));
      await Promise.all(loads);
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) throw new Error('no canvas');
      const tables: Measured['tables'] = {};
      const checks: Measured['checks'] = [];
      for (const [name, f] of Object.entries(faces)) {
        const t: Record<string, Raw> = {};
        tables[name] = t;
        for (const w of f.weights) {
          ctx.font = `${w} ${f.stretch} ${size}px "${f.family}"`;
          ctx.fontKerning = 'auto';
          const adv: Record<string, number> = {};
          const pair: Record<string, number> = {};
          const flat: Record<string, number> = {};
          for (const a of chars) adv[a] = ctx.measureText(a).width;
          for (const a of chars) for (const b of chars) pair[a + b] = ctx.measureText(a + b).width;
          for (const text of texts) checks.push({ face: name, weight: w, text, width: ctx.measureText(text).width });
          if (o.flat) {
            ctx.fontKerning = 'none';
            for (const a of chars) for (const b of chars) flat[a + b] = ctx.measureText(a + b).width;
          }
          t[String(w)] = { adv, pair, flat };
        }
      }
      return { tables, checks };
    },
    { faces: FACES, chars, texts, size: SIZE, o },
  );
}

const round = (x: number): number => Math.round(x * 1e5) / 1e5;
const EPS = 5e-4;

/* the table: Blink's advances, kerning and substitutions, with WebKit's kerning of the pairs at a space */
function table(blink: Raw, wk: Raw): Table {
  const adv: Record<string, number> = {};
  const kern: Record<string, number> = {};
  const sub: Record<string, number> = {};
  for (const [c, w] of Object.entries(blink.adv)) adv[c] = round(w);
  for (const [p, w] of Object.entries(blink.pair)) {
    const [a, b] = [...p];
    if (a === undefined || b === undefined) continue;
    const both = (blink.adv[a] ?? 0) + (blink.adv[b] ?? 0);
    const flat = blink.flat[p] ?? w;
    if (b === ' ') {
      const k = (wk.pair[p] ?? 0) - (wk.adv[a] ?? 0) - (wk.adv[b] ?? 0);
      if (Math.abs(k) >= EPS) kern[p] = round(k);
      continue;
    }
    if (Math.abs(w - flat) >= EPS) kern[p] = round(w - flat);
    if (Math.abs(flat - both) >= EPS) sub[p] = round(flat - both);
  }
  return { adv, kern, sub };
}

function same(a: Raw, b: Raw): boolean {
  return (
    Object.keys(a.adv).every((k) => a.adv[k] === b.adv[k]) && Object.keys(a.pair).every((k) => a.pair[k] === b.pair[k])
  );
}

async function open(engine: Engine): Promise<{ browser: Browser; page: Page }> {
  const type = engine === 'webkit' ? webkit : engine === 'gecko' ? firefox : chromium;
  const browser = await type.launch(engine === 'blink' ? { channel: 'chrome' } : {});
  const page = await browser.newPage();
  await page.route('http://metrics.test/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p.startsWith('/fonts/'))
      return route.fulfill({ body: readFileSync(path.join(WEB, p)), contentType: 'font/woff2' });
    return route.fulfill({ body: `<!doctype html><style>${fontsCss()}</style><p>.</p>`, contentType: 'text/html' });
  });
  await page.goto('http://metrics.test/');
  return { browser, page };
}

async function measureIn(engine: Engine, chars: string[], texts: string[]): Promise<Measured> {
  const { browser, page } = await open(engine);
  try {
    return await measure(page, chars, texts, { flat: engine === 'blink' });
  } finally {
    await browser.close();
  }
}

type Faces = Record<
  string,
  { family: string; stretch: string; upm: number; weights: Record<string, string>; tables: Record<string, Table> }
>;

/* each engine's canvas against the table as ./canvas.ts sets a line for that engine: on every pair and every check
   string, the strings more than 0.01 px off (ten at most an engine) */
function verify(faces: Faces, measured: Record<Engine, Measured>): string[] {
  const bad: string[] = [];
  for (const e of ENGINES) {
    let worst = 0;
    let off = 0;
    const check = (face: string, weight: number, text: string, got: number): void => {
      const f = faces[face];
      const key = f?.weights[String(weight)];
      const t = key === undefined ? undefined : f?.tables[key];
      if (!f || !t) throw new Error(`no table for ${face} ${weight}`);
      const w = setWidth(t, f.upm, text, SIZE, e);
      const d = Math.abs(w - got);
      worst = Math.max(worst, d);
      if (d > tolerance(text, got) && ++off <= 10)
        bad.push(`${e} ${face} ${weight} ${JSON.stringify(text)}: table ${w.toFixed(4)}, canvas ${got.toFixed(4)}`);
    };
    const m = measured[e];
    for (const [face, ws] of Object.entries(m.tables))
      for (const [w, r] of Object.entries(ws))
        for (const [p, got] of Object.entries(r.pair)) check(face, Number(w), p, got);
    for (const c of m.checks) check(c.face, c.weight, c.text, c.width);
    console.log(`${e}: ${off} strings off the table, the widest gap ${worst.toFixed(4)} px`);
  }
  return bad;
}

async function main(): Promise<void> {
  const verifying = process.argv.includes('--verify');
  const chars = charset();
  const texts = strings();
  const measured: Record<Engine, Measured> = {
    blink: await measureIn('blink', chars, texts),
    webkit: await measureIn('webkit', chars, texts),
    gecko: await measureIn('gecko', chars, texts),
  };
  const file = path.join(HERE, 'metrics.json');
  const faces: Faces = verifying ? JSON.parse(readFileSync(file, 'utf8')).faces : {};
  if (!verifying)
    for (const name of ['disp', 'mono'] satisfies FaceName[]) {
      const f = FACES[name];
      const raw = measured.blink.tables[name] ?? {};
      const wk = measured.webkit.tables[name] ?? {};
      const weights: Record<string, string> = {};
      const kept: Record<string, Table> = {};
      for (const w of f.weights) {
        const r = raw[String(w)];
        const k = wk[String(w)];
        if (!r || !k) continue;
        const twin = Object.keys(kept).find((x) => {
          const o = raw[x];
          return o !== undefined && same(o, r);
        });
        if (twin) weights[String(w)] = twin;
        else {
          weights[String(w)] = String(w);
          kept[String(w)] = table(r, k);
        }
      }
      faces[name] = { family: f.family, stretch: f.stretch, upm: unitsPerEm(f.family), weights, tables: kept };
    }
  const bad = verify(faces, measured);
  if (bad.length)
    throw new Error(`an engine's canvas is not the table's derivation; nothing written:\n${bad.join('\n')}`);
  if (verifying) return;
  const about =
    'Generated by app/src/lib/metrics.gen.ts (run it from web/ to write this file again). Widths in px at 100 px: advances, kerning and substitutions from Chrome canvas measureText, the kerning of a character with the space after it from WebKit; upm read from the font file.';
  writeJson(file, { about, size: SIZE, faces });
  const checks = measured.blink.checks.map((c, i) => ({
    face: c.face,
    weight: c.weight,
    text: c.text,
    blink: round(c.width),
    webkit: round(measured.webkit.checks[i]?.width ?? Number.NaN),
    gecko: round(measured.gecko.checks[i]?.width ?? Number.NaN),
  }));
  writeJson(path.join(HERE, 'metrics.check.json'), {
    about:
      'Generated by app/src/lib/metrics.gen.ts: real strings and the width each engine’s canvas gave them at 100 px.',
    checks,
  });
  console.log(`metrics: ${chars.length} characters, ${checks.length} checks written`);
}

/* JSON as the repository writes it (iproofs fmt, Python's json): keys sorted as strings (a JS object would list "0"
   to "9" first), two spaces, UTF-8 as it is */
function canonical(x: unknown, at = ''): string {
  const inner = `${at}  `;
  if (Array.isArray(x)) return x.length ? `[\n${x.map((v) => inner + canonical(v, inner)).join(',\n')}\n${at}]` : '[]';
  if (x && typeof x === 'object') {
    const keys = Object.keys(x).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const o: Record<string, unknown> = { ...x };
    return keys.length
      ? `{\n${keys.map((k) => `${inner}${JSON.stringify(k)}: ${canonical(o[k], inner)}`).join(',\n')}\n${at}}`
      : '{}';
  }
  return JSON.stringify(x);
}
const writeJson = (file: string, x: unknown): void => writeFileSync(file, `${canonical(x)}\n`);

await main();
