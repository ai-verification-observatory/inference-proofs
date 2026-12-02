/* Accessibility: axe (axe-core, the engine of @axe-core/playwright) on one address of every kind of screen, as a reader
   who types it, at 1440 by 900 and at 390 by 844. A violation of impact 'serious' or 'critical' fails the screen; every
   rule runs on every screen.

   axe is run in the page as @axe-core/playwright runs it (its source evaluated, then axe.run), not through AxeBuilder:
   that package types its page against another copy of playwright-core than @playwright/test's. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { AxeResults } from 'axe-core';
import { byKind, KINDS } from './addresses';
import { expect, test, visit } from './site';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

const SIZES = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
] as const;

for (const size of SIZES)
  test.describe(`axe at ${size.width} by ${size.height}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    for (const kind of KINDS) {
      const first = byKind(kind)[0];
      if (!first) continue;
      test(`${kind}: ${first.address}`, async ({ page, errors }) => {
        await visit(page, first.address, 900);
        /* the page's own errors; axe's own (WebKit's canvas, read for contrast) are not the page's */
        expect(errors).toEqual([]);
        await page.evaluate(AXE);
        const found = await page.evaluate<AxeResults['violations']>(
          async () => (await window.axe.run(document)).violations,
        );
        const bad = found
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
        expect(bad, `axe on ${first.address}`).toEqual([]);
      });
    }
  });

declare global {
  interface Window {
    axe: typeof import('axe-core');
  }
}
