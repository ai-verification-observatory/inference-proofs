/* About, the glossary and Autoresearch in a real browser: a term opened in place and what it does to the address and
   the history, and the glossary's letters (Esc on these pages: keys.spec.ts). */
import type { Page } from '@playwright/test';
import { at, expect, historyLength, scrollY, settled, test, visit } from './site';

const def = (page: Page) => page.locator('#stage .rules-def');

test.describe('a term opened in place', () => {
  test('opens under its paragraph, closes with its button, the address says so', async ({ page, errors }) => {
    await visit(page, '/about');
    const term = page.locator('#stage a.term[data-term]').first();
    const id = await term.getAttribute('data-term');
    await term.click();
    await expect.poll(() => at(page)).toBe(`/about?term=${id}`);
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
    await expect.poll(() => at(page)).toBe('/about');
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
    await visit(page, '/about?term=nope');
    expect(at(page)).toBe('/about');
    await expect(def(page)).toHaveCount(0);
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
