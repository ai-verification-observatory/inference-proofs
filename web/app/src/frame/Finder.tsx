/* The finder: the field in the bar and the list under it. It opens on a key typed in the field, on the down arrow, on a
   click, on "/" or Cmd K; never on focus alone. While open it holds one step of the history (app/navigator.ts), so
   Back closes it and leads nowhere else. Enter opens the option in hand. What it shows is frame/useFinder.ts's. */
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react';
import { url } from '../app/base';
import { closeFinder, go, openFinder } from '../app/nav';
import { arrive, SWAP } from '../app/spring';
import { useFrame } from '../app/store';
import type { FinderEntry } from '../app/views';
import { focusStage } from './arrival';
import { type FinderView, setActive } from './useFinder';

/* an option picked: its address opened, here or in another tab */
function pick(view: FinderView, n: number, aside = false): void {
  const e = view.options[n];
  if (!e) return;
  if (aside) window.open(url(e.href), '_blank', 'noopener');
  else go(e.href);
}

function keyDown(e: KeyboardEvent<HTMLElement>, view: FinderView, open: boolean): void {
  const count = view.options.length;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!open) openFinder();
    else if (count) setActive((view.active + 1) % count);
    return;
  }
  /* the field focused and closed (a reader who tabbed to it): Enter opens the list, Esc gives the keys back to the page */
  if (!open) {
    if (e.key === 'Enter') {
      e.preventDefault();
      openFinder();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (e.target instanceof HTMLElement) e.target.blur();
      focusStage();
    }
    return;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (count) setActive((view.active - 1 + count) % count);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (view.active >= 0) pick(view, view.active);
    else if (count && view.text.trim()) pick(view, 0);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeFinder();
  } else if (e.key === 'Tab') closeFinder({ silent: true, keepFocus: true });
}

/* the field, in the bar. A click anywhere on it (its glass, its padding) opens the finder, or brings the focus back to
   the field. Its keys are the text field's (the close button's are the button's own). */
export function FinderField({ view }: { view: FinderView }) {
  const open = useFrame((s) => s.finder.open);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open && document.activeElement !== input.current) input.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <search
      className="find"
      onClick={() => {
        if (!open) openFinder();
        else if (document.activeElement !== input.current) input.current?.focus();
      }}
      onKeyDown={(e) => {
        if (e.target === input.current) keyDown(e, view, open);
      }}
    >
      <svg className="find-i" viewBox="0 0 16 16" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          d="M10.6 10.6 15 15M6.8 12.1a5.3 5.3 0 1 0 0-10.6 5.3 5.3 0 0 0 0 10.6Z"
        />
      </svg>
      <input
        ref={input}
        id="find-in"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="find-list"
        aria-autocomplete="list"
        aria-activedescendant={open && view.active >= 0 ? `find-o${view.active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Search provers, rules, glossary"
        aria-label="Search provers, models, rules, and glossary"
        value={view.text}
        onChange={(e) => openFinder(e.target.value)}
      />
      <span className="kbd find-k" aria-hidden="true">
        /
      </span>
      <button
        className="find-x"
        type="button"
        aria-label="Close search"
        onClick={(e) => {
          e.stopPropagation();
          closeFinder();
        }}
      >
        <span className="kbd" aria-hidden="true">
          esc
        </span>
        <svg viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" fill="none" />
        </svg>
      </button>
    </search>
  );
}

/* the list, under the bar, over a scrim that closes it. The page behind does not scroll: the scrim takes the wheel and
   the finger; the list keeps its own scroll. */
export function Finder({ view, card }: { view: FinderView; card: (e: FinderEntry) => ReactNode }) {
  const open = useFrame((s) => s.finder.open);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open && list.current) arrive(list.current, { o: 0, y: -8 }, { feel: SWAP });
  }, [open]);
  useEffect(() => {
    const fd = box.current;
    const l = list.current;
    const sc = scrim.current;
    if (!fd || !l || !sc) return;
    const wheel = (e: WheelEvent): void => {
      const max = l.scrollHeight - l.clientHeight;
      const inList = e.target instanceof Node && l.contains(e.target);
      if (!inList || max <= 0 || (e.deltaY < 0 && l.scrollTop <= 0) || (e.deltaY > 0 && l.scrollTop >= max - 1))
        e.preventDefault();
    };
    const touch = (e: TouchEvent): void => e.preventDefault();
    fd.addEventListener('wheel', wheel, { passive: false });
    sc.addEventListener('touchmove', touch, { passive: false });
    return () => {
      fd.removeEventListener('wheel', wheel);
      sc.removeEventListener('touchmove', touch);
    };
  }, []);
  const List = view.lib?.FinderList;
  return (
    <div className="finder" id="finder" hidden={!open} ref={box}>
      <button
        className="find-scrim"
        type="button"
        tabIndex={-1}
        aria-label="Close search"
        ref={scrim}
        onClick={() => closeFinder()}
      />
      <div className="find-list scroll" id="find-list" role="listbox" aria-label="Search results" ref={list}>
        {/* the answer to what is typed, drawn anew for each query (its options are that query's results) */}
        {open && List ? (
          <List
            key={view.text}
            groups={view.groups}
            text={view.text}
            active={view.active}
            card={card}
            onPick={(n, aside) => pick(view, n, aside)}
            onHover={setActive}
          />
        ) : null}
      </div>
    </div>
  );
}
