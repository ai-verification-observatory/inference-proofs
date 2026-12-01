/* No pixel moves at hydration. At each size, a page is taken as the browser first draws it, before the client runs,
   and again once it is hydrated and has settled: the two pictures must be the same, pixel for pixel. An address with
   no query is drawn with JavaScript off; an address with a query is drawn with the client's bundle held back (hop.js,
   the page's first script, runs: it sends the browser to the page of the query, vite/prerender.ts). A page that lands
   on a part of itself after load (a reason of the systems not run, a letter of the glossary: the old app's way) is
   compared at its top. */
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

/* every kind of screen of the Provers views, and a prover's page on its back, at every size; the addresses with a query
   of Learn and the rules, whose screens lay out their own drawing (their views), at the size the prerender draws them */
const WIDE = SIZES.filter(([w, h]) => w === 1440 && h === 900);
const ADDRESSES: ReadonlyArray<readonly [string, ReadonlyArray<readonly [number, number]>]> = [
  ['/', SIZES],
  ['/?order=size', SIZES],
  ['/?open=llama-4-maverick', SIZES],
  ['/side', SIZES],
  ['/side/flashprove', SIZES],
  ['/side/flashprove/sash', SIZES],
  ['/side/flashprove/sash?back=1', SIZES],
  ['/not-run', SIZES],
  ['/not-run/licence', SIZES],
  ['/not-run/licence?s=ezkl', SIZES],
  ['/m/llama-4-maverick', SIZES],
  ['/m/gpt-2', SIZES],
  ['/p/flashprove?back=1', SIZES],
  ['/learn?prover=sash', WIDE],
  ['/learn/proving?prover=sash', WIDE],
  ['/learn/integrity?prover=flashprove&open=rule', WIDE],
  ['/learn/model-check?prover=sash', WIDE],
  ['/learn/read/method?from=proving&prover=sash', WIDE],
  ['/about?term=pinned-commit', WIDE],
  ['/glossary?at=S', WIDE],
];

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
    await page.route('**/app/assets/*.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.goto(url(address), { waitUntil: 'load' });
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
  for (const [address, sizes] of ADDRESSES)
    test(address, async ({ browser, page }, info) => {
      test.setTimeout(10 * 60_000);
      const how = address.includes('?') ? 'held' : 'off';
      const out: string[] = [];
      for (const [w, h] of sizes) {
        const first = await picture(browser, address, w, h, how);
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
