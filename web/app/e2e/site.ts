/* The site under test, served to the browser with no server: every request to http://cards.test is answered from
   a folder (Playwright's route interception).

   Two targets, one suite:
     old  the hash-routed app as it was at CARDS_OLD_REF, read from git into node_modules/.cache (the specification)
     new  the built app, app/dist (npm run cards:build), served at its base path with real paths

   A test names a screen by its address, written as a path with its query: '/p/flashprove/cost', '/learn/3?prover=sash',
   '/' for the home. `at(page)` reads the address shown back in the same form, whatever the target. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WEB = path.resolve(HERE, '..', '..');
export const ROOT = path.resolve(WEB, '..');
export type Target = 'old' | 'new';
export const TARGET: Target = process.env.CARDS_TARGET === 'old' ? 'old' : 'new';
/* the last commit of the hand-written app: "web: the cards, polished" */
export const OLD_REF = process.env.CARDS_OLD_REF ?? '577e2b0edf6b97e246008b89cd112a285e46e27c';
export const BASE = '/app/';
const ORIGIN = 'http://cards.test';

/* the old app's files, read from git once (global-setup.ts calls this before any worker starts) */
export function oldTree(): string {
  const dir = path.join(WEB, 'node_modules', '.cache', 'cards-old', OLD_REF);
  if (!existsSync(path.join(dir, 'web', 'app', 'index.html'))) {
    mkdirSync(dir, { recursive: true });
    const tar = execFileSync('git', ['-C', ROOT, 'archive', OLD_REF, 'web/app', 'web/fonts', 'web/og'], {
      maxBuffer: 1 << 28,
    });
    execFileSync('tar', ['-x', '-C', dir], { input: tar });
  }
  return path.join(dir, 'web');
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

const isFile = (f: string): boolean => existsSync(f) && statSync(f).isFile();

/* the file that answers a path, as the static host does: a file, else the folder's index.html, else the 404 page. The
   query is not read: a static host serves one file a path. */
function answer(urlPath: string, target: Target): { file: string; status: number } | null {
  const web = target === 'old' ? oldTree() : WEB;
  if (urlPath.startsWith('/fonts/') || urlPath.startsWith('/og/')) {
    const f = path.join(web, urlPath);
    return isFile(f) ? { file: f, status: 200 } : null;
  }
  if (!urlPath.startsWith(BASE)) return null;
  const rest = urlPath.slice(BASE.length);
  const root = target === 'old' ? path.join(web, 'app') : path.join(WEB, 'app', 'dist');
  const f = path.join(root, rest);
  if (!f.startsWith(root)) return null;
  if (isFile(f)) return { file: f, status: 200 };
  const index = path.join(f, 'index.html');
  if (isFile(index)) return { file: index, status: 200 };
  const lost = path.join(root, '404.html');
  /* the deployment rewrites an address nothing answers to the lost page, with 200, as the hash-routed app answered */
  if (target === 'new' && isFile(lost)) return { file: lost, status: 200 };
  return null;
}

/* window.painted(node): the text of a node as a reader sees it, the text of every node shown in order (an element not
   rendered gives none, a text whose element is hidden gives none, a line break gives one; an element drawn as its
   children alone, display: contents, gives theirs). Installed in every page the suite serves. */
declare global {
  interface Window {
    painted(n: Node): string;
  }
}
function installPainted(): void {
  const painted = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) {
      const p = n.parentElement;
      return p && getComputedStyle(p).visibility !== 'visible' ? '' : (n.nodeValue ?? '');
    }
    if (n instanceof Element && getComputedStyle(n).display === 'none') return '';
    if (n instanceof HTMLBRElement) return '\n';
    return [...n.childNodes].map(painted).join('');
  };
  Object.assign(window, { painted });
}

/* the site served to a page, the target of the run by default (a test that compares the two apps serves each its own) */
export async function serve(page: Page, target: Target = TARGET): Promise<string[]> {
  const errors: string[] = [];
  await page.addInitScript(installPainted);
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console error: ${m.text().slice(0, 300)}`);
  });
  await page.route(`${ORIGIN}/**`, (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    const a = answer(p, target);
    if (!a) {
      if (!p.endsWith('favicon.ico')) errors.push(`404 ${p}`);
      return route.fulfill({ status: 404, body: 'not found' });
    }
    return route.fulfill({
      status: a.status,
      contentType: TYPES[path.extname(a.file)] ?? 'application/octet-stream',
      body: readFileSync(a.file),
    });
  });
  return errors;
}

/* an address as the target reads it */
export function url(address: string, target: Target = TARGET): string {
  const a = address.startsWith('/') ? address : `/${address}`;
  if (target === 'old') return `${ORIGIN}${BASE}index.html#${a}`;
  return `${ORIGIN}${BASE}${a.slice(1)}`;
}

/* the address shown, as a path with its query ('/' for the home) */
export function addressOf(href: string): string {
  const u = new URL(href);
  if (TARGET === 'old') {
    const h = u.hash.replace(/^#/, '');
    return h === '' ? '/' : h;
  }
  const p = u.pathname.startsWith(BASE) ? u.pathname.slice(BASE.length - 1) : u.pathname;
  const clean = p.length > 1 ? p.replace(/\/$/, '') : p;
  return clean + u.search;
}
export const at = (page: Page): string => addressOf(page.url());

/* the href attribute a link of the target writes for an address */
export function hrefOf(address: string): string {
  const a = address.startsWith('/') ? address : `/${address}`;
  return TARGET === 'old' ? `#${a}` : `${BASE}${a.slice(1)}`;
}

/* the address an href attribute of the page leads to, or null when it leaves the app or stays on the same screen (an
   anchor of the page, a file, another site) */
export function linkAddress(href: string): string | null {
  if (href === '' || (href.startsWith('#') && !href.startsWith('#/'))) return null;
  let u: URL;
  try {
    u = new URL(href, `${ORIGIN}${BASE}index.html`);
  } catch {
    return null;
  }
  if (u.origin !== ORIGIN || !u.pathname.startsWith(BASE)) return null;
  if (TARGET === 'old') return u.pathname === `${BASE}index.html` && u.hash.startsWith('#/') ? addressOf(u.href) : null;
  if (/\.[a-z0-9]+$/i.test(u.pathname)) return null;
  return addressOf(u.href);
}

/* the in-app links under a part of the page (the whole page by default), as addresses, each once */
export async function linksOf(page: Page, scope = 'body'): Promise<string[]> {
  const hrefs = await page.locator(`${scope} a[href]`).evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  const out = new Set<string>();
  for (const h of hrefs) {
    const a = linkAddress(h);
    if (a !== null) out.add(a);
  }
  return [...out];
}

/* the first visible link under scope that leads to an address */
export async function linkTo(page: Page, address: string, scope = '#stage'): Promise<Locator> {
  const all = page.locator(`${scope} a[href]`);
  const found = await all.evaluateAll((as) =>
    as.map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.getAttribute('href') ?? '', seen: r.width > 0 && r.height > 0 };
    }),
  );
  const i = found.findIndex((f) => f.seen && linkAddress(f.href) === address);
  if (i < 0) throw new Error(`no visible link to ${address} under ${scope} at ${at(page)}`);
  return all.nth(i);
}

/* go to an address as a reader who follows a link to it on the screen shown, and wait for the screen to settle */
export async function follow(page: Page, address: string, scope = '#stage', ms?: number): Promise<void> {
  const link = await linkTo(page, address, scope);
  await link.click();
  await expect.poll(() => at(page)).toBe(address);
  await settled(page, ms);
}

/* the window's scroll offset, the history's length, the heading of the screen */
export const scrollY = (page: Page): Promise<number> => page.evaluate(() => Math.round(window.scrollY));
export const historyLength = (page: Page): Promise<number> => page.evaluate(() => history.length);
export const heading = (page: Page): Promise<string> =>
  page.evaluate(() => (document.querySelector('#stage h1')?.textContent ?? '').trim());

/* the mouse taken off the page, so that nothing is left hovered */
export async function park(page: Page): Promise<void> {
  const v = page.viewportSize();
  await page.mouse.move((v?.width ?? 400) - 1, (v?.height ?? 400) - 1);
}

/* the screen is drawn: the faces are in, the stage holds something, and what plays on arrival has ended */
export async function settled(page: Page, ms = 700): Promise<void> {
  await page.waitForFunction(() => {
    const s = document.getElementById('stage');
    return document.fonts.status === 'loaded' && !!s && s.childElementCount > 0;
  });
  await page.waitForTimeout(ms);
}

/* go to an address as a reader who types it */
export async function visit(page: Page, address: string, ms?: number, target: Target = TARGET): Promise<void> {
  await page.goto(url(address, target), { waitUntil: 'load' });
  await settled(page, ms);
}

type Fixtures = { errors: string[] };
export const test = base.extend<Fixtures>({
  errors: async ({ page }, use) => {
    const errors = await serve(page);
    await use(errors);
  },
});
export { expect };

export const SIZES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;
