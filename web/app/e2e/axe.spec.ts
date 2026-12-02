/* Accessibility: axe (axe-core, the engine of @axe-core/playwright) on one address of every kind of screen, as a reader
   who types it, at 1440 by 900 and at 390 by 844. A violation of impact 'serious' or 'critical' fails the screen. A rule
   the hand-written app already breaks on a screen is kept as it is for parity: it is left out for that kind of screen
   only, with the bug it is filed as (BUGS.md).

   axe is run in the page as @axe-core/playwright runs it (its source evaluated, then axe.run), not through AxeBuilder:
   that package types its page against another copy of playwright-core than @playwright/test's. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { AxeResults } from 'axe-core';
import { byKind, KINDS, type Kind } from './addresses';
import { expect, test, visit } from './site';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/* rules the hand-written app breaks (axe 4.14, the same nodes in both apps), the kinds of screen it breaks them on, and
   the bug each is filed as in BUGS.md. With `nodes`, the rule still runs and only the nodes under that selector are
   left out. */
const KNOWN: ReadonlyArray<{ rule: string; kinds: readonly Kind[] | 'all'; bug: string; nodes?: string }> = [
  /* BUGS.md 24: a card (its name is its aria-label, its print is more): the visible text is not part of the
     accessible name */
  { rule: 'label-content-name-mismatch', kinds: 'all', bug: '24', nodes: '.ipc' },
  /* BUGS.md 25: a system not run, its card in hand (the name on the card's front) */
  { rule: 'color-contrast', kinds: ['not-run-card'], bug: '25' },
  /* BUGS.md 26: side by side, the row of the ends: role=row holds a span with no role */
  { rule: 'aria-required-children', kinds: ['side-two'], bug: '26' },
  /* BUGS.md 27: the code of autoresearch scrolls across on a phone and takes no focus */
  { rule: 'scrollable-region-focusable', kinds: ['autoresearch'], bug: '27' },
];
const knownOn = (kind: Kind) => KNOWN.filter((k) => k.kinds === 'all' || k.kinds.includes(kind));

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
        const known = knownOn(kind);
        const off = Object.fromEntries(known.filter((k) => !k.nodes).map((k) => [k.rule, { enabled: false }]));
        const skip = Object.fromEntries(known.flatMap((k) => (k.nodes ? [[k.rule, k.nodes]] : [])));
        await page.evaluate(AXE);
        const found = await page.evaluate<
          AxeResults['violations'],
          { rules: Record<string, { enabled: boolean }>; skip: Record<string, string> }
        >(
          async ({ rules, skip }) =>
            (await window.axe.run(document, { rules })).violations.map((v) => {
              const sel = skip[v.id];
              if (!sel) return v;
              const kept = v.nodes.filter((n) => {
                const t = n.target[0];
                const el = typeof t === 'string' ? document.querySelector(t) : null;
                return !el?.closest(sel);
              });
              return { ...v, nodes: kept };
            }),
          { rules: off, skip },
        );
        const bad = found
          .filter((v) => (v.impact === 'serious' || v.impact === 'critical') && v.nodes.length > 0)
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
