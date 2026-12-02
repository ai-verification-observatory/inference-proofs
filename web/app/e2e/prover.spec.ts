/* A prover's page: what the reader's gestures leave in the address and on the page, the same in the old app and the
   new one (CARDS_TARGET=old or new). Everything on the page replaces the address; Back, Forward and a reload put the
   card on its side and the folds open as they were. */
import type { Page } from '@playwright/test';
import { at, clickPart, expect, settled, test, visit } from './site';

test.use({ viewport: { width: 1440, height: 900 } });

const state = (page: Page) =>
  page.evaluate(() => ({
    tab: document.querySelector('.prover-tabs a[aria-current]')?.getAttribute('data-tab') ?? null,
    side: document.querySelector('.prover-held .ipc')?.getAttribute('data-side'),
    pressed: document.querySelector('[data-turn]')?.getAttribute('aria-pressed'),
    open: [...document.querySelectorAll<HTMLDetailsElement>('.prover-fold')]
      .filter((d) => d.open)
      .map((d) => d.dataset['item'])
      .sort(),
    crit: [...document.querySelectorAll('.prover-cr.is-open')].map((n) => n.getAttribute('data-crit')),
  }));

test('a reader on a prover’s page: rail, folds, criteria, the turn, the way back', async ({ page, errors }) => {
  await visit(page, '/');
  await page.click('#stage [data-key="card:flashprove"]');
  await settled(page, 900);
  expect(at(page)).toBe('/p/flashprove');
  const length = await page.evaluate(() => history.length);

  /* a part of the card leads to its row on the page; the rail follows */
  await clickPart(page, '.prover-held .ipc-front [data-part="verify-time"]');
  await expect.poll(() => at(page)).toBe('/p/flashprove/cost');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => at(page)).toBe('/p/flashprove');

  /* a tab of the rail */
  await page.click('[data-tab="cost"]');
  await expect.poll(() => at(page)).toBe('/p/flashprove/cost');
  await page.waitForTimeout(600);
  expect((await state(page)).tab).toBe('cost');

  /* scrolled on, the address follows the section in view */
  await page.evaluate(() => {
    const n = document.querySelector('.prover-sec[data-sec="fidelity"]');
    if (n) window.scrollTo(0, n.getBoundingClientRect().top + scrollY - 100);
  });
  await expect.poll(() => at(page)).toBe('/p/flashprove/fidelity');

  /* a fold opened by the reader */
  await page.click('.prover-fold[data-item="fidelity/copies"] summary');
  await expect.poll(() => at(page)).toBe('/p/flashprove/fidelity/copies');

  /* a criterion opened; the fold stays open as the address moves on */
  await page.click('[data-tab="criteria"]');
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria');
  await page.waitForTimeout(600);
  await page.click('.prover-cr[data-crit="fidelity"] .prover-cr-t');
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria/fidelity');
  expect(await state(page)).toMatchObject({ crit: ['fidelity'], open: ['fidelity/copies'] });

  /* the turn rides in the address */
  await page.keyboard.press('f');
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria/fidelity?back=1');
  expect(await state(page)).toMatchObject({ side: 'back', pressed: 'true' });
  expect(await page.evaluate(() => history.length)).toBe(length);

  /* a link inside the page keeps the side the card shows, and opens the row at its evidence */
  await page.click('.prover-cr[data-crit="integrity"] .prover-counts a');
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria/integrity-evidence?back=1');
  await page.waitForTimeout(800);
  expect(await state(page)).toMatchObject({
    side: 'back',
    crit: ['integrity'],
    open: ['criteria/integrity-evidence', 'fidelity/copies'],
  });

  /* Back and Forward */
  await page.goBack();
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria/fidelity?back=1');
  await page.waitForTimeout(500);
  expect(await state(page)).toMatchObject({ side: 'back', crit: ['fidelity'] });
  await page.goForward();
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria/integrity-evidence?back=1');
  await page.waitForTimeout(500);
  expect(await state(page)).toMatchObject({ side: 'back', crit: ['integrity'] });

  /* a reload: the card on its back, the row and its evidence open */
  await page.reload();
  await settled(page, 1000);
  expect(await state(page)).toMatchObject({
    tab: 'criteria',
    side: 'back',
    pressed: 'true',
    crit: ['integrity'],
    open: ['criteria/integrity-evidence'],
  });

  /* the button turns it back; Esc goes up */
  await page.click('[data-turn]');
  await expect.poll(() => at(page)).toBe('/p/flashprove/criteria/integrity-evidence');
  await page.keyboard.press('Escape');
  await expect.poll(() => at(page)).toBe('/');
  expect(errors).toEqual([]);
});

test('a fold closed by the reader drops its item from the address', async ({ page, errors }) => {
  await visit(page, '/p/sash/statement/claim-card');
  await settled(page, 900);
  expect((await state(page)).open).toEqual(['statement/claim-card']);
  await page.click('.prover-fold[data-item="statement/claim-card"] summary');
  await expect.poll(() => at(page)).toBe('/p/sash/statement');
  expect((await state(page)).open).toEqual([]);
  expect(errors).toEqual([]);
});

/* The way back from a section: the crumb leads the sticky row, beside the tabs, at a desktop's width and on a phone
   (where the name strip rides over the row). From a section scrolled into, the keyboard reaches it from a tab without
   the page moving, and it leads to the provers in one step back; Forward returns to the section, scrolled as it was. */
for (const size of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
] as const)
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test('the crumb of the sticky row, from a section', async ({ page, errors, browserName }) => {
      await visit(page, '/');
      await page.click('#stage [data-key="card:flashprove"]');
      await expect.poll(() => at(page)).toBe('/p/flashprove');
      await settled(page, 900);
      const length = await page.evaluate(() => history.length);
      await page.evaluate(() => {
        const n = document.querySelector('.prover-sec[data-sec="fidelity"]');
        if (n) window.scrollTo(0, n.getBoundingClientRect().top + scrollY - 100);
      });
      await expect.poll(() => at(page)).toBe('/p/flashprove/fidelity');
      await page.waitForTimeout(600);
      const y = await page.evaluate(() => Math.round(scrollY));
      const crumb = page.locator('#stage .prover-rail .crumb');
      await expect(crumb).toBeInViewport();
      await expect(crumb).toHaveText('Provers');

      /* the keyboard: back from the first tab to the crumb, the page still (Firefox puts the row of tabs, which scrolls
         on a phone, in the tab order on the way) */
      await page.focus('#stage [data-tab="criteria"]');
      const back = browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab';
      await page.keyboard.press(back);
      if (await page.evaluate(() => document.activeElement?.classList.contains('prover-tabs')))
        await page.keyboard.press(back);
      await expect(crumb).toBeFocused();
      expect(await page.evaluate(() => Math.round(scrollY))).toBe(y);
      expect(at(page)).toBe('/p/flashprove/fidelity');

      /* it leads to the provers, one step back */
      await page.keyboard.press('Enter');
      await expect.poll(() => at(page)).toBe('/');
      await settled(page, 500);
      expect(await page.evaluate(() => history.length)).toBe(length);

      /* Forward: the section, as it was */
      await page.goForward();
      await expect.poll(() => at(page)).toBe('/p/flashprove/fidelity');
      await settled(page, 600);
      expect((await state(page)).tab).toBe('fidelity');
      expect(Math.abs((await page.evaluate(() => Math.round(scrollY))) - y)).toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
    });
  });
