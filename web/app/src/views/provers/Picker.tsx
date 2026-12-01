/* A picker: a button that opens a list of options. Arrows, Home, End, Enter and Esc on the button, which keeps the
   focus (the option the keys are on is its aria-activedescendant); a press outside, Tab, the focus leaving or the window
   laid out again closes it. The list lies between the two gutters of the page and comes down (or up). */
import { type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLayout } from '../../app/layout';
import { arrive, SWAP } from '../../app/spring';
import { vars } from '../../lib/vars';
import { pickerShift } from './measure';
import { useTimeout } from '../../lib/time';

export type Option = { kind: 'group'; name: string } | { kind: 'item'; id: string; on: boolean; node: ReactNode };
type Item = Extract<Option, { kind: 'item' }>;
export type PickerOptions = {
  /* read when the list opens */
  options: () => Option[];
  onPick: (id: string) => void;
  /* the list holds small cards */
  cards: boolean;
  /* the list opens above its button (asked when it opens) */
  up: () => boolean;
  label: string;
};
/* open: its options, the one the keys are on, its side, and its shift between the gutters (null until it is measured) */
type Shown = { opts: Option[]; at: number; up: boolean; dx: number | null };
export type Picker = {
  /* the button's own attributes and handlers */
  button: {
    'aria-haspopup': 'listbox';
    'aria-expanded': 'true' | 'false';
    'aria-controls'?: string;
    'aria-activedescendant'?: string;
    onClick: () => void;
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
    onBlur: () => void;
    ref: (n: HTMLElement | null) => void;
  };
  /* the list, drawn beside the button */
  list: ReactNode;
  toggle: () => void;
};

const itemsOf = (opts: Option[]): Item[] => opts.filter((x): x is Item => x.kind === 'item');

export function usePicker(o: PickerOptions): Picker {
  const uid = `provers-pk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [shown, setShown] = useState<Shown | null>(null);
  const btn = useRef<HTMLElement | null>(null);
  const listEl = useRef<HTMLDivElement | null>(null);
  const onAt = useRef<HTMLDivElement | null>(null);
  const blur = useTimeout();
  const items = shown ? itemsOf(shown.opts) : [];
  const n = items.length;
  const isOpen = shown != null;
  const placing = shown != null && shown.dx == null;
  const at = shown?.at ?? -1;

  const close = useCallback((): void => setShown(null), []);
  const open = (): void => {
    const opts = o.options();
    setShown({
      opts,
      at: Math.max(
        0,
        itemsOf(opts).findIndex((x) => x.on),
      ),
      up: o.up(),
      dx: null,
    });
  };
  const toggle = (): void => (isOpen ? close() : open());
  const moveTo = (i: number): void => setShown((s) => (s ? { ...s, at: i } : s));
  const pick = (it: Item | undefined): void => {
    close();
    if (it) o.onPick(it.id);
  };

  /* opened: kept between the two gutters of the page, then it comes down (or up) */
  const up = shown?.up ?? false;
  useLayoutEffect(() => {
    const list = listEl.current;
    if (!placing || !list) return;
    const dx = pickerShift(list);
    setShown((s) => (s ? { ...s, dx } : s));
    arrive(list, { o: 0, y: up ? 6 : -6 }, { feel: SWAP });
  }, [placing, up]);
  /* the option the keys are on is in sight in the list */
  useLayoutEffect(() => {
    if (at >= 0) onAt.current?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  /* a press outside closes it */
  useEffect(() => {
    if (!isOpen) return;
    const away = (e: PointerEvent): void => {
      const t = e.target instanceof Node ? e.target : null;
      if (listEl.current?.contains(t) || btn.current?.contains(t)) return;
      close();
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [isOpen, close]);
  useLayout(close);

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>): void => {
    const k = e.key;
    const own = (): void => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (k === 'Tab') close();
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      own();
      if (!isOpen) open();
      else moveTo((at + (k === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (!isOpen) return;
    else if (k === 'ArrowRight' || k === 'ArrowLeft') {
      own();
      moveTo((at + (k === 'ArrowRight' ? 1 : n - 1)) % n);
    } else if (k === 'Home' || k === 'End') {
      e.preventDefault();
      moveTo(k === 'Home' ? 0 : n - 1);
    } else if (k === 'Enter' || k === ' ') {
      own();
      pick(items[at]);
    } else if (k === 'Escape') {
      own();
      close();
    }
  };
  const button: Picker['button'] = {
    'aria-haspopup': 'listbox',
    'aria-expanded': isOpen ? 'true' : 'false',
    ...(isOpen ? { 'aria-controls': uid } : {}),
    ...(isOpen && at >= 0 ? { 'aria-activedescendant': `${uid}-${at}` } : {}),
    onClick: toggle,
    onKeyDown,
    /* the focus left the button for good (not for the list): closed */
    onBlur: () =>
      blur.start(() => {
        if (listEl.current && !listEl.current.contains(document.activeElement)) close();
      }, 120),
    ref: (node) => {
      btn.current = node;
    },
  };
  const list = shown ? (
    <PickerList
      uid={uid}
      opts={shown.opts}
      at={at}
      cls={`provers-list scroll${o.cards ? ' is-cards' : ''}${up ? ' is-up' : ''} ${vars({ '--provers-dx': `${shown.dx ?? 0}px` })}`}
      label={o.label}
      listRef={listEl}
      onAtRef={onAt}
      onPick={pick}
      onPoint={moveTo}
    />
  ) : null;
  return { button, list, toggle };
}

/* the options, under their groups: a group is a heading and a box of its options */
type Block = { group: string | null; items: { it: Item; i: number }[] };
function blocksOf(opts: Option[]): Block[] {
  const blocks: Block[] = [{ group: null, items: [] }];
  let i = 0;
  for (const x of opts) {
    if (x.kind === 'group') blocks.push({ group: x.name, items: [] });
    else blocks[blocks.length - 1]?.items.push({ it: x, i: i++ });
  }
  return blocks;
}

function PickerList({
  uid,
  opts,
  at,
  cls,
  label,
  listRef,
  onAtRef,
  onPick,
  onPoint,
}: {
  uid: string;
  opts: Option[];
  at: number;
  cls: string;
  label: string;
  listRef: React.RefObject<HTMLDivElement | null>;
  onAtRef: React.RefObject<HTMLDivElement | null>;
  onPick: (it: Item) => void;
  onPoint: (i: number) => void;
}) {
  const option = ({ it, i }: { it: Item; i: number }): ReactNode => (
    <PickerOption key={it.id} uid={uid} it={it} i={i} at={at} onAtRef={onAtRef} onPick={onPick} onPoint={onPoint} />
  );
  return (
    <div ref={listRef} className={cls} role="listbox" id={uid} aria-label={label}>
      {blocksOf(opts).map((bk) =>
        bk.group == null ? (
          bk.items.map(option)
        ) : (
          <GroupBlock key={`g ${bk.group}`} name={bk.group}>
            {bk.items.map(option)}
          </GroupBlock>
        ),
      )}
    </div>
  );
}

/* an option: the pointer moves the keys to it; a click, or Enter on it, picks it */
function PickerOption({
  uid,
  it,
  i,
  at,
  onAtRef,
  onPick,
  onPoint,
}: {
  uid: string;
  it: Item;
  i: number;
  at: number;
  onAtRef: React.RefObject<HTMLDivElement | null>;
  onPick: (it: Item) => void;
  onPoint: (i: number) => void;
}) {
  const on = i === at;
  return (
    <div
      ref={on ? onAtRef : undefined}
      className={on ? 'provers-opt is-on' : 'provers-opt'}
      role="option"
      tabIndex={-1}
      id={`${uid}-${i}`}
      aria-selected={on ? 'true' : 'false'}
      aria-current={it.on ? 'true' : undefined}
      onClick={() => onPick(it)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onPick(it);
      }}
      onPointerMove={() => {
        if (!on) onPoint(i);
      }}
    >
      {it.node}
    </div>
  );
}

function GroupBlock({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <div className="provers-lg label" role="presentation">
        {name}
      </div>
      <div className="provers-lo" role="presentation">
        {children}
      </div>
    </>
  );
}

/* an option in words: its name, and what it measures under it */
export function OptionText({ label, sub }: { label: string; sub: string }) {
  return (
    <>
      <b>{label}</b>
      <span className="label">{sub}</span>
    </>
  );
}
