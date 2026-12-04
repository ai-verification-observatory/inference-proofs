/* The share tags of a page: its picture's address, size and words, and which picture a page names: its own when the
   build holds it with the stamp the page gives, else none (the prerender then names the home's). */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { stamped } from '../src/share/png.ts';
import { HOME, page, pictureIn } from './prerender.ts';

const TEMPLATE = '<html><head><title>x</title></head><body><div id="root"></div></body></html>';
/* a PNG of 3 by 2: a header and an end */
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('0000000d49484452000000030000000208020000001216f14d', 'hex'),
  Buffer.from('0000000049454e44ae426082', 'hex'),
]);

const out = mkdtempSync(path.join(tmpdir(), 'cards-share-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));
mkdirSync(path.join(out, 'og', 'p'), { recursive: true });
writeFileSync(path.join(out, 'og', 'home.png'), PNG);
writeFileSync(path.join(out, 'og', 'p', 'one.png'), stamped(PNG, 'sha256:aa'));

describe('the picture a page names', () => {
  it('is its own when the build holds it with the page’s stamp, with the size read from the file', () => {
    const share = { file: 'og/p/one.png', alt: 'One', stamp: 'sha256:aa' };
    expect(pictureIn(out, share)).toEqual({ file: 'og/p/one.png', alt: 'One', width: 3, height: 2 });
  });
  it('is none when the picture was painted from other figures, or is missing', () => {
    expect(pictureIn(out, { file: 'og/p/one.png', alt: 'One', stamp: 'sha256:bb' })).toBeNull();
    expect(pictureIn(out, { file: 'og/p/two.png', alt: 'Two', stamp: 'sha256:aa' })).toBeNull();
  });
  it('is the home’s, which carries no stamp, for a page with none of its own', () => {
    expect(pictureIn(out, HOME)).toEqual({ file: HOME.file, alt: HOME.alt, width: 3, height: 2 });
  });
});

describe('the share tags of a page', () => {
  const p = { html: '<main>m</main>', title: 'One, Inference Proofs', description: '' };
  const picture = { file: 'og/p/one.png', alt: 'One "passed" & more', width: 2400, height: 1260 };
  const html = page(TEMPLATE, p, '/', { site: 'https://example.test', address: '/p/one', picture });
  it('name the picture for Open Graph and for X, with its size and its words', () => {
    for (const tag of [
      '<meta property="og:image" content="https://example.test/og/p/one.png">',
      '<meta property="og:image:type" content="image/png">',
      '<meta property="og:image:width" content="2400">',
      '<meta property="og:image:height" content="1260">',
      '<meta property="og:image:alt" content="One &quot;passed&quot; &amp; more">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:image" content="https://example.test/og/p/one.png">',
      '<meta name="twitter:image:alt" content="One &quot;passed&quot; &amp; more">',
    ])
      expect(html).toContain(tag);
  });
  it('are left out of the lost page, which has no address of its own', () => {
    expect(page(TEMPLATE, p, '/', null, true)).not.toContain('og:image');
  });
});
