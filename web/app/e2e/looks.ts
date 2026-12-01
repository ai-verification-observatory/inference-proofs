/* The visual gate: a picture of the page (or of a part of it) looks as its reference, by the rule of e2e/png.ts LOOK
   (playwright.config.ts says why). The reference lives where Playwright keeps a screenshot's (snapshotPathTemplate);
   a run with --update-snapshots writes it, as a run against the old app does (CARDS_TARGET=old). The picture is taken
   once the page is still: two pictures in a row the same. On a failure the reference, the picture and what is out of
   place are attached. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { LOOK, look } from './png';

export type ShotOptions = {
  /* the whole page, not the window (a page only) */
  fullPage?: boolean;
  /* a style sheet applied for the picture (what is drawn unseen, in its place) */
  style?: string | undefined;
  animations?: 'disabled' | 'allow';
};

async function still(what: Page | Locator, o: ShotOptions): Promise<Buffer> {
  const opts = {
    animations: o.animations ?? 'disabled',
    caret: 'hide',
    scale: 'css',
    ...(o.style === undefined ? {} : { style: o.style }),
  } as const;
  const take = (): Promise<Buffer> =>
    'goto' in what ? what.screenshot({ ...opts, fullPage: o.fullPage ?? false }) : what.screenshot(opts);
  let last = await take();
  for (let i = 0; i < 5; i++) {
    const next = await take();
    if (next.equals(last)) return next;
    last = next;
  }
  return last;
}

export async function looksAsReference(what: Page | Locator, name: string, o: ShotOptions = {}): Promise<void> {
  const info = test.info();
  const file = info.snapshotPath(name, { kind: 'screenshot' });
  const actual = await still(what, o);
  const update = info.config.updateSnapshots;
  if (update === 'all' || update === 'changed' || (!existsSync(file) && update === 'missing')) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, actual);
    return;
  }
  expect(existsSync(file), `${name}: no reference (run against the old app with --update-snapshots)`).toBe(true);
  const reference = readFileSync(file);
  const r = look(reference, actual);
  if (!r.sameSize || r.pixels > LOOK.pixels) {
    const base = name.replace(/\.png$/, '');
    const keep = async (what: string, body: Buffer): Promise<void> => {
      const out = info.outputPath(`${base}-${what}.png`);
      writeFileSync(out, body);
      await info.attach(`${base}-${what}.png`, { path: out, contentType: 'image/png' });
    };
    await keep('expected', reference);
    await keep('actual', actual);
    if (r.diff) await keep('diff', r.diff);
  }
  expect(r.sameSize, `${name}: the picture is the size of its reference`).toBe(true);
  expect(r.pixels, `${name}: pixels out of place (more than ${LOOK.reach} px from their colour)`).toBeLessThanOrEqual(
    LOOK.pixels,
  );
}
