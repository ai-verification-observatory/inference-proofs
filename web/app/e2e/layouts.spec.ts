/* Compare's two views, one switch: Plot leads to the axes shown, else to the axes last drawn, else to the first axes. */
import { expect, hrefOf, test, visit } from './site';

test.use({ viewport: { width: 1440, height: 900 } });

const axesLink = '#stage .provers-seg [data-seg="axes"]';

test('on the axes, Plot leads to the axes shown, and still does from Versus', async ({ page, errors }) => {
  await visit(page, '/axes/proof/verify');
  await expect(page.locator(axesLink)).toHaveAttribute('href', hrefOf('/axes/proof/verify'));
  await page.locator('#stage .provers-seg [data-seg="side"]').click();
  await expect(page.locator(axesLink)).toHaveAttribute('href', hrefOf('/axes/proof/verify'));
  expect(errors).toEqual([]);
});

test('before any axes are drawn, Plot leads to the first axes', async ({ page, errors }) => {
  await visit(page, '/side');
  await expect(page.locator(axesLink)).toHaveAttribute('href', hrefOf('/axes/size/proving'));
  expect(errors).toEqual([]);
});
