/* What the finder shows, for the field in the bar and the list under it: the groups that match what is typed, the
   options in the order of the list, and the option in hand. The scoring and the list are a chunk of their own
   (frame/FinderList.tsx), read once the page has stirred (`ready`, frame/listeners.ts useReadAhead) or when the finder
   opens; the views' entries are gathered when it first opens. */
import { useEffect, useState } from 'react';
import { frame, useFrame } from '../app/store';
import type { FinderEntry } from '../app/views';
import type { Group } from './find';

type Lib = typeof import('./FinderList');

export type FinderView = {
  /* the list's chunk, once read */
  lib: Lib | null;
  groups: readonly Group[];
  /* the options shown, in the order of the list: Enter and the arrows walk them */
  options: readonly FinderEntry[];
  /* the option in hand, -1 for none */
  active: number;
  text: string;
};

export function useFinder(own: FinderEntry[], index: () => Promise<FinderEntry[]>, ready: boolean): FinderView {
  const f = useFrame((s) => s.finder);
  const [lib, setLib] = useState<Lib | null>(null);
  const [more, setMore] = useState<FinderEntry[] | null>(null);
  useEffect(() => {
    if (lib || !(ready || f.open)) return;
    let live = true;
    import('./FinderList').then(
      (m) => {
        if (live) setLib(m);
      },
      /* the chunk did not load (the network): the list stays empty, and the next opening asks again */
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [lib, ready, f.open]);
  useEffect(() => {
    if (more || !f.open) return;
    let live = true;
    index().then(
      (m) => {
        if (live) setMore(m);
      },
      /* a view's definition or a data file did not load: the finder lists its own entries, and the next opening asks
         again */
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [more, f.open, index]);
  const text = f.open ? f.text : '';
  const groups = lib && f.open ? lib.find(more ? [...own, ...more] : own, text) : [];
  const options = groups.flatMap((g) => g.entries);
  /* the best match is in hand once something is typed, until the arrows or the pointer pick another */
  const best = text.trim() && options.length ? 0 : -1;
  const active = f.open && f.active !== null ? f.active : best;
  return { lib, groups, options, active, text };
}

/* the option in hand moves (the arrows, the pointer) */
export function setActive(n: number): void {
  const f = frame().finder;
  if (f.open && f.active !== n) useFrame.setState({ finder: { ...f, active: n } });
}
