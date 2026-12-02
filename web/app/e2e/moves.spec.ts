/* The moves of the rewrite, held to their contract (the owner let the time of a move change, not its quality). Each move
   is filmed in the page: at every frame the browser draws, every style attribute of the page and the place of the
   element that travels. A move
   - is at rest within 500 ms of the gesture that asks for it;
   - changes transform and opacity only, in a style written after mount (no style attribute in a page as served);
   - is drawn from where the element was in the first frame of the new screen (no flash at the place it goes to);
   - takes over from where the element is when a new gesture comes, with no jump;
   - moves one element across the page (what arrives in place rises a few px at most);
   - does not play again on Back, a reload or a resize, and is quiet under reduced motion;
   - is not missed when the engine of the moves is not in yet: it holds its first frame and leaves when it lands.
   The hand-written app moved by WAAPI and wrote nothing of its moves in the DOM: these run against the rewrite. */
import type { Page } from '@playwright/test';
import { at, expect, park, settled, TARGET, test, url, visit } from './site';

type Box = { x: number; y: number; w: number; h: number };
/* a frame: its time, the style attributes of the page, the place of the element that travels, the element (an id) and
   what its flight writes on it (its transform and its heave's) */
type Shot = { t: number; styles: [number, string][]; box: Box | null; el: number; own: string };
declare global {
  interface Window {
    film?: { shots: Shot[]; t0: number; on: boolean };
  }
}

/* starts filming: `sel` is the element that travels (looked for anew each frame: the screen changes under it) */
async function roll(page: Page, sel: string): Promise<void> {
  await page.evaluate((sel) => {
    const ids = new WeakMap<Element, number>();
    let n = 0;
    const idOf = (e: Element): number => {
      let i = ids.get(e);
      if (i == null) {
        i = ++n;
        ids.set(e, i);
      }
      return i;
    };
    const shots: Shot[] = [];
    const film = { shots, t0: performance.now(), on: true };
    window.film = film;
    /* a frame is stamped with the time the browser gives the frame (the time its moves are drawn for) */
    const shoot = (now = performance.now()): void => {
      const styles: [number, string][] = [];
      for (const e of document.querySelectorAll('#root [style]')) {
        const s = e.getAttribute('style') ?? '';
        if (s) styles.push([idOf(e), s]);
      }
      const el = document.querySelector(sel);
      const r = el?.getBoundingClientRect();
      film.shots.push({
        t: now - film.t0,
        styles,
        box: r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null,
        el: el ? idOf(el) : 0,
        own: `${el instanceof HTMLElement ? el.style.transform : ''}|${el?.querySelector<HTMLElement>('.ipc-heave')?.style.transform ?? ''}`,
      });
    };
    const tick = (now: number): void => {
      if (!film.on) return;
      shoot(now);
      requestAnimationFrame(tick);
    };
    addEventListener(
      'pointerdown',
      () => {
        film.t0 = performance.now();
      },
      { capture: true, once: true },
    );
    addEventListener(
      'keydown',
      () => {
        film.t0 = performance.now();
      },
      { capture: true, once: true },
    );
    shoot();
    requestAnimationFrame(tick);
  }, sel);
}
async function cut(page: Page, ms = 900): Promise<Shot[]> {
  await page.waitForTimeout(ms);
  return page.evaluate(() => {
    const f = window.film;
    if (!f) return [];
    f.on = false;
    return f.shots;
  });
}

/* what a style attribute writes: property -> value */
function props(style: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of style.split(';')) {
    const i = d.indexOf(':');
    if (i > 0) m.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
  }
  return m;
}
/* the properties that pass through values from frame to frame (what is animated: three values at least, where a
   state set at once, a line put under another tab, takes two), over the elements of the page */
function animated(shots: Shot[]): string[] {
  const seen = new Map<string, Set<string>>();
  for (const s of shots)
    for (const [id, style] of s.styles)
      for (const [p, v] of props(style)) {
        const k = `${id} ${p}`;
        const set = seen.get(k) ?? new Set<string>();
        set.add(v);
        seen.set(k, set);
      }
  const out = new Set<string>();
  for (const [k, vs] of seen) if (vs.size > 2) out.add(k.split(' ')[1] ?? '');
  return [...out].sort();
}
/* the elements drawn off their place by more than `px` in a frame (a translate in their style) */
function travelling(s: Shot, px: number): number {
  let n = 0;
  for (const [, style] of s.styles) {
    const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(props(style).get('transform') ?? '');
    if (m && Math.hypot(Number(m[1]), Number(m[2])) > px) n++;
  }
  return n;
}
/* how long the element that travels takes to come to rest from its first frame drawn in flight after `from` ms (to the
   last frame its flight writes anew; the time the browser takes to draw the new screen is not the move's), on the
   clock a move runs by: the time between two frames drawn, counted up to 64 ms (the engine's own step: a browser that
   stalls, as one does under a full parallel run, holds the move rather than letting it leap) */
const key = (s: Shot): string => `${s.el} ${s.own}`;
function restAfter(shots: Shot[], from: number): number {
  let clock = 0;
  let last = 0;
  let on = false;
  for (let i = 1; i < shots.length; i++) {
    const s = shots[i];
    const p = shots[i - 1];
    if (!s || !p || s.t < from) continue;
    if (!on && s.own !== '|') on = true;
    else if (on) clock += Math.min(64, s.t - p.t);
    if (on && key(s) !== key(p)) last = clock;
  }
  return last;
}
/* A move on a spring that leaves from rest only ever comes nearer the place it goes: the frames, from `i` on, where the
   element that travels is drawn farther from where it comes to rest than the frame before (by more than 1 px). A move
   that starts again from zero, or leaps, shows here. */
const gap = (a: Box, b: Box): number => Math.hypot(a.x - b.x, a.y - b.y, a.w - b.w);
function backward(shots: Shot[], i = 0): number[] {
  const at = shots.slice(i).filter((s) => s.box);
  const end = at[at.length - 1]?.box;
  if (!end) return [];
  const r = at.map((s) => (s.box ? gap(s.box, end) : 0));
  return r.filter((d, k) => k > 0 && d > (r[k - 1] ?? 0) + 1);
}

const CARD = '[data-key="card:sash"]';
test.describe('the moves', () => {
  test.skip(TARGET === 'old', 'the rewrite writes its moves in the DOM, the hand-written app did not');
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a card flies from the home to its page: from where it was, one element, transform and opacity, within 500 ms', async ({
    page,
    errors,
  }) => {
    await visit(page, '/');
    await park(page);
    const was = await page.locator(CARD).first().boundingBox();
    await roll(page, `#stage ${CARD}`);
    await page.locator(CARD).first().click();
    const shots = await cut(page);
    expect(at(page)).toBe('/p/sash');
    const after = shots.filter((s) => s.t > 0);
    /* the first frame of the new screen draws the card where it was */
    const first = after.find((s) => s.box && s.styles.length);
    expect(first?.box?.x).toBeCloseTo(was?.x ?? -1, -1);
    expect(first?.box?.y).toBeCloseTo(was?.y ?? -1, -1);
    expect(backward(after)).toEqual([]);
    expect(animated(after)).toEqual(['opacity', 'transform']);
    expect(Math.max(...after.map((s) => travelling(s, 20)))).toBe(1);
    expect(restAfter(after, 0)).toBeLessThan(500);
    expect(errors).toEqual([]);
  });

  test('sent back half way, the card comes back from where it is', async ({ page, errors }) => {
    await visit(page, '/');
    await park(page);
    await roll(page, `#stage ${CARD}`);
    await page.locator(CARD).first().click();
    await page.waitForTimeout(70);
    const sent = await page.evaluate(() => performance.now() - (window.film?.t0 ?? 0));
    await page.goBack();
    const shots = await cut(page);
    expect(at(page)).toBe('/');
    /* it takes over from where the card is drawn: the first frame of the home draws it where the last frame of the
       page did, give or take a frame of its way (it was moving); from there it only comes nearer its place */
    const k = shots.findIndex((s, i) => i > 0 && s.box && s.el !== shots[i - 1]?.el && s.t >= sent);
    const [a, b, c] = [shots[k - 2], shots[k - 1], shots[k]];
    expect(k).toBeGreaterThan(1);
    /* compared as speeds (px a ms), not as steps a frame: a busy machine draws frames at uneven intervals, and a
       step after a long frame is longer without the card going any faster; the slack is 2 px over a 60 Hz frame */
    const speed = (p: Shot, q: Shot): number => (p.box && q.box ? gap(p.box, q.box) / Math.max(1, q.t - p.t) : 0);
    if (a && b && c) expect(speed(b, c)).toBeLessThanOrEqual(1.5 * speed(a, b) + 2 / 16.7);
    expect(backward(shots, k)).toEqual([]);
    expect(restAfter(shots, sent)).toBeLessThan(500);
    expect(errors).toEqual([]);
  });

  test('Back, a reload and a resize play nothing again', async ({ page, errors }) => {
    await visit(page, '/p/sash');
    await page.locator('#stage a.crumb').first().click();
    await settled(page);
    /* Back to the page: its card flies home (the reader's gesture); nothing else of the page moves */
    await roll(page, `#stage ${CARD}`);
    await page.goBack();
    let shots = await cut(page);
    expect(at(page)).toBe('/p/sash');
    expect(Math.max(...shots.map((s) => travelling(s, 20)))).toBeLessThanOrEqual(1);
    /* a reload: the page as served, at rest from its first frame */
    await page.reload({ waitUntil: 'load' });
    await roll(page, CARD);
    shots = await cut(page, 600);
    expect(animated(shots)).toEqual([]);
    /* a resize: laid out again, nothing moves */
    await roll(page, CARD);
    await page.setViewportSize({ width: 1100, height: 800 });
    shots = await cut(page, 600);
    expect(animated(shots)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a move asked for before the engine is in is not missed: it holds its first frame and leaves when it lands', async ({
    page,
    errors,
  }) => {
    /* the engine's chunk held back 300 ms at the network */
    await page.route('**/assets/engine-*.js', async (r) => {
      await new Promise((ok) => setTimeout(ok, 300));
      await r.fallback();
    });
    await page.goto(url('/'), { waitUntil: 'load' });
    await page.waitForFunction(() => document.fonts.status === 'loaded');
    const was = await page.locator(CARD).first().boundingBox();
    await roll(page, `#stage ${CARD}`);
    await page.locator(CARD).first().click();
    const shots = await cut(page, 1200);
    expect(at(page)).toBe('/p/sash');
    const after = shots.filter((s) => s.t > 0 && s.box);
    const first = after.find((s) => s.styles.length);
    expect(first?.box?.x).toBeCloseTo(was?.x ?? -1, -1);
    expect(first?.box?.y).toBeCloseTo(was?.y ?? -1, -1);
    /* it left, and travelled (more than one place drawn), with no jump */
    expect(new Set(after.map((s) => Math.round(s.box?.x ?? 0))).size).toBeGreaterThan(4);
    expect(backward(after)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('the moves under reduced motion', () => {
  test.skip(TARGET === 'old', 'the rewrite writes its moves in the DOM, the hand-written app did not');
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } });
  test('nothing moves: a card goes to its page and is there', async ({ page, errors }) => {
    await visit(page, '/');
    await roll(page, `#stage ${CARD}`);
    await page.locator(CARD).first().click();
    const shots = await cut(page);
    expect(at(page)).toBe('/p/sash');
    expect(animated(shots)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
