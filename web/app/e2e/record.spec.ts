/* Records the document title of every address from the current app into e2e/titles.ts, and says which addresses of the
   list the app writes another way. Runs only when asked:
     CARDS_TARGET=old CARDS_RECORD=1 npx playwright test --config app/playwright.config.ts record --project chromium */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADDRESSES, REWRITES } from './addresses';
import { at, expect, test, visit } from './site';

const HERE = path.dirname(fileURLToPath(import.meta.url));

test.describe('record', () => {
  test.skip(!process.env.CARDS_RECORD, 'set CARDS_RECORD=1 to record the titles');
  test.setTimeout(30 * 60_000);
  test('the titles of every address', async ({ page, errors }) => {
    const titles: Record<string, string> = {};
    const moved: string[] = [];
    for (const a of ADDRESSES) {
      await page.goto('about:blank');
      await visit(page, a.address, 150);
      if (at(page) !== a.address) moved.push(`${a.address} -> ${at(page)}`);
      titles[a.address] = await page.title();
    }
    for (const r of REWRITES) {
      await page.goto('about:blank');
      await visit(page, r.from, 150);
      if (at(page) !== r.to) moved.push(`rewrite ${r.from} -> ${at(page)} (listed ${r.to})`);
    }
    const body = Object.entries(titles)
      .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
      .join('\n');
    writeFileSync(
      path.join(HERE, 'titles.ts'),
      `/* the document title of every address, read from the current app (record.spec.ts writes this file) */\nexport const TITLES: Record<string, string> = {\n${body}\n};\n`,
    );
    console.log(moved.join('\n'));
    expect(moved).toEqual([]);
    expect(errors).toEqual([]);
  });
});
