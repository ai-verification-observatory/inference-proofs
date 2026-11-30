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
  expect: {
    toHaveScreenshot: { maxDiffPixels: 0, threshold: 0.1, animations: 'disabled', caret: 'hide', scale: 'css' },
  },
  use: { baseURL: 'http://cards.test', contextOptions: { reducedMotion: 'no-preference' }, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], deviceScaleFactor: 1, ...(local ? { channel: 'chrome' } : {}) },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'], deviceScaleFactor: 1 } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], deviceScaleFactor: 1 } },
  ],
});
