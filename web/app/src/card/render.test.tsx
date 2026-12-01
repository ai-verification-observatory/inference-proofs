/* Every card the data holds, drawn on the server: no style attribute (the page's policy forbids one), the parts it
   names are the parts list's, and the label is the old card's. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { board } from '../app/board';
import { IP } from '../data/ip';
import { Note } from '../data/note';
import { View } from '../data/view';
import { widened } from '../lib/measure';
import { Card, CardWorld } from './Card';
import { type Item, parts, type Side, type Size, world } from './model';

const dir = path.resolve(__dirname, '..', '..', 'data');
const read = (n: string): unknown => JSON.parse(readFileSync(path.join(dir, `${n}.json`), 'utf8'));
const ip = IP.parse(read('ip'));
const W = world({ ip, view: View.parse(read('view')), note: Note.parse(read('note')) });
const B = board(ip);
const items: Item[] = [
  ...B.systems.map((data): Item => ({ kind: 'prover', data })),
  ...B.rungs.map((data): Item => ({ kind: 'model', data })),
  ...B.notRun.map((data): Item => ({ kind: 'notrun', data })),
  { kind: 'pile', data: { count: B.notRun.length, label: 'systems not run' } },
];
const SIZES: Size[] = ['hand', 'table', 'mini', 'plate'];
const SIDES: Side[] = ['front', 'back'];
const draw = (it: Item, size: Size, side: Side, extra: { show?: string[]; mark?: string } = {}): string =>
  renderToString(
    <CardWorld value={W}>
      <Card {...it} size={size} side={side} {...extra} />
    </CardWorld>,
  );
const nameOf = (it: Item): string => (it.kind === 'pile' ? it.data.label : it.data.id);

describe('a card drawn on the server', () => {
  for (const item of items)
    for (const size of SIZES)
      for (const side of SIDES)
        it(`${item.kind} ${nameOf(item)}, ${size}, ${side}`, () => {
          const html = draw(item, size, side);
          expect(html).not.toMatch(/\sstyle=/);
          /* the parts printed on each face are the parts list, in the order of the print */
          const faceOf = (cls: string): string[] => {
            const at = html.indexOf(`ipc-face ${cls}`);
            if (at < 0) return [];
            const next = cls === 'ipc-front' ? html.indexOf('ipc-face ipc-back') : -1;
            const body = html.slice(at, next < 0 ? undefined : next);
            return [...body.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1] ?? '');
          };
          const p = parts(W, item, size);
          expect(faceOf('ipc-front')).toEqual(p.front);
          expect(faceOf('ipc-back')).toEqual(p.back);
          /* the same markup every time: what the server writes is what the browser hydrates */
          expect(draw(item, size, side)).toBe(html);
        });
  it('every card keeps its words and line breaks where a canvas sets the type a little wider', () => {
    const plain = (html: string): string => html.replace(/ class="[^"]*"/g, '');
    const all = (w: typeof W): string[] =>
      items.flatMap((item) =>
        SIZES.flatMap((size) =>
          SIDES.map((side) =>
            plain(
              renderToString(
                <CardWorld value={w}>
                  <Card {...item} size={size} side={side} />
                </CardWorld>,
              ),
            ),
          ),
        ),
      );
    const wide = widened(() => all(world({ ip, view: View.parse(read('view')), note: Note.parse(read('note')) })));
    expect(wide).toEqual(all(W));
  });
  it('prints only the parts shown, and marks one', () => {
    const fp = items[0];
    if (!fp) throw new Error('no prover');
    const html = draw(fp, 'hand', 'front', { show: ['proving'], mark: 'proving' });
    expect(html).toMatch(/class="ipc-field is-marked" data-part="proving"/);
    expect(html).toMatch(/class="ipc-foot is-unprinted" data-part="imprint"/);
    expect(html).toMatch(/class="ipc-key" aria-hidden="true"/);
    expect(html).toMatch(/class="ipc ipc-prover v\w+ has-mark"/);
  });
  it('names itself as the old card did', () => {
    const fp = items[0];
    if (!fp) throw new Error('no prover');
    expect(draw(fp, 'table', 'front')).toContain(
      'aria-label="FlashProve on Llama 4 Maverick. Passed, 6 of 6 checks passed. Proving one reply costs 40.85× serving it."',
    );
  });
});
