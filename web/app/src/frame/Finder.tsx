/* The finder (core.js `finder`): the field in the bar and the list under it. It opens on a key typed in the field, on
   the down arrow, on a click, on "/" or Cmd K; never on focus alone. While open it holds one step of the history
   (app/nav.ts), so Back closes it and leads nowhere else. Enter opens the best match. */
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { go, url } from '../app/nav';
import { frame, useFrame } from '../app/store';
import type { FinderEntry } from '../app/views';
import { reduced } from '../lib/media';
import { find, tagOf } from './find';

/* the index of everything the finder knows, gathered once when it first opens (frame/index.ts) */
type IndexLoader = () => Promise<FinderEntry[]>;
let loadIndex: IndexLoader = () => Promise.resolve([]);
export function setFinderIndex(fn: IndexLoader): void {
  loadIndex = fn;
}
/* a mini card in a row of cards; given by the frame so this file does not hold the card */
type CardSlot = (e: FinderEntry) => ReactNode;
let cardOf: CardSlot = () => null;
export function setFinderCard(fn: CardSlot): void {
  cardOf = fn;
}

const set = (f: Partial<{ open: boolean; text: string; active: number }>): void =>
  useFrame.setState((s) => ({ finder: { ...s.finder, ...f } }));

/* the field, in the bar */
export function FinderField({
  onOpen,
  onClose,
}: {
  onOpen: (text?: string) => void;
  onClose: (o?: { silent?: boolean; keepFocus?: boolean }) => void;
}) {
  const open = useFrame((s) => s.finder.open);
  const text = useFrame((s) => s.finder.text);
  const active = useFrame((s) => s.finder.active);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open && document.activeElement !== input.current) input.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <div
      className="find"
      onClick={() => {
        if (!frame().finder.open) onOpen();
        else if (document.activeElement !== input.current) input.current?.focus();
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
        aria-expanded={open ? 'true' : 'false'}
        aria-controls="find-list"
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `find-o${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Find a prover, a rule, a word"
        aria-label="Find a prover, a model, a rule, a word"
        value={text}
        onChange={(e) => {
          set({ text: e.target.value });
          onOpen(e.target.value);
        }}
        onKeyDown={(e) => keyDown(e.nativeEvent, onOpen, onClose)}
      />
      <kbd className="find-k" aria-hidden="true">
        /
      </kbd>
      <button
        className="find-x"
        type="button"
        aria-label="Close the finder"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <kbd aria-hidden="true">esc</kbd>
        <svg viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" strokeWidth="1.6" fill="none" />
        </svg>
      </button>
    </div>
  );
}

/* the options shown, in the order of the list: Enter and the arrows walk them */
let shown: FinderEntry[] = [];

function keyDown(
  e: KeyboardEvent,
  onOpen: (t?: string) => void,
  onClose: (o?: { silent?: boolean; keepFocus?: boolean }) => void,
): void {
  const f = frame().finder;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!f.open) {
      onOpen();
      return;
    }
    if (shown.length) set({ active: (f.active + 1) % shown.length });
    return;
  }
  /* the field focused and closed (a reader who tabbed to it): Enter opens the list, Esc gives the keys back to the page */
  if (!f.open) {
    if (e.key === 'Enter') {
      e.preventDefault();
      onOpen();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (e.target instanceof HTMLElement) e.target.blur();
      document.getElementById('stage')?.focus({ preventScroll: true });
    }
    return;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (shown.length) set({ active: (f.active - 1 + shown.length) % shown.length });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (f.active >= 0) pick(f.active);
    else if (shown.length && f.text.trim()) pick(0);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    onClose();
  } else if (e.key === 'Tab') onClose({ silent: true, keepFocus: true });
}

function pick(n: number): void {
  const e = shown[n];
  if (!e) return;
  const from = document.querySelector(`#find-o${n} .ipc`);
  go(e.href, { from });
}

/* the list, under the bar */
export function Finder({ own }: { own: FinderEntry[] }) {
  const open = useFrame((s) => s.finder.open);
  const text = useFrame((s) => s.finder.text);
  const active = useFrame((s) => s.finder.active);
  const [index, setIndex] = useState<FinderEntry[] | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open && !index) void loadIndex().then((more) => setIndex([...own, ...more]));
  }, [open, index, own]);
  const groups = useMemo(() => find(index ?? own, text), [index, own, text]);
  const words = text.trim().length > 0;
  shown = groups.flatMap((g) => g.entries);
  /* the best match is in hand once something is typed */
  useEffect(() => {
    set({ active: words && groups.some((g) => g.entries.length) ? 0 : -1 });
  }, [groups, words]);
  useEffect(() => {
    document.documentElement.classList.toggle('is-finding', open);
    if (open && !reduced() && list.current) {
      list.current.animate(
        [
          { opacity: 0, transform: 'translateY(-8px)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 160,
          easing: 'cubic-bezier(.22,.82,.24,1)',
        },
      );
    }
  }, [open]);
  useEffect(() => {
    if (active < 0) return;
    document.getElementById(`find-o${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  /* the page behind does not scroll: the scrim takes the wheel and the finger; the list keeps its own scroll */
  useEffect(() => {
    const fd = box.current;
    const l = list.current;
    if (!fd || !l) return;
    const wheel = (e: WheelEvent): void => {
      const max = l.scrollHeight - l.clientHeight;
      const inList = e.target instanceof Element && !!e.target.closest('#find-list');
      if (!inList || max <= 0 || (e.deltaY < 0 && l.scrollTop <= 0) || (e.deltaY > 0 && l.scrollTop >= max - 1))
        e.preventDefault();
    };
    const scrim = fd.querySelector('.find-scrim');
    const touch = (e: Event): void => e.preventDefault();
    fd.addEventListener('wheel', wheel, { passive: false });
    scrim?.addEventListener('touchmove', touch, { passive: false });
    return () => {
      fd.removeEventListener('wheel', wheel);
      scrim?.removeEventListener('touchmove', touch);
    };
  }, []);
  /* with Cmd, Ctrl, Shift or another button a row is a link (the browser opens it in a tab), and a card opens the same way */
  const aside = (e: MouseEvent): boolean => !!(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
  const inTab = (e: MouseEvent, o: Element): void => {
    if (o.tagName === 'A') return;
    e.preventDefault();
    const it = shown[Number(o.getAttribute('data-n'))];
    if (it) window.open(url(it.href), '_blank', 'noopener');
  };
  let n = 0;
  return (
    <div className="finder" id="finder" hidden={!open} ref={box}>
      <div className="find-scrim" onClick={() => closeFromList()} />
      <div
        className="find-list scroll"
        id="find-list"
        role="listbox"
        aria-label="Found"
        ref={list}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          const o = e.target instanceof Element ? e.target.closest('[role=option]') : null;
          if (!o) return;
          if (aside(e)) return inTab(e, o);
          e.preventDefault();
          pick(Number(o.getAttribute('data-n')));
        }}
        onAuxClick={(e) => {
          const o = e.target instanceof Element ? e.target.closest('[role=option]') : null;
          if (o && e.button === 1) inTab(e, o);
        }}
        onPointerMove={(e) => {
          const o = e.target instanceof Element ? e.target.closest('[role=option]') : null;
          const k = o ? Number(o.getAttribute('data-n')) : -1;
          if (o && k !== frame().finder.active) set({ active: k });
        }}
      >
        {!open ? null : groups.length ? (
          groups.map((g) => (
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
                      {cardOf(e)}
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
          ))
        ) : (
          <div className="find-none label">
            <span>
              Nothing found for “<b className="data">{text.trim()}</b>”
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* the scrim closes the finder; set by the frame (it owns the history step) */
let closeFromList: () => void = () => undefined;
export function setFinderClose(fn: () => void): void {
  closeFromList = fn;
}
