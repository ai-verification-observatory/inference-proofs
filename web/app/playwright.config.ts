/* The cards in a real browser (web/README.md, "The cards").
   CARDS_TARGET=old serves the hash-routed app at the commit CARDS_OLD_REF (the specification of the rewrite);
   CARDS_TARGET=new (the default) serves the built app in app/dist. The tests are the same for both: they name
   screens by address (e2e/site.ts writes an address the way the target reads it). */
import { defineConfig, devices } from '@playwright/test';

const local = !process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  outputDir: 'e2e/.out',
  snapshotPathTemplate: 'e2e/.refs/{projectName}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !local,
  reporter: local ? 'list' : [['list'], ['html', { open: 'never', outputFolder: 'e2e/.report' }]],
  timeout: 60_000,
  /* The visual gate holds the appearance, not the pixels (e2e/looks.ts, by the rule of e2e/png.ts LOOK), one rule
     for every picture: a pixel is out of place when no pixel within 1 px of it in the other picture has its colour
     (within 0.2 on pixelmatch's perceptual scale, YIQ 0 to 1, Playwright's default threshold), looked at both ways;
     a picture passes with at most 0.03% of its pixels out of place (64 at least). What no one sees passes: a block
     of text a browser snaps to the next pixel row (a fractional height above it), glyphs or a card's edge rasterized
     a level apart, figures Firefox sets a thousandth larger than Chrome's table (0.022% at most). What anyone would
     see fails: a block moved by 2 px or more, a colour changed over a part, a label or a line come or gone (a label
     of a card painted out: 377 pixels, 0.11% at 390 by 844).
     Layout boxes are compared within a pixel (sweep, learn-draw), fitted sizes within 2% (card.spec), and
     hydration by e2e/png.ts STILL. */
  use: { baseURL: 'http://cards.test', contextOptions: { reducedMotion: 'no-preference' }, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      /* Chrome itself: the faces' table (src/lib/metrics.json) is its canvas */
      use: { ...devices['Desktop Chrome'], deviceScaleFactor: 1, channel: 'chrome' },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'], deviceScaleFactor: 1 } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], deviceScaleFactor: 1 } },
  ],
});
