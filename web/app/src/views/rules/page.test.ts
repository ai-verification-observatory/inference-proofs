/* A page of Who runs it or the glossary as it is laid out: its parts, the glossary's letters, where a definition opens,
   Autoresearch's strip. */
import { describe, expect, it } from 'vitest';
import { theBoard, words } from './fixture.test-util';
import { model } from './model';
import { firstSpot } from './page';

const m = model(theBoard, words);

describe('Who runs it', () => {
  it('the first part is headed by the page; the part the address names is marked', () => {
    const page = m.screen('about', 'ties').page;
    const first = page.list[0];
    expect(first?.t === 'item' && first.vm.name === null && first.vm.label === 'Who runs it').toBe(true);
    const ties = page.list.find((e) => e.t === 'item' && e.vm.id === 'ties');
    expect(ties?.t === 'item' && ties.vm.at).toBe(true);
  });
});

it('the glossary: each letter before its terms', () => {
  const page = m.screen('glossary', null).page;
  let letter = '';
  for (const e of page.list) {
    if (e.t === 'letter') letter = e.letter;
    if (e.t === 'term') expect(e.vm.dn.replace(/^The /, '')[0]?.toUpperCase()).toBe(letter);
  }
  expect(page.head.letters?.map((l) => l.href)).toContain('/glossary?at=S');
});

describe('where a definition opens', () => {
  it('under the page first text that links it, nowhere when none does', () => {
    const spots = m.screen('glossary', null).spots;
    expect(firstSpot(spots, 'commitment')?.startsWith('t/')).toBe(true);
    expect(firstSpot(spots, 'no-such-term')).toBeNull();
  });
  it('every term a page links opens a definition', () => {
    const linked = new Set<string>();
    for (const x of m.ref.secs)
      for (const id of [null, ...x.items.map((i) => i.id)])
        for (const sp of m.screen(x.id, id).spots) for (const t of sp.terms) linked.add(t);
    expect(linked.size).toBeGreaterThan(20);
    expect([...linked].filter((t) => !m.def(t))).toEqual([]);
  });
});

it('Autoresearch: a square of the strip carries the number of its row of the table', () => {
  const a = m.autoresearch();
  const numbered = a.mock.cells.flatMap((c, i) => (c.n ? [[i + 1, Number(c.n)]] : []));
  expect(numbered.length).toBe(a.mock.rows.length);
  for (const [i, n] of numbered) expect(n).toBe(i);
});
