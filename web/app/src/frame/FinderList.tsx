/* What the finder lists: the groups of what matches, the option in hand marked. Loaded in its own chunk with the
   scoring (frame/find.ts), once the page has stirred (frame/useFinder.ts). The focus stays in the field: an option is
   never focused by the pointer (aria-activedescendant names the one in hand). A row of words is a link (with Cmd,
   Ctrl, Shift or the middle button the browser opens it in a tab); a row of cards holds the mini card the frame
   gives, and opens in a tab the same way. */
import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';
import { url } from '../app/base';
import type { FinderEntry } from '../app/views';
import { entryKey, type Group, tagOf } from './find';

export { find } from './find';

type Props = {
  groups: readonly Group[];
  text: string;
  /* the option in hand, -1 for none */
  active: number;
  card: (e: FinderEntry) => ReactNode;
  /* an option picked: its number, and whether it opens in another tab */
  onPick: (n: number, aside: boolean) => void;
  onHover: (n: number) => void;
};

/* each option's number in the order of the list (Enter and the arrows walk it) */
function numbered(groups: readonly Group[]): Array<{ g: Group; rows: Array<{ e: FinderEntry; n: number }> }> {
  let n = 0;
  return groups.map((g) => ({ g, rows: g.entries.map((e) => ({ e, n: n++ })) }));
}

const aside = (e: MouseEvent): boolean => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
/* the pointer pressed on an option leaves the focus in the field */
const keepFocus = (e: MouseEvent): void => e.preventDefault();

export function FinderList({ groups, text, active, card, onPick, onHover }: Props) {
  /* the option in hand is kept in sight in the list */
  const on = useRef<HTMLElement | null>(null);
  const hold = (el: HTMLElement | null): void => {
    on.current = el;
  };
  useEffect(() => {
    if (active >= 0) on.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  if (!groups.length)
    return (
      <div className="find-none label">
        <span>
          Nothing found for “<b className="data">{text.trim()}</b>”
        </span>
      </div>
    );
  return numbered(groups).map(({ g, rows }) => (
    <fieldset className="find-g" aria-label={g.name} key={g.kind}>
      <div className="find-gh label">
        <span>{g.name}</span>
        {g.more > 0 ? <span>{g.more} more</span> : null}
      </div>
      <div className={g.cards ? 'find-cards' : 'find-rows'}>
        {rows.map(({ e, n }) =>
          g.cards ? (
            <span
              key={entryKey(e)}
              className={n === active ? 'find-card is-on' : 'find-card'}
              role="option"
              id={`find-o${n}`}
              aria-selected={n === active}
              tabIndex={-1}
              ref={n === active ? hold : undefined}
              onPointerMove={() => onHover(n)}
              onMouseDown={keepFocus}
              onClick={(ev) => onPick(n, aside(ev))}
              onAuxClick={(ev) => {
                if (ev.button === 1) onPick(n, true);
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') onPick(n, false);
              }}
            >
              {card(e)}
            </span>
          ) : (
            <a
              key={entryKey(e)}
              className={n === active ? 'find-row is-on' : 'find-row'}
              role="option"
              id={`find-o${n}`}
              aria-selected={n === active}
              tabIndex={-1}
              href={url(e.href)}
              ref={n === active ? hold : undefined}
              onPointerMove={() => onHover(n)}
              onMouseDown={keepFocus}
              onClick={(ev) => {
                if (aside(ev)) return;
                ev.preventDefault();
                onPick(n, false);
              }}
            >
              <b>{e.label}</b>
              {tagOf(e, g.name) ? <span className="label">{tagOf(e, g.name)}</span> : null}
            </a>
          ),
        )}
      </div>
    </fieldset>
  ));
}
