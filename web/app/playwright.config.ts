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
  /* The visual gate is perceptual: it holds the appearance, not the pixels. A pixel counts as different when its colour
     is further than 0.2 from the reference's on pixelmatch's perceptual scale (YIQ, 0 to 1; Playwright's default,
     anti-aliased edge pixels left out), and a picture passes while at most 0.2% of its pixels differ. Below that lie
     only a glyph's edges rasterized a level apart (a card's layer drawn under a scale on its way, a fractional offset:
     0.16% at most, on the home's cards at 1024 px, invisible side by side at 4x); a card or a block moved by a pixel,
     a colour changed over a part, or a line of text added or lost changes more. Layout boxes are compared within a
     pixel (sweep, learn-draw), fitted sizes within 2% (card.spec), and hydration by e2e/png.ts STILL. */
  expect: {
    toHaveScreenshot: {
      threshold: 0.2,
      maxDiffPixelRatio: 0.002,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    },
  },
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
