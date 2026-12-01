/* The pieces the five Provers views share (js/provers.js "small pieces"): the head of the place with its three layouts,
   a model's band, a figure missing, the chevron, and the picker (a button that opens a list of options). */
import { type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { parse } from '../../app/addr';
import { useLayout } from '../../app/layout';
import { A } from '../../frame/link';
import { is, reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { axesCanon } from './def';
import { short } from './model';

/* ---------- the chevron of a picker (this file's); the turn, the arrows and the way out are the frame's ---------- */
export function Chev() {
  return (
    <svg className="provers-chev" viewBox="0 0 14 9" aria-hidden="true">
      <path d="M1.2 1.4 7 7.2l5.8-5.8" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/* a figure the board does not hold, in words */
export function NilFig({ word, className }: { word?: string; className?: string }) {
  return (
    <span className={`fig is-nil${className ? ` ${className}` : ''}`}>
      <b>{word || 'not measured'}</b>
    </span>
  );
}

/* a model's band: its name in its ink, a link to its card */
export function ModelBand({ id, model, keyed }: { id: string; model: string; keyed: boolean }) {
  return (
    <A className="provers-band inkband" href={`/m/${id}`} data-key={keyed ? `model:${id}` : undefined}>
      {short(model)}
    </A>
  );
}

/* the address left was one of this family's screens ('' the home, axes, side, not-run, m, p) */
export function fam(from: string | null): string | null {
  if (from == null) return null;
  const p = parse(from).path[0] ?? '';
  return ['', 'axes', 'side', 'not-run', 'm', 'p'].includes(p) ? p : null;
}

/* ---------- the three layouts of the table: one control, always in the same place ---------- */
/* the axes last shown: the switch leads back to them (set once a screen of the axes is drawn) */
let lastAxes = axesCanon({ x: 'size', y: 'proving' });
export const rememberAxes = (address: string): void => {
  lastAxes = address;
};
export type Seg = 'home' | 'axes' | 'side';
export function Top({
  at,
  from,
  title,
  under,
  before,
  after,
}: {
  at: Seg;
  /* the address left when the view was mounted */
  from: string | null;
  /* the title, given the h1's own attributes */
  title: (h1: { tabIndex: -1; 'data-autofocus'?: '' }) => ReactNode;
  under?: ReactNode;
  before?: ReactNode;
  after?: ReactNode;
}) {
  /* the reader came by this control: the focus stays on it */
  const f = fam(from);
  const here = f != null && ['', 'axes', 'side'].includes(f);
  /* the address of the axes as it was when the view was drawn */
  const [axes] = useState(() => lastAxes);
  const b = (k: Seg, name: string, to: string) => (
    <A
      className="btn"
      href={to}
      data-seg={k}
      aria-current={k === at ? 'page' : undefined}
      data-autofocus={k === at && here ? '' : undefined}
    >
      {name}
    </A>
  );
  return (
    <header className="provers-top">
      <div className="provers-ttl">
        {title(here ? { tabIndex: -1 } : { tabIndex: -1, 'data-autofocus': '' })}
        {under}
      </div>
      <div className="provers-ctl">
        {before}
        <nav className="seg provers-seg" aria-label="The table, laid three ways">
          {b('home', 'By model', '/')}
          {b('axes', 'On two axes', axes)}
          {b('side', 'Side by side', '/side')}
        </nav>
        {after}
      </div>
    </header>
  );
}

/* ---------- a picker: a button that opens a list of options. Arrows, Enter, Esc; the button keeps the focus ---------- */
export type Option = { group: string } | { id: string; label?: string; sub?: string; node?: ReactNode; on?: boolean };
type Item = Extract<Option, { id: string }>;
export type PickerOptions = {
  options: () => Option[];
  onPick: (id: string) => void;
  /* the list holds small cards */
  cards?: boolean;
  /* the list opens above its button (asked when it opens) */
  up?: boolean | (() => boolean);
  label: string;
};
export type Picker = {
  open: boolean;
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
  /* the list, to be drawn where the old view appended it (the button's parent, or a host) */
  list: ReactNode;
  close: () => void;
  toggle: () => void;
};
export function usePicker(o: PickerOptions): Picker {
  const uid = `provers-pk${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [opts, setOpts] = useState<Option[] | null>(null);
  const [at, setAt] = useState(-1);
  const [up, setUp] = useState(false);
  const btn = useRef<HTMLElement | null>(null);
  const listEl = useRef<HTMLDivElement | null>(null);
  const ref = useRef(o);
  ref.current = o;
  const items: Item[] = (opts ?? []).filter((x): x is Item => 'id' in x);
  const isOpen = opts != null;

  const close = useCallback(() => {
    setOpts(null);
    setAt(-1);
  }, []);
  const open = useCallback(() => {
    const list = ref.current.options();
    const u = ref.current.up;
    setUp(typeof u === 'function' ? u() : !!u);
    setOpts(list);
    const its = list.filter((x): x is Item => 'id' in x);
    setAt(
      Math.max(
        0,
        its.findIndex((x) => x.on),
      ),
    );
  }, []);
  const pick = (it: Item | undefined): void => {
    close();
    if (it) ref.current.onPick(it.id);
  };

  /* opened: the list lies between the two gutters of the page (pulled left when it would pass the right one, never past
     the left one), and comes down in 140 ms */
  useLayoutEffect(() => {
    const list = listEl.current;
    if (!isOpen || !list) return;
    const b = list.getBoundingClientRect();
    const g = is('phone') ? 16 : 48;
    let dx = 0;
    if (b.right > innerWidth - g) dx = innerWidth - g - b.right;
    if (b.left + dx < g) dx = g - b.left;
    if (dx) list.style.left = `${(Number.parseFloat(getComputedStyle(list).left) || 0) + dx}px`;
    if (!reduced())
      list.animate(
        [
          { opacity: 0, transform: `translateY(${up ? 6 : -6}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 140, easing: 'cubic-bezier(.22,.82,.24,1)' },
      );
  }, [isOpen, up]);
  /* the option the keys are on is in sight in the list */
  useLayoutEffect(() => {
    if (!isOpen || at < 0) return;
    listEl.current?.querySelector(`#${CSS.escape(`${uid}-${at}`)}`)?.scrollIntoView({ block: 'nearest' });
  }, [at, isOpen, uid]);
  /* a press outside, or the window laid out again, closes it */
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
  useLayout(() => {
    if (opts) close();
  });

  const n = items.length;
  const button: Picker['button'] = {
    'aria-haspopup': 'listbox',
    'aria-expanded': isOpen ? 'true' : 'false',
    ...(isOpen ? { 'aria-controls': uid } : {}),
    ...(isOpen && at >= 0 ? { 'aria-activedescendant': `${uid}-${at}` } : {}),
    onClick: () => (isOpen ? close() : open()),
    onKeyDown: (e) => {
      const k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (!isOpen) return open();
        setAt((at + (k === 'ArrowDown' ? 1 : n - 1)) % n);
      } else if (k === 'ArrowRight' || k === 'ArrowLeft') {
        if (isOpen) {
          e.preventDefault();
          e.stopPropagation();
          setAt((at + (k === 'ArrowRight' ? 1 : n - 1)) % n);
        }
      } else if (k === 'Home' && isOpen) {
        e.preventDefault();
        setAt(0);
      } else if (k === 'End' && isOpen) {
        e.preventDefault();
        setAt(n - 1);
      } else if ((k === 'Enter' || k === ' ') && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        pick(items[at]);
      } else if (k === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (k === 'Tab') close();
    },
    onBlur: () => {
      setTimeout(() => {
        if (listEl.current && !listEl.current.contains(document.activeElement)) close();
      }, 120);
    },
    ref: (node) => {
      btn.current = node;
    },
  };

  let list: ReactNode = null;
  if (opts) {
    /* the options, under their groups: a group is a heading and a box of its options */
    const blocks: { group: string | null; items: { it: Item; i: number }[] }[] = [{ group: null, items: [] }];
    let i = 0;
    for (const x of opts) {
      if ('group' in x) blocks.push({ group: x.group, items: [] });
      else blocks[blocks.length - 1]?.items.push({ it: x, i: i++ });
    }
    const option = ({ it, i }: { it: Item; i: number }) => (
      <div
        key={`${it.id}-${i}`}
        className={i === at ? 'provers-opt is-on' : 'provers-opt'}
        role="option"
        id={`${uid}-${i}`}
        aria-selected={i === at ? 'true' : 'false'}
        aria-current={it.on ? 'true' : undefined}
        onClick={() => pick(it)}
        onPointerMove={() => {
          if (i !== at) setAt(i);
        }}
      >
        {it.node ?? (
          <>
            <b>{it.label}</b>
            {it.sub ? <span className="label">{it.sub}</span> : null}
          </>
        )}
      </div>
    );
    list = (
      <div
        ref={listEl}
        className={`provers-list scroll${o.cards ? ' is-cards' : ''}${up ? ' is-up' : ''}`}
        role="listbox"
        id={uid}
        aria-label={o.label}
      >
        {blocks.map((bk, k) =>
          bk.group == null ? (
            bk.items.map(option)
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: the groups keep the order of the board
            <GroupBlock key={k} name={bk.group}>
              {bk.items.map(option)}
            </GroupBlock>
          ),
        )}
      </div>
    );
  }
  return { open: isOpen, button, list, close, toggle: () => (isOpen ? close() : open()) };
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

/* a class that sets a model's ink (App.inked) */
export const inked = (m: string): string => vars({ '--m': m });
