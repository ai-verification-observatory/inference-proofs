/* The way back (plan D1): each kind of screen below a place, reached the way a reader reaches it from the place above.
     (a) the crumb leads to the screen it names. When the entry of the history before this one is that screen, the crumb
         is one step back (the history does not grow, Forward shows the screen left); else it is a move there (one entry
         more, Back shows the screen left). The focus is on the page, never lost on the body.
     (b) Esc does what the view's way up does: the crumb's move, or first the close of what is open on the screen (a
         rule opened in place closes as a click on its name does: the address is replaced).
     (c) Back then Forward put the screen back: address, heading, scroll offset.
     (d) a reload puts the screen back: address, scroll offset.
   Also: the finder holds one step of the history while open (Back closes it, the address stays); the second click of a
   double click right after a move is dropped. */
import type { Page } from '@playwright/test';
import { at, expect, follow, heading, historyLength, park, scrollY, settled, test, visit } from './site';

/* one step of the way there: a link to an address under a part of the page, or a click on an element that is no link */
type Step = { link: string; scope?: string } | { click: string; to: string };

interface Way {
  kind: string;
  start: string;
  steps: Step[];
  /* the address reached */
  here: string;
  /* the crumb's address, and whether it is one step back */
  crumb: { to: string; back: boolean } | null;
  /* where Esc leads, and whether it is one step back, a move, or the entry replaced */
  esc: { to: string; back: boolean } | { to: string; replace: true };
  /* the element that holds the focus after the crumb (or whose control does), when the view names one */
  focus?: string;
}

const WAYS: Way[] = [
  {
    kind: 'prover page',
    start: '/',
    steps: [{ click: '#stage [data-key="card:flashprove"]', to: '/p/flashprove' }],
    here: '/p/flashprove',
    crumb: { to: '/', back: true },
    esc: { to: '/', back: true },
    focus: '#stage [data-key="card:flashprove"]',
  },
  {
    kind: 'prover section',
    start: '/',
    steps: [
      { click: '#stage [data-key="card:flashprove"]', to: '/p/flashprove' },
      { click: '#stage [data-tab="cost"]', to: '/p/flashprove/cost' },
    ],
    here: '/p/flashprove/cost',
    crumb: { to: '/', back: true },
    esc: { to: '/', back: true },
  },
  {
    kind: 'model',
    start: '/',
    steps: [{ link: '/m/llama-4-maverick' }],
    here: '/m/llama-4-maverick',
    crumb: { to: '/', back: true },
    esc: { to: '/', back: true },
  },
  {
    kind: 'not run',
    start: '/',
    steps: [{ click: '#stage [data-key="pile:not-run"]', to: '/not-run' }],
    here: '/not-run',
    crumb: { to: '/', back: true },
    esc: { to: '/', back: true },
  },
  {
    kind: 'not run, a reason',
    start: '/',
    steps: [{ click: '#stage [data-key="pile:not-run"]', to: '/not-run' }, { link: '/not-run/licence' }],
    here: '/not-run/licence',
    crumb: { to: '/', back: false },
    esc: { to: '/', back: false },
  },
  {
    kind: 'not run, a card drawn',
    start: '/not-run/licence',
    steps: [{ click: '#stage .provers-minis .ipc:has-text("EZKL")', to: '/not-run/licence?s=ezkl' }],
    here: '/not-run/licence?s=ezkl',
    crumb: { to: '/', back: false },
    esc: { to: '/not-run/licence', back: true },
  },
  {
    kind: 'side by side',
    start: '/',
    steps: [{ link: '/side' }, { click: '#stage [data-key="card:flashprove"]', to: '/side/flashprove' }],
    here: '/side/flashprove',
    crumb: null,
    esc: { to: '/', back: false },
  },
  {
    kind: 'learn step',
    start: '/learn',
    steps: [{ link: '/learn/request?prover=flashprove' }],
    here: '/learn/request?prover=flashprove',
    crumb: { to: '/learn', back: true },
    esc: { to: '/learn', back: true },
  },
  {
    kind: 'article',
    start: '/learn',
    steps: [{ link: '/learn/read/method' }],
    here: '/learn/read/method',
    crumb: { to: '/learn', back: true },
    esc: { to: '/learn', back: true },
  },
  {
    kind: 'rules section',
    start: '/rules',
    steps: [{ link: '/rules/checks' }],
    here: '/rules/checks',
    crumb: { to: '/rules', back: true },
    esc: { to: '/rules', back: true },
  },
  {
    kind: 'rules item',
    start: '/rules',
    steps: [{ link: '/rules/checks/model' }],
    here: '/rules/checks/model',
    crumb: { to: '/rules', back: true },
    esc: { to: '/rules/checks', replace: true },
  },
  {
    kind: 'glossary term',
    start: '/rules',
    steps: [{ link: '/glossary' }, { link: '/glossary/adapter' }],
    here: '/glossary/adapter',
    crumb: { to: '/rules', back: true },
    esc: { to: '/rules', back: true },
  },
  {
    kind: 'autoresearch',
    start: '/',
    steps: [{ link: '/autoresearch', scope: '#foot' }],
    here: '/autoresearch',
    crumb: { to: '/', back: true },
    esc: { to: '/', back: true },
  },
  {
    kind: 'unknown address',
    start: '/nothing-here',
    steps: [],
    here: '/nothing-here',
    crumb: { to: '/', back: false },
    esc: { to: '/', back: false },
  },
];

test.use({ viewport: { width: 1440, height: 900 } });

async function arrive(page: Page, way: Way): Promise<void> {
  await visit(page, way.start);
  for (const s of way.steps) {
    if ('link' in s) await follow(page, s.link, s.scope);
    else {
      await page.locator(s.click).first().click();
      await expect.poll(() => at(page)).toBe(s.to);
      await settled(page);
    }
  }
  await park(page);
  expect(at(page)).toBe(way.here);
}

/* the screen left and the history after a move up: one step back, one entry more, or the entry replaced (Back then
   leads to the screen before the one left) */
async function wentUp(page: Page, left: string, to: Way['esc'], length: number): Promise<void> {
  await expect.poll(() => at(page)).toBe(to.to);
  await settled(page, 500);
  const focused = await page.evaluate(
    () => document.activeElement !== document.body && document.activeElement !== null,
  );
  expect(focused, 'the focus is on the page').toBe(true);
  if ('replace' in to) {
    expect(await historyLength(page), 'the entry replaced: the history does not grow').toBe(length);
    await page.goBack();
    await expect.poll(() => at(page), 'the screen left is no longer in the history').not.toBe(left);
    await page.goForward();
    await expect.poll(() => at(page)).toBe(to.to);
    return;
  }
  if (to.back) {
    expect(await historyLength(page), 'one step back: the history does not grow').toBe(length);
    await page.goForward();
  } else {
    expect(await historyLength(page), 'a move: one entry more').toBe(length + 1);
    await page.goBack();
  }
  await expect.poll(() => at(page), 'the screen left is next to it in the history').toBe(left);
}

test.describe('the way back', () => {
  for (const way of WAYS) {
    test.describe(way.kind, () => {
      if (way.crumb) {
        const crumb = way.crumb;
        test('the crumb', async ({ page, errors }) => {
          await arrive(page, way);
          /* the crumb a reader takes: one in sight (a prover's section has one in its sticky row, so the address keeps
             the section and Forward comes back to it), else the one at the head of the page, scrolled to first */
          const crumbs = page.locator('#stage .crumb');
          const seen = await crumbs.evaluateAll((cs) =>
            cs.findIndex((c) => {
              const r = c.getBoundingClientRect();
              return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight;
            }),
          );
          const c = crumbs.nth(Math.max(0, seen));
          if (seen < 0) {
            await c.scrollIntoViewIfNeeded();
            await page.waitForTimeout(300);
          }
          const left = at(page),
            length = await historyLength(page);
          if (seen >= 0) expect(left, 'a crumb in sight: the screen left is the one reached').toBe(way.here);
          await c.click();
          await wentUp(page, left, crumb, length);
          if (way.focus) {
            await page.goBack();
            await expect.poll(() => at(page)).toBe(crumb.to);
            await settled(page, 500);
            expect(
              await page
                .locator(way.focus)
                .first()
                .evaluate((n) => n.contains(document.activeElement)),
            ).toBe(true);
          }
          expect(errors).toEqual([]);
        });
      }
      test('Esc', async ({ page, errors }) => {
        await arrive(page, way);
        const length = await historyLength(page);
        await page.keyboard.press('Escape');
        await wentUp(page, way.here, way.esc, length);
        expect(errors).toEqual([]);
      });
      test(way.steps.length > 0 ? 'Back then Forward' : 'away and Back', async ({ page, errors }) => {
        await arrive(page, way);
        await page.evaluate(() =>
          window.scrollTo(0, Math.min(400, document.documentElement.scrollHeight - innerHeight)),
        );
        await page.waitForTimeout(400);
        const shown = at(page),
          h1 = await heading(page),
          y = await scrollY(page);
        if (way.steps.length > 0) {
          await page.goBack();
          await expect.poll(() => at(page)).not.toBe(shown);
          await settled(page, 300);
          await page.goForward();
        } else {
          /* typed: the entry before is not the app's. Esc moves on (the crumb would scroll the page to it first), Back
             comes back */
          await page.keyboard.press('Escape');
          await expect.poll(() => at(page)).not.toBe(shown);
          await settled(page, 300);
          await page.goBack();
        }
        await expect.poll(() => at(page)).toBe(shown);
        await settled(page, 500);
        expect(await heading(page)).toBe(h1);
        expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
        expect(errors).toEqual([]);
      });
      test('a reload', async ({ page, errors }) => {
        await arrive(page, way);
        await page.evaluate(() =>
          window.scrollTo(0, Math.min(400, document.documentElement.scrollHeight - innerHeight)),
        );
        await page.waitForTimeout(400);
        const shown = at(page),
          h1 = await heading(page),
          y = await scrollY(page);
        await page.reload();
        await settled(page, 500);
        expect(at(page)).toBe(shown);
        expect(await heading(page)).toBe(h1);
        expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
        expect(errors).toEqual([]);
      });
    });
  }
});

test.describe('the finder in the history', () => {
  test('Back closes the finder and leaves the address as it was', async ({ page, errors }) => {
    await visit(page, '/');
    await follow(page, '/m/llama-4-maverick');
    await page.evaluate(() => window.scrollTo(0, 200));
    await page.waitForTimeout(300);
    const y = await scrollY(page);
    await page.keyboard.press('/');
    await expect(page.locator('#finder')).toBeVisible();
    await expect(page.locator('#find-in')).toBeFocused();
    await page.goBack();
    await expect(page.locator('#finder')).toBeHidden();
    expect(at(page)).toBe('/m/llama-4-maverick');
    expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
    /* the next Back is the screen before, not the finder again */
    await page.goBack();
    await expect.poll(() => at(page)).toBe('/');
    await page.goForward();
    await expect.poll(() => at(page)).toBe('/m/llama-4-maverick');
    await settled(page, 300);
    await expect(page.locator('#finder')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('Esc closes the finder and gives its step of the history back', async ({ page, errors }) => {
    await visit(page, '/');
    await follow(page, '/m/llama-4-maverick');
    await page.keyboard.press('/');
    await expect(page.locator('#finder')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#finder')).toBeHidden();
    expect(at(page)).toBe('/m/llama-4-maverick');
    /* the finder's step is given back: Back is the screen before, Forward this one, finder closed */
    await page.goBack();
    await expect.poll(() => at(page)).toBe('/');
    await page.goForward();
    await expect.poll(() => at(page)).toBe('/m/llama-4-maverick');
    await settled(page, 300);
    await expect(page.locator('#finder')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('a result picked takes the finder’s step: Back leads to the screen it was opened on', async ({
    page,
    errors,
  }) => {
    await visit(page, '/');
    await follow(page, '/m/llama-4-maverick');
    await page.keyboard.press('/');
    await page.keyboard.type('glossary');
    await page.keyboard.press('Enter');
    await expect.poll(() => at(page)).toBe('/glossary');
    await settled(page, 300);
    await expect(page.locator('#finder')).toBeHidden();
    await page.goBack();
    await expect.poll(() => at(page)).toBe('/m/llama-4-maverick');
    expect(errors).toEqual([]);
  });
});

test.describe('a double click', () => {
  test('the second click right after a move is dropped; a click later is not', async ({ page, errors }) => {
    await visit(page, '/');
    const rules = page.locator('#bar a', { hasText: 'Rules' }).first();
    await page.locator('#bar a', { hasText: 'Learn' }).first().click();
    /* the second click of a double click lands on the screen the first one drew, in the frame it is drawn: sent from
       the page itself, as a reader's would come, not after a round trip of the test runner (on a busy machine one
       round trip outlasts the guard's 250 ms) */
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          const send = (): void => {
            const to = [...document.querySelectorAll('#bar a')].find((a) => a.textContent?.includes('Rules'));
            if (!(location.hash || location.pathname).endsWith('/learn') || !to) {
              requestAnimationFrame(send);
              return;
            }
            to.dispatchEvent(new MouseEvent('click', { detail: 2, button: 0, bubbles: true, cancelable: true }));
            done();
          };
          send();
        }),
    );
    await expect.poll(() => at(page)).toBe('/learn');
    await settled(page, 300);
    expect(at(page)).toBe('/learn');
    /* the same click, a while after the move: it is the reader's */
    await rules.dispatchEvent('click', { detail: 2, button: 0 });
    await expect.poll(() => at(page)).toBe('/rules');
    expect(errors).toEqual([]);
  });

  test('a real double click on a card opens its page and turns nothing', async ({ page, errors }) => {
    await visit(page, '/');
    await page.locator('#stage [data-key="card:flashprove"]').first().dblclick();
    await expect.poll(() => at(page)).toBe('/p/flashprove');
    await settled(page, 500);
    expect(at(page)).toBe('/p/flashprove');
    await expect(page.locator('#stage [data-turn]')).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
  });
});
