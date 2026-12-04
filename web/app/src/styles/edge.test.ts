/* No block of the site carries a bar of colour along one of its sides: no card, box, quote, note or row of a list,
   and no card an edge of stock drawn under it or beside it. A cell of a grid keeps its hairline (1 px, the card's
   --hair) between it and the next. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = path.resolve(__dirname, '..');
const sheets = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css'));

/* a side border wider than a hairline */
const BORDER = /border-(?:left|inline-start)(?:-width)?:\s*(?!\s|0\b|1px\b|var\(--hair\))[^;]*;/g;
/* a shadow set inside one side only */
const INSIDE = /inset\s+(?!\s|0\s)-?[\w.()*+ -]+?\s+0\s+0\s+(?:var\(|#|rgb|currentColor)/g;

/* the parts of a value at the top level: split at a separator that is inside no bracket */
function parts(value: string, at: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && at.test(ch)) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  return cur ? [...out, cur] : out;
}
const none = (len: string | undefined): boolean => len === undefined || /^-?0(px)?$/.test(len);
const hair = (len: string | undefined): boolean => none(len) || /^-?1px$/.test(len ?? '');
/* a shadow outside the box, not blurred, moved off it by more than a hairline: an edge drawn along a side (one in the
   page's own ground is not seen: it covers what would show in a gap) */
function edges(sheet: string): string[] {
  return [...sheet.matchAll(/box-shadow:\s*([^;]+);/g)].flatMap((m) =>
    parts(m[1] ?? '', /,/)
      .map((s) => s.trim())
      .filter((s) => {
        if (/^(none|inherit|initial|unset)$/.test(s) || /(^|\s)inset(\s|$)/.test(s)) return false;
        if (s.endsWith('var(--color-night)')) return false;
        const [x, y, blur] = parts(s, /\s/).filter((t) => !/^(#|rgb|hsl|color-mix|currentColor)/.test(t));
        return none(blur) && !(hair(x) && hair(y));
      }),
  );
}

describe('a bar of colour along a side of a block', () => {
  it('is in no sheet', () => {
    expect(sheets.length).toBeGreaterThan(5);
    const found = sheets.flatMap((f) => {
      const text = readFileSync(path.join(src, f), 'utf8');
      return [...[...text.matchAll(BORDER), ...text.matchAll(INSIDE)].map((m) => m[0]), ...edges(text)].map(
        (s) => `${f}: ${s}`,
      );
    });
    expect(found).toEqual([]);
  });
  it('is found where one is written', () => {
    const bad = ['border-left: 2px solid var(--color-blue);', 'border-inline-start: var(--stroke) solid #fff;'];
    for (const b of bad) expect(b.match(BORDER), b).not.toBeNull();
    expect('box-shadow: inset 2px 0 0 var(--color-blue);'.match(INSIDE)).not.toBeNull();
    expect(edges('box-shadow:\n    0 2px 0 0 var(--side),\n    0 3px 0 0 var(--side2);')).toHaveLength(2);
    expect(
      edges('box-shadow: var(--lx, 0px) var(--ly, max(1.5px, calc(var(--u) * 0.62))) 0 0 var(--side);'),
    ).toHaveLength(1);
    expect(edges('box-shadow: 4px 0 0 #e8756d;')).toHaveLength(1);
  });
  it('is not found in a hairline, an outline or a soft shadow', () => {
    for (const ok of [
      'border-left: 1px solid var(--color-rule);',
      'border-left: var(--hair) solid var(--ink);',
      'border-left: 0;',
    ])
      expect(ok.match(BORDER), ok).toBeNull();
    expect('box-shadow: inset 0 0 0 2px var(--color-blue);'.match(INSIDE)).toBeNull();
    expect('box-shadow: inset 0 4px 0 var(--m);'.match(INSIDE)).toBeNull();
    expect(edges('box-shadow: 0 -1px 0 var(--side2);')).toEqual([]);
    expect(edges('box-shadow: 0 0 0 2px var(--color-blue);')).toEqual([]);
    expect(edges('box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);')).toEqual([]);
    expect(edges('box-shadow: inset 0 0 0 var(--bar) var(--ink), none;')).toEqual([]);
  });
});
