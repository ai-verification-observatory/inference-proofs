/* Every card a board holds, at every size and on every side it has, named: what the build draws to check that a
   wider measure changes no word or line break (entry-server.tsx `unstable`), and what the tests draw. */
import type { Board } from '../app/board';
import type { Item, Sided } from './model';
import type { CardProps } from './props';

export type Drawn = { name: string; props: CardProps };

/* the board's items: its provers, its models, its systems not run, and the pile of those */
export function itemsOf(b: Pick<Board, 'systems' | 'rungs' | 'notRun'>): Item[] {
  return [
    ...b.systems.map((data): Item => ({ kind: 'prover', data })),
    ...b.rungs.map((data): Item => ({ kind: 'model', data })),
    ...b.notRun.map((data): Item => ({ kind: 'notrun', data })),
    { kind: 'pile', data: { count: b.notRun.length, label: 'systems not run' } },
  ];
}

const nameOf = (it: Item): string => (it.kind === 'pile' ? 'pile' : `${it.kind} ${it.data.id}`);
function sided(it: Sided): Drawn[] {
  return (['hand', 'table'] as const).flatMap((size) =>
    (['front', 'back'] as const).map((side) => ({
      name: `${nameOf(it)} ${size} ${side}`,
      props: { ...it, size, side },
    })),
  );
}

export function everyCard(items: readonly Item[]): Drawn[] {
  return items.flatMap((it): Drawn[] => {
    const small = (['mini', 'plate'] as const).map((size) => ({
      name: `${nameOf(it)} ${size}`,
      props: { ...it, size },
    }));
    if (it.kind !== 'pile') return [...sided(it), ...small];
    return [
      ...(['hand', 'table'] as const).map((size) => ({ name: `${nameOf(it)} ${size}`, props: { ...it, size } })),
      ...small,
    ];
  });
}
