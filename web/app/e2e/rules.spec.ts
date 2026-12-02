/* Rules, Who runs it, the glossary and Autoresearch in a real browser (js/rules.js is the specification): what opens in
   place and what it does to the history, where the page stands after each move, the way back. The same tests run
   against the old app (CARDS_TARGET=old) and the new one. */
import type { Page } from '@playwright/test';
import { at, expect, historyLength, scrollY, settled, test, visit } from './site';

const press = async (page: Page, key: string, ms = 500): Promise<void> => {
  await page.keyboard.press(key);
  await page.waitForTimeout(ms);
};
const def = (page: Page) => page.locator('#stage .rules-def');

test.describe('a rule opened in place', () => {
  test('opens and closes without a step of the history', async ({ page, errors }) => {
    await visit(page, '/rules/checks');
    const n = await historyLength(page);
    await page.locator('.rules-item[data-item="model"] h2 a').click();
    await expect.poll(() => at(page)).toBe('/rules/checks/model');
    await expect(page.locator('.rules-item[data-item="model"]')).toHaveClass(/is-open/);
    await expect(page.locator('.rules-item[data-item="model"] .rules-hb')).toBeVisible();
    await page.locator('.rules-item[data-item="prompt"] h2 a').click();
    await expect.poll(() => at(page)).toBe('/rules/checks/prompt');
    await expect(page.locator('.rules-item.is-open')).toHaveCount(1);
    await page.locator('.rules-item[data-item="prompt"] h2 a').click();
    await expect.poll(() => at(page)).toBe('/rules/checks');
    await expect(page.locator('.rules-item.is-open')).toHaveCount(0);
    expect(await historyLength(page)).toBe(n);
    expect(errors).toEqual([]);
  });

  test('keeps the row acted on where it was', async ({ page, errors }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, '/rules/checks');
    const row = page.locator('.rules-item[data-item="reply"]');
    await row.scrollIntoViewIfNeeded();
    const top = await row.evaluate((n) => n.getBoundingClientRect().top);
    await row.locator('h2 a').click();
    await expect.poll(() => at(page)).toBe('/rules/checks/reply');
    await settled(page, 500);
    expect(Math.abs((await row.evaluate((n) => n.getBoundingClientRect().top)) - top)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('an address that names a rule opens it and brings it under the band', async ({ page, errors }) => {
    await visit(page, '/rules/checks/fidelity');
    await expect(page.locator('.rules-item[data-item="fidelity"]')).toHaveClass(/is-open/);
    expect(await scrollY(page)).toBeGreaterThan(0);
    const top = await page.locator('.rules-item[data-item="fidelity"]').evaluate((n) => n.getBoundingClientRect().top);
    const band = await page.locator('.rules-band').evaluate((n) => n.getBoundingClientRect().bottom);
    expect(Math.abs(top - band - 12)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });
});

test.describe('a term opened in place', () => {
  test('opens under its paragraph, closes with its button, the address says so', async ({ page, errors }) => {
    await visit(page, '/rules/criteria');
    const term = page.locator('#stage a.term[data-term]').first();
    const id = await term.getAttribute('data-term');
    await term.click();
    await expect.poll(() => at(page)).toBe(`/rules/criteria?term=${id}`);
    await expect(def(page)).toHaveCount(1);
    await expect(def(page)).toHaveAttribute('data-def', id ?? '');
    await expect(term).toHaveAttribute('aria-expanded', 'true');
    /* under the paragraph that names it */
    expect(
      await term.evaluate(
        (a, d) => !!d && !!(a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING),
        await def(page).elementHandle(),
      ),
    ).toBe(true);
    await page.locator('.rules-defx').click();
    await expect.poll(() => at(page)).toBe('/rules/criteria');
    await expect(def(page)).toHaveCount(0);
    await expect(term).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('a second term closes the first in the same move', async ({ page, errors }) => {
    await visit(page, '/glossary');
    const terms = page.locator('#stage .rules-item.is-term a.term');
    await terms.nth(0).click();
    await expect(def(page)).toHaveCount(1);
    await terms.nth(4).click();
    await expect(def(page)).toHaveCount(1);
    await expect(def(page)).toHaveAttribute('data-def', (await terms.nth(4).getAttribute('data-term')) ?? '');
    expect(errors).toEqual([]);
  });

  test('opened by the address, in sight', async ({ page, errors }) => {
    await visit(page, '/about?term=pinned-commit');
    await expect(def(page)).toHaveCount(1);
    await expect(def(page)).toBeInViewport();
    expect(errors).toEqual([]);
  });

  test('an unknown term is dropped from the address', async ({ page, errors }) => {
    await visit(page, '/rules/checks?term=nope');
    expect(at(page)).toBe('/rules/checks');
    await expect(def(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a term the page holds no link to is dropped from the address', async ({ page, errors }) => {
    await visit(page, '/rules/checks?term=commitment');
    expect(at(page)).toBe('/rules/checks');
    await expect(def(page)).toHaveCount(0);
    await visit(page, '/rules/checks/model?term=commitment');
    expect(at(page)).toBe('/rules/checks/model?term=commitment');
    await expect(def(page)).toHaveAttribute('data-def', 'commitment');
    expect(errors).toEqual([]);
  });
});

test.describe('the glossary letters', () => {
  test('a term opened and closed keeps the letter in the address', async ({ page, errors }) => {
    await visit(page, '/glossary?at=S');
    const term = page.locator('#rules-l-S ~ .rules-item a.term[data-term]').first();
    const id = await term.getAttribute('data-term');
    await term.click();
    await expect.poll(() => at(page)).toBe(`/glossary?term=${id}&at=S`);
    await expect(def(page)).toHaveCount(1);
    await page.locator('.rules-defx').click();
    await expect.poll(() => at(page)).toBe('/glossary?at=S');
    await expect(def(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a letter is a replace, and the same letter twice brings the page back to it', async ({ page, errors }) => {
    await visit(page, '/glossary');
    const n = await historyLength(page);
    const s = page.locator('.rules-letters a', { hasText: /^S$/ });
    await s.click();
    await expect.poll(() => at(page)).toBe('/glossary?at=S');
    await settled(page, 600);
    const y = await scrollY(page);
    expect(y).toBeGreaterThan(1000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await s.click();
    await settled(page, 600);
    expect(Math.abs((await scrollY(page)) - y)).toBeLessThanOrEqual(2);
    expect(await historyLength(page)).toBe(n);
    expect(errors).toEqual([]);
  });
});

test.describe('the way back', () => {
  test('a chapter is a step: Back returns to the chapter left, where it was', async ({ page, errors }) => {
    await visit(page, '/rules/checks');
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(400);
    const y = await scrollY(page);
    /* the mouse pressed where the link is drawn, as a reader clicks: the page does not move before the click lands
       (a locator's click first scrolls the link into view by Playwright's own means, which in WebKit moves a link of
       the sticky row 16 px: no browser does that for a reader's click) */
    const box = await page.locator('.rules-secs a[data-s="order"]').boundingBox();
    if (!box) throw new Error('the chapter is not drawn');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => at(page)).toBe('/rules/order');
    await settled(page, 500);
    expect(await scrollY(page)).toBe(0);
    await page.goBack();
    await expect.poll(() => at(page)).toBe('/rules/checks');
    await settled(page, 500);
    expect(await scrollY(page)).toBe(y);
    expect(errors).toEqual([]);
  });

  test('Esc closes a term, then the rule, then goes where the crumb goes', async ({ page, errors }) => {
    await visit(page, '/rules/checks/model');
    const n = await historyLength(page);
    await page.locator('.rules-item.is-open a.term').first().click();
    await expect(def(page)).toHaveCount(1);
    await press(page, 'Escape');
    await expect.poll(() => at(page)).toBe('/rules/checks/model');
    await expect(def(page)).toHaveCount(0);
    await press(page, 'Escape');
    await expect.poll(() => at(page)).toBe('/rules/checks');
    await expect(page.locator('.rules-item.is-open')).toHaveCount(0);
    expect(await historyLength(page)).toBe(n);
    await press(page, 'Escape');
    await expect.poll(() => at(page)).toBe('/rules');
    expect(errors).toEqual([]);
  });

  test('the line under the chapter shown', async ({ page, errors }) => {
    await visit(page, '/rules/figures');
    const a = await page.locator('.rules-secs a[aria-current="page"]').evaluate((n) => {
      const r = n.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.width)];
    });
    const l = await page.locator('.rules-secs-on').evaluate((n) => {
      const r = n.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.width), getComputedStyle(n).opacity];
    });
    expect(l).toEqual([a[0], a[1], '1']);
    expect(errors).toEqual([]);
  });
});
