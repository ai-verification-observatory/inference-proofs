/* The card, pixel for pixel: every kind, size and side of the real data, drawn by the old card (js/card.js at OLD_REF,
   Card.create in the old app) and by the new one (src/card, in the lab: drawn as the server draws it, then hydrated),
   in the same place on the same ground; the old one's picture is the reference, the new one may differ by no pixel.
   Then a turn, filmed in both at the same instants (every animation held at the same time), a mark, the parts shown,
   another record, another size, and the part under the pointer, compared the same way.
   Chrome runs without its GPU raster here: it shades a gradient a level apart from one page to the next. The lab is
   built without a CSS minifier (lab.config.ts): Firefox draws a minified alpha (#ffffffbf for .75) a level apart.

   Build the lab first:   npx vite build --config app/lab.config.ts
   Then:                  npx playwright test --config app/playwright.config.ts card.spec.ts
   The pictures of the old card are written where toHaveScreenshot reads its references (e2e/.refs/<browser>/card-*),
   anew on every run. */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { oldTree, WEB } from './site';

const ORIGIN = 'http://card.test';
const LAB = path.join(WEB, 'app', 'e2e', '.lab');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

/* /app/ is the old app (from git, with its icons in /og/), /lab/ the lab, /lab/data/ the data the new card reads,
   /fonts/ the faces */
function fileOf(p: string): string | null {
  const old = oldTree();
  let f: string | null = null;
  if (p.startsWith('/fonts/')) f = path.join(WEB, p);
  else if (p.startsWith('/og/')) f = path.join(old, p);
  else if (p.startsWith('/app/')) f = path.join(old, p);
  else if (p.startsWith('/lab/data/')) f = path.join(WEB, 'app', 'data', p.slice('/lab/data/'.length));
  else if (p.startsWith('/lab/')) f = path.join(LAB, p.slice('/lab/'.length));
  return f && existsSync(f) && statSync(f).isFile() ? f : null;
}
async function serve(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 300)}`);
  });
  await page.route(`${ORIGIN}/**`, (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    const f = fileOf(p);
    if (!f) {
      if (!p.endsWith('favicon.ico')) errors.push(`404 ${p}`);
      return route.fulfill({ status: 404, body: 'not found' });
    }
    return route.fulfill({
      status: 200,
      contentType: TYPES[path.extname(f)] ?? 'application/octet-stream',
      body: readFileSync(f),
    });
  });
  return errors;
}

/* the old app's globals, as far as this file reads them */
type OldCard = {
  create(kind: string, data: unknown, opts: { size: string; side: string }): HTMLElement;
  flip(el: HTMLElement, side?: string): HTMLElement;
  fonts: Promise<unknown>;
};
type OldIP = { rungs: { id: string; systems: { id: string }[] }[]; not_run: { id: string }[] };
declare global {
  interface Window {
    Card?: OldCard;
    IP?: OldIP;
    /* the parts the old card told, in the pointer test */
    told?: (string | null)[];
  }
}

type Spec = {
  kind: 'prover' | 'model' | 'notrun' | 'pile';
  id: string;
  size: 'hand' | 'table' | 'mini' | 'plate';
  side: 'front' | 'back';
  w?: number;
};

/* a fixed host on the night ground, the same in both pages; the card is drawn in it */
const HOST = { left: 24, top: 24, pad: 16 };
async function host(page: Page): Promise<void> {
  await page.evaluate((h) => {
    document.getElementById('host')?.remove();
    document.getElementById('ground')?.remove();
    /* nothing else of the page is drawn: the card is alone on both pages */
    for (const c of document.body.children) if (c instanceof HTMLElement) c.style.display = 'none';
    /* the night ground under the host: the host's last row of pixels, cut by a card whose height is not a whole number
       of px, falls on it in both pages */
    const ground = document.createElement('div');
    ground.id = 'ground';
    Object.assign(ground.style, { position: 'fixed', inset: '0', background: '#07080c', zIndex: '999' });
    document.body.append(ground);
    const el = document.createElement('div');
    el.id = 'host';
    Object.assign(el.style, {
      position: 'fixed',
      left: `${h.left}px`,
      top: `${h.top}px`,
      padding: `${h.pad}px`,
      background: '#07080c',
      zIndex: '1000',
    });
    document.body.append(el);
  }, HOST);
}

/* `ip`: other data than the data's own, given to both apps in place of their file */
async function openOld(page: Page, ip?: unknown): Promise<string[]> {
  const errors = await serve(page);
  if (ip !== undefined)
    await page.route(`${ORIGIN}/app/data/ip.js`, (r) =>
      r.fulfill({ contentType: 'text/javascript', body: `window.IP = ${JSON.stringify(ip)};` }),
    );
  await page.goto(`${ORIGIN}/app/index.html#/about`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.Card && !!window.IP);
  await page.evaluate(async () => {
    await window.Card?.fonts;
    await document.fonts.ready;
  });
  await page.waitForTimeout(400);
  await host(page);
  await page.mouse.move(1199, 899);
  return errors;
}
async function openNew(page: Page, ip?: unknown): Promise<string[]> {
  const errors = await serve(page);
  if (ip !== undefined)
    await page.route(`${ORIGIN}/lab/data/ip.json`, (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(ip) }),
    );
  await page.goto(`${ORIGIN}/lab/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.lab);
  await host(page);
  await page.mouse.move(1199, 899);
  return errors;
}

async function drawOld(page: Page, s: Spec): Promise<void> {
  await page.evaluate((s) => {
    const C = window.Card;
    const IP = window.IP;
    const h = document.getElementById('host');
    if (!C || !IP || !h) throw new Error('the old app is not drawn');
    const data =
      s.kind === 'prover'
        ? IP.rungs.flatMap((r) => r.systems).find((x) => x.id === s.id)
        : s.kind === 'model'
          ? IP.rungs.find((r) => r.id === s.id)
          : s.kind === 'notrun'
            ? IP.not_run.find((n) => n.id === s.id)
            : { count: IP.not_run.length, label: 'systems not run' };
    if (!data) throw new Error(`no ${s.kind} ${s.id}`);
    h.replaceChildren();
    if (s.w) h.style.setProperty('--card-w', `${s.w}px`);
    else h.style.removeProperty('--card-w');
    h.append(C.create(s.kind, data, { size: s.size, side: s.side }));
  }, s);
  await page.evaluate(() => document.fonts.ready);
}
async function drawNew(page: Page, s: Spec): Promise<{ styles: number; errors: string[] }> {
  const r = await page.evaluate(async (s) => {
    const h = document.getElementById('host');
    if (!window.lab || !h) throw new Error('the lab is not drawn');
    return window.lab.render(h, s);
  }, s);
  await page.evaluate(() => document.fonts.ready);
  return r;
}

/* the old card's picture once it is stable (toHaveScreenshot, on the new side, waits for two equal pictures too) */
async function stable(page: Page, animations: 'disabled' | 'allow'): Promise<Buffer> {
  let last: Buffer | null = null;
  for (let i = 0; i < 6; i++) {
    const png = await page.locator('#host').screenshot({ animations, caret: 'hide', scale: 'css' });
    if (last && png.equals(last)) return png;
    last = png;
  }
  if (!last) throw new Error('no picture');
  return last;
}

/* the reference: the old card's picture, written where toHaveScreenshot reads it */
function reference(name: string, png: Buffer): void {
  const file = test.info().snapshotPath(name, { kind: 'screenshot' });
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, png);
}

const CARDS: { kind: Spec['kind']; id: string }[] = [
  { kind: 'prover', id: 'flashprove' },
  { kind: 'prover', id: 'sash' },
  { kind: 'model', id: 'llama-4-maverick' },
  { kind: 'model', id: 'gpt-2' },
  { kind: 'notrun', id: 'attestable' },
  { kind: 'pile', id: 'not-run' },
];
/* the four sizes, and widths a view sets (--card-w): the narrowest card on the table, a card in hand on a narrow
   window, a small card with little room */
const SIZES: { size: Spec['size']; w?: number }[] = [
  { size: 'hand' },
  { size: 'hand', w: 420 },
  { size: 'table' },
  { size: 'table', w: 256 },
  { size: 'mini' },
  { size: 'mini', w: 150 },
  { size: 'plate' },
];
const SIDES: Spec['side'][] = ['front', 'back'];

test.use({
  viewport: { width: 1200, height: 900 },
  deviceScaleFactor: 1,
  /* Chrome's GPU raster shades a gradient a level apart from one page to the next; its CPU raster is the same every time */
  launchOptions: [
    async ({ browserName }, use) => {
      await use(browserName === 'chromium' ? { args: ['--disable-gpu'] } : {});
    },
    { scope: 'worker' },
  ],
});
test.describe.configure({ mode: 'parallel' });

test.beforeAll(() => {
  oldTree();
  if (!existsSync(path.join(LAB, 'index.html')))
    throw new Error('build the lab first: npx vite build --config app/lab.config.ts');
});

for (const c of CARDS)
  for (const z of SIZES)
    for (const side of SIDES) {
      if (c.kind === 'pile' && side === 'back') continue;
      const name = `card-${c.kind}-${c.id}-${z.size}${z.w ? `-${z.w}` : ''}-${side}.png`;
      test(`${c.kind} ${c.id}, ${z.size}${z.w ? ` at ${z.w} px` : ''}, ${side}`, async ({ browser }) => {
        const spec: Spec = { ...c, ...z, side };
        const a = await browser.newPage();
        const b = await browser.newPage();
        const [oldErrors, newErrors] = await Promise.all([openOld(a), openNew(b)]);
        /* a card is drawn once and pictured before the card compared is drawn: the first card a page draws can differ
           from every later one by a level in a few pixels of its shading (Chrome) */
        await drawOld(a, spec);
        await a.locator('#host').screenshot();
        await drawNew(b, spec);
        await b.locator('#host').screenshot();
        await drawOld(a, spec);
        const drawn = await drawNew(b, spec);
        /* the server's markup carries no style attribute, and hydrates as drawn */
        expect(drawn.styles).toBe(0);
        expect(drawn.errors).toEqual([]);
        expect(await b.locator('#host [style]').count()).toBe(0);
        reference(name, await stable(a, 'disabled'));
        await expect(b.locator('#host')).toHaveScreenshot(name, {
          maxDiffPixels: 0,
          threshold: 0,
          animations: 'disabled',
        });
        expect(oldErrors).toEqual([]);
        expect(newErrors).toEqual([]);
        await Promise.all([a.close(), b.close()]);
      });
    }

/* the turn, filmed: each frame is the card with every animation of the page held at the same time since the turn */
const FRAMES = [0, 60, 120, 180, 240, 300, 360, 420, 600];
for (const c of [
  { kind: 'prover', id: 'flashprove', size: 'hand' },
  { kind: 'model', id: 'llama-4-maverick', size: 'table' },
] as const)
  test(`a turn of ${c.kind} ${c.id}, ${c.size}, filmed`, async ({ browser }) => {
    for (const to of ['back', 'front'] as const)
      for (const t of FRAMES) {
        const spec: Spec = { ...c, side: to === 'back' ? 'front' : 'back' };
        const a = await browser.newPage();
        const b = await browser.newPage();
        await Promise.all([openOld(a), openNew(b)]);
        await drawOld(a, spec);
        await a.locator('#host').screenshot();
        await drawNew(b, spec);
        await b.locator('#host').screenshot();
        await drawOld(a, spec);
        await drawNew(b, spec);
        /* a turn is a reader's gesture on a card already on screen: a frame has been drawn since the card was */
        const frames = (): Promise<void> =>
          new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        await Promise.all([a.evaluate(frames), b.evaluate(frames)]);
        await a.evaluate(
          ({ to, t }) => {
            const el = document.querySelector<HTMLElement>('#host .ipc');
            if (!el || !window.Card) throw new Error('no card');
            window.Card.flip(el, to);
            for (const an of document.getAnimations()) {
              an.pause();
              an.currentTime = t;
            }
          },
          { to, t },
        );
        await b.evaluate(
          ({ to, t }) => {
            window.lab?.turn(to);
            for (const an of document.getAnimations()) {
              an.pause();
              an.currentTime = t;
            }
          },
          { to, t },
        );
        const name = `card-turn-${c.kind}-${c.id}-${to}-${t}.png`;
        reference(name, await stable(a, 'allow'));
        await expect(b.locator('#host')).toHaveScreenshot(name, {
          maxDiffPixels: 0,
          threshold: 0,
          animations: 'allow',
        });
        await Promise.all([a.close(), b.close()]);
      }
  });

/* ---------- the card at work: a mark, the parts shown, another record, the pointer ---------- */
type Act = { old: string; new: Parameters<NonNullable<Window['lab']>['set']>[0] };
const WORK: { name: string; spec: Spec; acts: Act[]; wait: number }[] = [
  {
    name: 'mark-band',
    spec: { kind: 'prover', id: 'flashprove', size: 'hand', side: 'front' },
    acts: [{ old: 'Card.mark(el, "proving")', new: { mark: 'proving' } }],
    wait: 400,
  },
  {
    name: 'mark-moves',
    spec: { kind: 'prover', id: 'sash', size: 'table', side: 'front' },
    acts: [
      { old: 'Card.mark(el, "proof-size")', new: { mark: 'proof-size' } },
      { old: 'Card.mark(el, "criterion:machine_checked")', new: { mark: 'criterion:machine_checked' } },
    ],
    wait: 500,
  },
  {
    name: 'mark-back',
    spec: { kind: 'prover', id: 'sash', size: 'hand', side: 'back' },
    acts: [{ old: 'Card.mark(el, "pin")', new: { mark: 'pin' } }],
    wait: 400,
  },
  {
    name: 'mark-model',
    spec: { kind: 'model', id: 'llama-4-maverick', size: 'hand', side: 'front' },
    acts: [{ old: 'Card.mark(el, "imprint")', new: { mark: 'imprint' } }],
    wait: 400,
  },
  {
    name: 'show',
    spec: { kind: 'prover', id: 'flashprove', size: 'hand', side: 'front' },
    acts: [
      { old: 'Card.show(el, ["name", "proving"])', new: { show: ['name', 'proving'] } },
      {
        old: 'Card.show(el, ["name", "proving", "criterion:unforgeable"])',
        new: { show: ['name', 'proving', 'criterion:unforgeable'] },
      },
    ],
    wait: 700,
  },
  {
    name: 'update',
    spec: { kind: 'prover', id: 'flashprove', size: 'hand', side: 'front' },
    acts: [
      { old: 'Card.update(el, IP.rungs.flatMap((r) => r.systems).find((s) => s.id === "sash"))', new: { id: 'sash' } },
    ],
    wait: 1400,
  },
  {
    name: 'size',
    spec: { kind: 'prover', id: 'sash', size: 'table', side: 'front' },
    acts: [{ old: 'Card.size(el, "hand")', new: { size: 'hand' } }],
    wait: 300,
  },
  {
    name: 'update-back',
    spec: { kind: 'prover', id: 'sash', size: 'table', side: 'back' },
    acts: [
      {
        old: 'Card.update(el, IP.rungs.flatMap((r) => r.systems).find((s) => s.id === "flashprove"))',
        new: { id: 'flashprove' },
      },
    ],
    wait: 1400,
  },
];
for (const w of WORK)
  test(`at work: ${w.name}`, async ({ browser }) => {
    const a = await browser.newPage();
    const b = await browser.newPage();
    await Promise.all([openOld(a), openNew(b)]);
    await drawOld(a, w.spec);
    await drawNew(b, w.spec);
    const frames = (): Promise<void> =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    await Promise.all([a.evaluate(frames), b.evaluate(frames)]);
    for (const act of w.acts) {
      await a.evaluate((code) => {
        const el = document.querySelector('#host .ipc');
        /* the old app's own call, as a view makes it */
        new Function('el', code)(el);
      }, act.old);
      await b.evaluate((o) => window.lab?.set(o), act.new);
      await Promise.all([a.evaluate(frames), b.evaluate(frames)]);
    }
    await Promise.all([a.waitForTimeout(w.wait), b.waitForTimeout(w.wait)]);
    const name = `card-work-${w.name}.png`;
    reference(name, await stable(a, 'allow'));
    await expect(b.locator('#host')).toHaveScreenshot(name, { maxDiffPixels: 0, threshold: 0, animations: 'allow' });
    await Promise.all([a.close(), b.close()]);
  });

/* the part under the pointer, told only once the pointer has really moved over the card, then as it crosses parts */
test('the part under the pointer', async ({ browser }) => {
  const a = await browser.newPage();
  const b = await browser.newPage();
  await Promise.all([openOld(a), openNew(b)]);
  const spec: Spec = { kind: 'prover', id: 'flashprove', size: 'hand', side: 'front' };
  await drawOld(a, spec);
  await drawNew(b, spec);
  await a.evaluate(() => {
    const told: (string | null)[] = [];
    window.told = told;
    document.addEventListener('ipc:part', (e) => {
      if (e instanceof CustomEvent) told.push(e.detail.part);
    });
  });
  const path = [
    [100, 60],
    [120, 120],
    [200, 250],
    [300, 380],
    [80, 470],
    [300, 560],
    [200, 700],
    [700, 500],
  ] as const;
  for (const page of [a, b]) for (const [x, y] of path) await page.mouse.move(x, y, { steps: 4 });
  const old = await a.evaluate(() => window.told ?? []);
  const now = await b.evaluate(() => window.lab?.told ?? []);
  expect(now).toEqual(old);
  expect(now.length).toBeGreaterThan(4);
  await Promise.all([a.close(), b.close()]);
});

/* Every card the data holds, at every size: what the old card fitted in this browser (its own canvas measured the
   type) is what the new card prints here. The type sizes of the print (every element whose size is not its parent's:
   a name, a lead, the figures of a row, the questions, a small card's name), the width of a small card's figure
   block, how each name is set (long, on two lines), and the words of the print with their line breaks. */
type Fit = { sizes: string[]; text: string };
async function fitOf(page: Page): Promise<Fit> {
  return page.evaluate(() => {
    const card = document.querySelector('#host .ipc');
    if (!card) throw new Error('no card');
    const sizes: string[] = [];
    for (const el of card.querySelectorAll('*')) {
      const parent = el.parentElement;
      if (!parent) continue;
      const own = getComputedStyle(el);
      const cls = [...el.classList].filter((c) => !/^v[0-9a-z]+$/.test(c)).join('.');
      if (own.fontSize !== getComputedStyle(parent).fontSize) sizes.push(`${cls} ${own.fontSize}`);
      if (el.classList.contains('ipc-mf')) sizes.push(`${cls} width ${own.width}`);
      if (el.classList.contains('ipc-name')) sizes.push(cls);
    }
    /* the old card's markup is a template: its indentation between elements is not words */
    const text = (n: Node): string =>
      n.nodeType === Node.TEXT_NODE
        ? /^\s*\n\s*$/.test(n.nodeValue ?? '')
          ? ''
          : (n.nodeValue ?? '')
        : n.nodeName === 'BR'
          ? '\n'
          : [...n.childNodes].map(text).join('');
    return { sizes, text: text(card) };
  });
}
/* every card of the data the two pages hold, at every size: the cards whose fit differs, and how */
async function fitsApart(a: Page, b: Page): Promise<string[]> {
  const ids = await a.evaluate(() => {
    const IP = window.IP;
    if (!IP) throw new Error('the old app is not drawn');
    return {
      prover: IP.rungs.flatMap((r) => r.systems.map((s) => s.id)),
      model: IP.rungs.map((r) => r.id),
      notrun: IP.not_run.map((n) => n.id),
      pile: ['not-run'],
    };
  });
  expect(ids.prover.length).toBeGreaterThan(0);
  const off: string[] = [];
  for (const kind of ['prover', 'model', 'notrun', 'pile'] as const)
    for (const id of ids[kind])
      for (const size of ['hand', 'table', 'mini', 'plate'] as const) {
        const s: Spec = { kind, id, size, side: 'front' };
        await drawOld(a, s);
        await drawNew(b, s);
        const [old, now] = await Promise.all([fitOf(a), fitOf(b)]);
        const at = `${s.kind} ${s.id} ${s.size}`;
        if (now.text !== old.text)
          off.push(`${at}: the words\n  old ${JSON.stringify(old.text)}\n  new ${JSON.stringify(now.text)}`);
        if (now.sizes.join('\n') !== old.sizes.join('\n'))
          off.push(`${at}: the sizes\n  old ${old.sizes.join(', ')}\n  new ${now.sizes.join(', ')}`);
      }
  return off;
}
test('every card at every size: fitted as the old card fitted it in this browser', async ({ browser }) => {
  const a = await browser.newPage();
  const b = await browser.newPage();
  await Promise.all([openOld(a), openNew(b)]);
  expect(await fitsApart(a, b)).toEqual([]);
  await Promise.all([a.close(), b.close()]);
});

/* The same cards with other words and figures, so that the fit meets more lines than the data's: every name, model,
   question, reason and figure drawn at random (a seed a board), set by both cards in this browser. The letters are
   the data's own; the ones that kern the most (A T V W Y f r t v y, and at a space) are drawn more often. */
const LETTERS = 'AAATTVVWWYYLPKXfffrrtttvvyykxeaonsilmhdcugpbwzqj0123456789';
const PUNCT = ['', '', '', '', '-', '.', ',', "'", ':', '*', '&', '(', ')', '/'];
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function wordsOf(r: () => number, key: string): string {
  const pick = <T>(xs: readonly T[]): T => {
    const x = xs[Math.floor(r() * xs.length)];
    if (x === undefined) throw new Error('nothing to pick');
    return x;
  };
  const n = key === 'reason' || key === 'ask' ? 1 + Math.floor(r() * 6) : 1 + Math.floor(r() * 3);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    let w = '';
    for (let j = 0, m = 1 + Math.floor(r() * 9); j < m; j++) {
      const c = pick([...LETTERS]);
      w += key === 'reason' || r() < 0.5 ? c.toLowerCase() : c;
    }
    out.push(w + pick(PUNCT));
  }
  const t = out.join(' ');
  return key === 'ask' ? `${t}?` : t;
}
function vary(x: unknown, r: () => number, key = ''): unknown {
  if (Array.isArray(x)) return x.map((v) => vary(v, r, key));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, vary(v, r, k)]));
  if (typeof x === 'string' && ['name', 'model', 'reason', 'ask'].includes(key)) return wordsOf(r, key);
  if (typeof x === 'number' && key === 'v') return x * 10 ** (r() * 6 - 3);
  if (typeof x === 'number' && key === 'percent') return r() * 100;
  return x;
}
const ownIp = (): unknown => JSON.parse(readFileSync(path.join(WEB, 'app', 'data', 'ip.json'), 'utf8'));
for (let seed = 1; seed <= 8; seed++)
  test(`every card at every size, other words and figures (board ${seed}): fitted as the old card fitted it`, async ({
    browser,
  }) => {
    const ip = vary(ownIp(), random(seed));
    const a = await browser.newPage();
    const b = await browser.newPage();
    await Promise.all([openOld(a, ip), openNew(b, ip)]);
    expect(await fitsApart(a, b)).toEqual([]);
    await Promise.all([a.close(), b.close()]);
  });
