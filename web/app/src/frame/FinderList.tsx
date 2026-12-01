/* What the finder lists (core.js finder.draw): the groups of what matches, the best match in hand once something is
   typed. Loaded in its own chunk (frame/Finder.tsx draws the shell). */
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { url } from '../app/nav';
import { useFrame } from '../app/store';
import type { FinderEntry } from '../app/views';
import { set, setShown } from './Finder';
import { find, tagOf } from './find';

type Props = { own: FinderEntry[]; index: () => Promise<FinderEntry[]>; card: (e: FinderEntry) => ReactNode };

export function FinderList({ own, index: load, card }: Props) {
  const text = useFrame((s) => s.finder.text);
  const active = useFrame((s) => s.finder.active);
  const [index, setIndex] = useState<FinderEntry[] | null>(null);
  useEffect(() => {
    if (!index) void load().then((more) => setIndex([...own, ...more]));
  }, [index, own, load]);
  const groups = useMemo(() => find(index ?? own, text), [index, own, text]);
  const words = text.trim().length > 0;
  setShown(groups.flatMap((g) => g.entries));
  /* the best match is in hand once something is typed */
  useEffect(() => {
    set({ active: words && groups.some((g) => g.entries.length) ? 0 : -1 });
  }, [groups, words]);
  useEffect(() => {
    if (active < 0) return;
    document.getElementById(`find-o${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  let n = 0;
  if (!groups.length)
    return (
      <div className="find-none label">
        <span>
          Nothing found for “<b className="data">{text.trim()}</b>”
        </span>
      </div>
    );
  return (
    <>
      {groups.map((g) => (
        <div className="find-g" role="group" aria-label={g.name} key={g.kind}>
          <div className="find-gh label">
            <span>{g.name}</span>
            {g.more > 0 ? <span>{g.more} more</span> : null}
          </div>
          <div className={g.cards ? 'find-cards' : 'find-rows'}>
            {g.entries.map((e) => {
              const k = n++;
              const on = k === active;
              return g.cards ? (
                <span
                  key={k}
                  className={on ? 'find-card is-on' : 'find-card'}
                  role="option"
                  id={`find-o${k}`}
                  data-n={k}
                  aria-selected={on ? 'true' : 'false'}
                >
                  {card(e)}
                </span>
              ) : (
                <a
                  key={k}
                  className={on ? 'find-row is-on' : 'find-row'}
                  role="option"
                  id={`find-o${k}`}
                  data-n={k}
                  aria-selected={on ? 'true' : 'false'}
                  tabIndex={-1}
                  href={url(e.href)}
                >
                  <b>{e.label}</b>
                  {tagOf(e, g.name) ? <span className="label">{tagOf(e, g.name)}</span> : null}
                </a>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
