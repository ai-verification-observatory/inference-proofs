/* A page of the rules as it is laid out: a rule closed and opened, the margin and the band, a flat chapter, the
   glossary, where a definition opens, Autoresearch's strip. */
import { describe, expect, it } from 'vitest';
import { crowded, theBoard, view, words } from './fixture.test-util';
import type { ItemVM, Piece } from './item';
import { model } from './model';
import { firstSpot, type SecVM, secSpots } from './page';
import type { SecId } from './sections';

const m = model(theBoard, view, words);
const sec = (id: SecId) => m.ref.sec(id);
const open = (s: SecId, id: string, M = m): { page: SecVM; vm: ItemVM } => {
  const x = M.ref.sec(s);
  const item = M.ref.findItem(x, id);
  const page = M.sec(x, x.form === 'fold' ? item : null, x.form === 'flat' ? item : null, null);
  const e = page.list.find((y) => y.t === 'item' && y.vm.id === id);
  if (e?.t !== 'item') throw new Error(id);
  return { page, vm: e.vm };
};
const laid = (rest: Piece[]): string[] =>
  rest.map((p) => {
    switch (p.t) {
      case 'row':
      case 'on':
      case 'band':
        return `${p.t}@${p.gr}`;
      case 'cells':
        return `cells/${p.span}`;
      default:
        return p.t;
    }
  });

describe('a rule of a chapter that folds', () => {
  it('closed: what it says, how the two provers stand, the mark that opens it', () => {
    const page = m.sec(sec('checks'), null, null, null);
    const e = page.list.find((y) => y.t === 'item' && y.vm.id === 'model');
    if (e?.t !== 'item') throw new Error('model');
    expect(e.vm.open).toBe(false);
    expect(laid(e.vm.rest)).toEqual(['say', 'cells/0', 'toggle']);
    const cells = e.vm.rest.find((p) => p.t === 'cells');
    expect(cells?.t === 'cells' && cells.cells.t === 'cols' ? cells.cells.cols.map((c) => c.who.id) : []).toEqual([
      'flashprove',
      'sash',
    ]);
  });
  it('opened, with a lead: the margin spans its rows, the band first, the rows after it', () => {
    const { vm } = open('checks', 'model');
    const rows = vm.rest.filter((p) => p.t === 'row').length;
    expect(laid(vm.rest).slice(0, 4)).toEqual(['say', `cells/${rows + 2}`, 'toggle', 'band@2']);
    expect(vm.rest.filter((p) => p.t === 'row').map((p) => (p.t === 'row' ? p.gr : 0))).toEqual(
      Array.from({ length: rows }, (_, i) => i + 3),
    );
    expect(vm.onward).toEqual([]);
  });
  it('opened, a rule of a reason: how many systems it holds, and the way to them', () => {
    const { vm } = open('not-run', 'licence');
    expect(vm.rest.find((p) => p.t === 'cells')).toMatchObject({ cells: { t: 'count', of: '19' } });
    expect(vm.onward[0]).toEqual({ href: '/not-run/licence', text: 'Systems not run: licence' });
  });
  it('the grades a prover stands at are ticked in its model ink', () => {
    const { vm } = open('criteria', 'weights_hidden');
    const ticked = vm.rest.flatMap((p) => (p.t === 'row' && p.row.t === 'text' ? p.row.ticks.map((t) => t.id) : []));
    expect(ticked.sort()).toEqual(['flashprove', 'sash']);
  });
});

describe('more provers than the margin has columns', () => {
  const big = model(crowded(6), view, words);
  it('no margin; the band follows the text, cut into the grades in their one order', () => {
    const { page, vm } = open('criteria', 'weights_hidden', big);
    expect(page.margin).toBe(false);
    expect(vm.rest.some((p) => p.t === 'cells')).toBe(false);
    const band = vm.rest.at(-1);
    expect(band?.t).toBe('band');
    if (band?.t !== 'band' || band.band.t !== 'grid') throw new Error('a grid');
    expect(band.band.groups.map((g) => g.label)).toEqual(['Mostly met', 'Not stated']);
    expect(band.band.groups[0]?.cells).toHaveLength(7);
  });
});

describe('a flat chapter', () => {
  it('every part open: its first row, the margin, its other rows', () => {
    const { vm } = open('order', 'position');
    expect(vm.at).toBe(true);
    expect(laid(vm.rest)).toEqual(['row@1', 'cells/1']);
  });
  it('the first part of Who runs it is headed by the page', () => {
    const page = m.sec(sec('about'), null, null, null);
    const first = page.list[0];
    expect(first?.t === 'item' && first.vm.name === null && first.vm.label === 'Who runs it').toBe(true);
  });
});

it('the glossary: each letter before its terms', () => {
  const page = m.sec(sec('glossary'), null, null, null);
  let letter = '';
  for (const e of page.list) {
    if (e.t === 'letter') letter = e.letter;
    if (e.t === 'term') expect(e.vm.dn.replace(/^The /, '')[0]?.toUpperCase()).toBe(letter);
  }
  expect(page.head.letters?.map((l) => l.href)).toContain('/glossary?at=S');
});

describe('where a definition opens', () => {
  it('under the opened rule first text that links it', () => {
    const { page } = open('checks', 'model');
    const at = firstSpot(secSpots(page), 'commitment');
    expect(at?.startsWith('model/')).toBe(true);
  });
  it('else under the page first text that links it', () => {
    const page = m.sec(sec('compare'), null, null, null);
    expect(firstSpot(secSpots(page), 'soundness')?.startsWith('the-checks/')).toBe(true);
  });
  it('nowhere, when the page holds no link to it', () => {
    const page = m.sec(sec('checks'), null, null, null);
    expect(firstSpot(secSpots(page), 'commitment')).toBeNull();
  });
  it('every term a page links opens a definition', () => {
    const linked = new Set<string>();
    const add = (sc: ReturnType<typeof m.screen>): void => {
      for (const sp of sc.spots.all) for (const t of sp.terms) linked.add(t);
    };
    add(m.screen(null, null));
    for (const x of m.ref.secs) {
      add(m.screen(x.id, null));
      for (const i of x.items) add(m.screen(x.id, i.id));
    }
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
