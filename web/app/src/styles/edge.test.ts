/* No block of the site carries a bar of colour down its side: no card, box, quote, note or row of a list. A cell of a
   grid keeps its hairline (1 px, the card's --hair) between it and the next. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = path.resolve(__dirname, '..');
const sheets = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css'));

/* a side border wider than a hairline, and a shadow set inside one side only */
const BORDER = /border-(?:left|inline-start)(?:-width)?:\s*(?!\s|0\b|1px\b|var\(--hair\))[^;]*;/g;
const SHADOW = /inset\s+(?!\s|0\s)-?[\w.()*+ -]+?\s+0\s+0\s+(?:var\(|#|rgb|currentColor)/g;

describe('a bar of colour down the side of a block', () => {
  it('is in no sheet', () => {
    expect(sheets.length).toBeGreaterThan(5);
    const found = sheets.flatMap((f) => {
      const text = readFileSync(path.join(src, f), 'utf8');
      return [...text.matchAll(BORDER), ...text.matchAll(SHADOW)].map((m) => `${f}: ${m[0]}`);
    });
    expect(found).toEqual([]);
  });
  it('is found where one is written', () => {
    const bad = ['border-left: 2px solid var(--color-blue);', 'border-inline-start: var(--stroke) solid #fff;'];
    for (const b of bad) expect(b.match(BORDER), b).not.toBeNull();
    expect('box-shadow: inset 2px 0 0 var(--color-blue);'.match(SHADOW)).not.toBeNull();
    for (const ok of [
      'border-left: 1px solid var(--color-rule);',
      'border-left: var(--hair) solid var(--ink);',
      'border-left: 0;',
    ])
      expect(ok.match(BORDER), ok).toBeNull();
    expect('box-shadow: inset 0 0 0 2px var(--color-blue);'.match(SHADOW)).toBeNull();
    expect('box-shadow: inset 0 4px 0 var(--m);'.match(SHADOW)).toBeNull();
  });
});
