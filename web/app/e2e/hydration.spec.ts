/* No pixel moves at hydration, and no state is painted that the address does not name.

   An address the prerender wrote: at each size the page is taken as the browser first draws it, before the client runs
   (its bundle held back; the head's own script, which names the engine, runs), and again once it is hydrated and has settled: the two pictures must be the same, pixel for pixel. A page that lands
   on a part of itself after load (a reason of the systems not run: the old app's way) is compared at its top.

   An address it did not write (a query, an old #/ address): the host serves the page of its path, and nothing of it
   may be painted before the client has drawn the address (app/fresh.ts). With the client's bundle held back the page
   shows nothing of its root; with it, every frame painted with the root shown holds what the settled page holds; and if
   the client fails to load or throws, the page of the path is shown. */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { expect, serve, settled, TARGET, test, url } from './site';

const SIZES = [
  [320, 640],
  [390, 844],
  [600, 900],
  [768, 1024],
  [1024, 768],
  [1180, 1000],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
] as const;

/* every kind of screen of the Provers views, at every size */
const WRITTEN = [
  '/',
  '/side',
  '/side/flashprove',
  '/side/flashprove/sash',
  '/not-run',
  '/not-run/licence',
  '/m/llama-4-maverick',
  '/m/gpt-2',
];
/* an address with a query of every view, and an old #/ address */
const DRAWN = [
  '/?order=size',
  '/?open=llama-4-maverick',
  '/side/flashprove/sash?back=1',
  '/not-run/licence?s=ezkl',
  '/p/flashprove?back=1',
  '/learn?prover=sash',
  '/learn/proving?prover=sash',
  '/learn/integrity?prover=flashprove&open=rule',
  '/learn/model-check?prover=sash',
  '/learn/read/method?from=proving&prover=sash',
  '/about?term=pinned-commit',
  '/rules/checks?term=commitment',
  '/glossary?at=S',
  '#/p/flashprove?back=1',
];
const where = (address: string): string => (address.startsWith('#') ? `${url('/')}${address}` : url(address));
/* the client's scripts (the head's own script, src/boot.ts, is not one of them) */
const CLIENT = /\/app\/assets\/(?!boot-)[^/]+\.js$/;

async function picture(browser: Browser, address: string, w: number, h: number, how: 'off' | 'held' | 'on') {
  const context = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    javaScriptEnabled: how !== 'off',
  });
  const page = await context.newPage();
  const errors = await serve(page);
  /* the client's bundle held back: its scripts answer empty */
  if (how === 'held')
    await page.route(CLIENT, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.goto(where(address), { waitUntil: 'load' });
  if (how === 'on') {
    /* hydrated, and nothing left moving (a busy machine can be slow to end what plays) */
    await settled(page, 900);
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  } else await page.waitForFunction(() => document.fonts.status === 'loaded');
  if (how !== 'off') await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
  const shown = page.url();
  await context.close();
  return { png, errors, shown };
}

const write = (file: string, png: Buffer): string => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, png);
  return file;
};

/* the pixels two pictures of one size differ by, counted in a page, and the box that holds them */
async function apart(page: Page, a: Buffer, b: Buffer): Promise<string | null> {
  return page.evaluate(
    async ([x, y]) => {
      let w = 0;
      const read = async (src: string): Promise<Uint8ClampedArray> => {
        const img = new Image();
        img.src = `data:image/png;base64,${src}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        w = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        if (!g) throw new Error('no 2d context');
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, c.width, c.height).data;
      };
      const [p, q] = await Promise.all([read(x), read(y)]);
      if (p.length !== q.length) return 'pictures of two sizes';
      let n = 0;
      const box = [Infinity, Infinity, -1, -1];
      for (let i = 0; i < p.length; i += 4)
        if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2] || p[i + 3] !== q[i + 3]) {
          n++;
          const at = i / 4;
          const px = at % w;
          const py = Math.floor(at / w);
          box[0] = Math.min(box[0] ?? 0, px);
          box[1] = Math.min(box[1] ?? 0, py);
          box[2] = Math.max(box[2] ?? 0, px);
          box[3] = Math.max(box[3] ?? 0, py);
        }
      return n ? `${n} pixels apart, from (${box[0]}, ${box[1]}) to (${box[2]}, ${box[3]})` : null;
    },
    [a.toString('base64'), b.toString('base64')] as const,
  );
}

test.describe('no pixel moves at hydration', () => {
  test.skip(TARGET === 'old', 'the hand-written app is drawn by its script');
  for (const address of WRITTEN)
    test(address, async ({ browser, page }, info) => {
      test.setTimeout(10 * 60_000);
      const out: string[] = [];
      for (const [w, h] of SIZES) {
        const first = await picture(browser, address, w, h, 'held');
        const after = await picture(browser, address, w, h, 'on');
        expect(first.errors, `${address} at ${w}x${h}, first drawn`).toEqual([]);
        expect(after.errors, `${address} at ${w}x${h}, hydrated`).toEqual([]);
        const n = await apart(page, first.png, after.png);
        if (n !== null) {
          out.push(`${w}x${h}: ${n}`);
          await info.attach(`${w}x${h} first`, { path: write(info.outputPath(`${w}x${h}-first.png`), first.png) });
          await info.attach(`${w}x${h} hydrated`, {
            path: write(info.outputPath(`${w}x${h}-hydrated.png`), after.png),
          });
        }
      }
      expect(out, `${address}: the first frame and the hydrated page`).toEqual([]);
    });
});

test.describe('nothing is painted before an address the prerender did not write is drawn', () => {
  test.skip(TARGET === 'old', 'the hand-written app is drawn by its script');
  for (const address of DRAWN)
    test(address, async ({ browser, page }) => {
      test.setTimeout(10 * 60_000);
      const out: string[] = [];
      /* the client held back: nothing of the root is painted */
      {
        const held = await picture(browser, address, 1440, 900, 'held');
        expect(held.errors).toEqual([]);
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
        const blank = await context.newPage();
        await serve(blank);
        await blank.route(CLIENT, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
        await blank.goto(where(address), { waitUntil: 'load' });
        await blank.evaluate(() => document.getElementById('root')?.remove());
        const none = await blank.screenshot({ animations: 'disabled', caret: 'hide' });
        await context.close();
        const n = await apart(page, held.png, none);
        if (n !== null) out.push(`held back: ${n}`);
      }
      /* drawn: every frame painted with the root shown holds what the settled page holds */
      for (const [w, h] of SIZES) {
        const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
        const p = await context.newPage();
        const errors = await serve(p);
        await p.addInitScript(() => {
          const frames: { drawing: boolean; text: string | null }[] = [];
          Object.assign(window, { __frames: frames });
          const tick = (): void => {
            const root = document.getElementById('root');
            frames.push({
              drawing: document.documentElement.hasAttribute('data-drawing'),
              // biome-ignore lint/performance/useDomNodeTextContent: the text painted, not the text the markup holds
              text: root ? root.innerText : null,
            });
            if (frames.length < 2000 && !Object.hasOwn(window, '__stop')) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        await p.goto(where(address), { waitUntil: 'load' });
        await settled(p, 900);
        await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
        const seen = await p.evaluate(() => {
          Object.assign(window, { __stop: true });
          const frames: unknown = Reflect.get(window, '__frames');
          // biome-ignore lint/performance/useDomNodeTextContent: the text painted, not the text the markup holds
          const final = document.getElementById('root')?.innerText ?? '';
          const list = Array.isArray(frames) ? frames : [];
          const shown = list.filter((f) => !f.drawing && f.text !== null);
          const wrong = shown.findIndex((f) => f.text !== final);
          return {
            frames: list.length,
            shown: shown.length,
            wrong,
            marked: document.documentElement.hasAttribute('data-drawing'),
          };
        });
        await context.close();
        expect(errors, `${address} at ${w}x${h}`).toEqual([]);
        if (seen.marked) out.push(`${w}x${h}: still unseen once drawn`);
        else if (!seen.shown) out.push(`${w}x${h}: no frame painted`);
        else if (seen.wrong >= 0) out.push(`${w}x${h}: frame ${seen.wrong} of ${seen.shown} painted another state`);
      }
      expect(out, `${address}: what is painted`).toEqual([]);
    });

  /* the client that does not load, or throws: the page of the path is shown, as with scripts off */
  for (const how of ['not loaded', 'throws'] as const)
    test(`the client ${how}: the page of the path is shown`, async ({ page }) => {
      await serve(page);
      await page.route(CLIENT, (r) =>
        how === 'not loaded'
          ? r.abort()
          : r.fulfill({ status: 200, contentType: 'text/javascript', body: 'throw new Error("the client fails");' }),
      );
      await page.goto(url('/side/flashprove/sash?back=1'), { waitUntil: 'load' });
      await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-drawing'))).toBe(false);
      expect(
        await page.evaluate(() => getComputedStyle(document.getElementById('root') ?? document.body).visibility),
      ).toBe('visible');
    });
});
