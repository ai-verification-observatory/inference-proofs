/* The card of the site (js/card.js, Card.create): a <button> that prints a prover, a model, a system not run or a pile,
   at one of four sizes, front or back. The markup is js/card.js's, element for element; a value the old card wrote in
   a style attribute is a class of lib/vars.ts, so a card drawn on the server hydrates without a pixel moving.

   Everything a card prints is read from `data` and the world above it (<CardWorld value={world({ip, view, note,
   words})}>). What it does after it is drawn runs in effects (./live.ts): the turn when `side` changes, the roll of a
   numeral and the change of ink when `data` changes, the brackets around the part named by `mark`, the wipe of a part
   that `show` prints again, the pointer's answer and the part under it (`onPart`, the 'ipc:part' event). */
import {
  type ButtonHTMLAttributes,
  createContext,
  type ReactNode,
  type Ref,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { frame, useFrame } from '../app/store';
import { reduced } from '../lib/media';
import { vars } from '../lib/vars';
import { face, type Print, small } from './faces';
import { flag, type Listening, listen, paint, placeKey, pose, poseIf, reflag, resized, turned, wipeIn } from './live';
import { type Item, ink, label, partSide, parts, printed, rungOf, type Side, type Size, type World } from './model';

/* ---------- the world a card is printed in ---------- */
const WorldContext = createContext<World | null>(null);
export const CardWorld = WorldContext.Provider;
export function useCardWorld(): World {
  const w = useContext(WorldContext);
  if (!w) throw new Error('a Card is drawn inside <CardWorld value={world(...)}>');
  return w;
}

/* ---------- the handle a view holds (ref) ---------- */
export type CardHandle = {
  /* the <button>, once drawn */
  readonly el: HTMLButtonElement | null;
  /* the element of a part of the print on the side that is up (or on either side), to measure, to lead a line to */
  part(name: string, anySide?: boolean): HTMLElement | null;
  /* the side a part is printed on: the side up when it is there */
  sideOf(name: string): Side | null;
  /* a flight (a move across the page) holds the card while it flies: no part is told until the pointer moves on the
     landed card; flying(false) when it has landed */
  flying(on: boolean): void;
};

export type CardProps = Item & {
  size?: Size;
  side?: Side;
  /* answers the pointer, takes the keys; false: a picture of a card (tabIndex -1) */
  live?: boolean;
  /* a table card laid a little off square, by a fixed angle of its own */
  lie?: boolean;
  /* print only these parts; null prints all (Card.show) */
  show?: readonly string[] | null;
  /* the part pointed at (Card.mark); null lets go. A part on the side turned away is not marked */
  mark?: string | null;
  /* the part under the pointer, or null; sent only after the pointer has really moved over the card */
  onPart?: (part: string | null, side: Side) => void;
  ref?: Ref<CardHandle>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'children' | 'type' | 'ref'>;

const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
const LIGHTS = (
  <>
    <span className="ipc-shade" />
    <span className="ipc-dim" />
    <span className="ipc-glint" />
  </>
);
const SLABS = [-0.5, 0, 0.5].map((z) => <span key={z} className={cx('ipc-slab', vars({ '--z': z }))} />);
/* the cards under a pile: their angle and their offset in the card's unit */
const UNDER = (
  [
    [-2.4, 1.8, 1.7],
    [1.9, 1.3, 1],
    [-1, 0.6, 0.5],
  ] as const
).map(([a, x, y]) => <span key={a} className={cx('ipc-under', vars({ '--ua': a, '--ux': x, '--uy': y }))} />);
const LIES = [-0.5, -0.34, -0.18, 0.18, 0.34, 0.5] as const;

function itemOf(p: Item): Item {
  switch (p.kind) {
    case 'prover':
      return { kind: 'prover', data: p.data };
    case 'model':
      return { kind: 'model', data: p.data };
    case 'notrun':
      return { kind: 'notrun', data: p.data };
    default:
      return { kind: 'pile', data: p.data };
  }
}
const idOf = (it: Item): string | undefined => (it.kind === 'pile' ? undefined : it.data.id || undefined);
const inkOf = (w: World, it: Item): string | null =>
  it.kind === 'prover' ? ink(w, rungOf(w, it.data)) : it.kind === 'model' ? ink(w, it.data) : null;
/* the texts of the parts that change in words when the record changes (data-k), by side */
function texts(el: HTMLElement): Map<string, string> {
  const m = new Map<string, string>();
  for (const n of el.querySelectorAll<HTMLElement>('[data-k]'))
    m.set(`${n.closest('.ipc-back') ? 'b' : 'f'}:${n.dataset.k}`, n.textContent ?? '');
  return m;
}

export function Card(props: CardProps) {
  const w = useCardWorld();
  const {
    kind,
    data,
    size = 'table',
    side: asked = 'front',
    live = true,
    lie = false,
    show = null,
    mark = null,
    onPart,
    ref,
    className,
    ...rest
  } = props;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the item is its kind and its record
  const it = useMemo(() => itemOf(props), [kind, data]);
  const side: Side = it.kind === 'pile' ? 'front' : asked;
  const full = size !== 'mini' && size !== 'plate';
  const keep = useMemo(() => (show == null ? null : new Set(show)), [show]);
  const markOn = full && mark != null && parts(w, it, size)[side].includes(mark) ? mark : null;
  const color = inkOf(w, it);
  /* opts.lie: a fixed angle of its own, from its id. Off by default: turned type is soft. */
  const seed = [...(idOf(it) ?? kind)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
  const angle = lie && size === 'table' && it.kind !== 'pile' ? (LIES[seed % 6] ?? 0) : 0;

  const el = useRef<HTMLButtonElement>(null);
  const keyRef = useRef<HTMLSpanElement>(null);
  const listening = useRef<Listening | null>(null);
  const flying = useRef(false);
  const onPartRef = useRef(onPart);
  onPartRef.current = onPart;

  /* ---------- the print ---------- */
  let ariaLabel: string;
  let inner: ReactNode;
  const keyEl = <span ref={keyRef} key="ipc-key" className="ipc-key" aria-hidden="true" />;
  if (!full) {
    /* a small card is flat ink: no light layer on it */
    const s = small(w, it, size);
    ariaLabel = s.label;
    inner = (
      <span className="ipc-tilt">
        <span className="ipc-heave">
          <span className="ipc-turn">
            <span className="ipc-face ipc-front">
              <span className="ipc-print">{s.print}</span>
            </span>
          </span>
        </span>
      </span>
    );
  } else {
    const print = (s: Side): Print => ({ w, it, size, keep, mark: s === side ? markOn : null });
    const back = face(print('back'), 'back');
    ariaLabel = label(w, it, side);
    inner = (
      <>
        {it.kind === 'pile' ? UNDER : null}
        <span className="ipc-tilt">
          <span className="ipc-heave">
            <span className="ipc-turn">
              {back != null ? SLABS : null}
              <span className="ipc-face ipc-front" aria-hidden={side === 'back'}>
                <span className="ipc-print">
                  {face(print('front'), 'front')}
                  {markOn && side === 'front' ? keyEl : null}
                </span>
                {LIGHTS}
              </span>
              {back != null ? (
                <span className="ipc-face ipc-back" aria-hidden={side !== 'back'}>
                  <span className="ipc-print">
                    {back}
                    {markOn && side === 'back' ? keyEl : null}
                  </span>
                  {LIGHTS}
                </span>
              ) : null}
            </span>
          </span>
        </span>
      </>
    );
  }

  /* ---------- after every render: the flags of the motion, and what changed ---------- */
  const last = useRef<{ it: Item; color: string | null; texts: Map<string, string> } | null>(null);
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    reflag(node);
    const was = last.current;
    /* another record on the same card (Card.update): the ink changes through the old one, the words that change come up */
    if (was && full && was.it !== it && was.it.kind === it.kind && !reduced()) {
      if (was.color && color && was.color !== color)
        node.animate([{ '--m': was.color }, { '--m': color }], { duration: 320, easing: 'ease-out' });
      for (const n of node.querySelectorAll<HTMLElement>('[data-k]')) {
        const k = `${n.closest('.ipc-back') ? 'b' : 'f'}:${n.dataset.k}`;
        if (was.texts.get(k) !== (n.textContent ?? ''))
          n.animate(
            [
              { opacity: 0, transform: 'translateY(.3em)' },
              { opacity: 1, transform: 'none' },
            ],
            {
              duration: 260,
              easing: 'cubic-bezier(.2,.8,.2,1)',
            },
          );
      }
    }
    last.current = { it, color, texts: full ? texts(node) : new Map() };
  });

  /* ---------- drawn: the pointer, the lie, the turn's starting point ---------- */
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    /* the turn leaves from the style the card has now: a card turned in the frame it is drawn in still turns */
    const turn = node.querySelector('.ipc-turn');
    if (turn) getComputedStyle(turn).getPropertyValue('--turn');
    /* a card that has just flown under the pointer does not take the second click of a double click (keys stay live) */
    const guard = (e: MouseEvent): void => {
      if (node.dataset.landing && e.detail > 0) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    node.addEventListener('click', guard, true);
    return () => node.removeEventListener('click', guard, true);
  }, []);
  useLayoutEffect(() => {
    const node = el.current;
    if (!node || !live) return;
    const l = listen(node, {
      onPart: (p, s) => onPartRef.current?.(p, s === 'back' ? 'back' : 'front'),
      flying: () => flying.current,
    });
    listening.current = l;
    return () => {
      l.stop();
      listening.current = null;
    };
  }, [live]);
  useLayoutEffect(() => {
    const node = el.current;
    if (node && angle) paint(pose(node, angle));
  }, [angle]);

  /* ---------- the turn ---------- */
  const shown = useRef(side);
  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = side;
    const node = el.current;
    if (node && from !== side) turned(node, side, frame().still);
  }, [side]);

  /* ---------- another size (a card picked up from the table) ---------- */
  const sized = useRef(size);
  useLayoutEffect(() => {
    const from = sized.current;
    sized.current = size;
    const node = el.current;
    if (node && from !== size) resized(node);
  }, [size]);

  /* ---------- the mark: laid around its part once the print is laid out, and again when the layout changes ---------- */
  const layout = useFrame((s) => s.layout.n);
  const placed = useRef<HTMLElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: laid again when the print or the layout changes
  useLayoutEffect(() => {
    const k = keyRef.current;
    const node = el.current;
    if (!k || !node || !markOn) {
      placed.current = null;
      return;
    }
    const up = node.querySelector(side === 'back' ? '.ipc-back' : '.ipc-front');
    const target = up?.querySelector<HTMLElement>(`[data-part="${markOn.replace(/"/g, '')}"]`);
    if (!target) return;
    const fresh = placed.current !== k;
    placed.current = k;
    placeKey(k, target, { fresh, still: frame().still, model: it.kind === 'model' });
  }, [markOn, side, size, it, layout]);

  /* ---------- show: a part that arrives is wiped in ---------- */
  const kept = useRef(keep);
  useLayoutEffect(() => {
    const was = kept.current;
    kept.current = keep;
    const node = el.current;
    if (!node || was === keep) return;
    for (const n of node.querySelectorAll<HTMLElement>('[data-part]')) {
      const name = n.dataset.part ?? '';
      if (!printed(it, name, was) && printed(it, name, keep)) wipeIn(n);
    }
  }, [keep, it]);

  useImperativeHandle(
    ref,
    () => ({
      get el() {
        return el.current;
      },
      part(name, anySide = false) {
        const node = el.current;
        if (!node) return null;
        const sel = `[data-part="${name.replace(/"/g, '')}"]`;
        const up = node.querySelector(node.dataset.side === 'back' ? '.ipc-back' : '.ipc-front');
        return up?.querySelector<HTMLElement>(sel) ?? (anySide ? node.querySelector<HTMLElement>(sel) : null);
      },
      sideOf(name) {
        const node = el.current;
        return partSide(w, it, name, node?.dataset.side === 'back' ? 'back' : 'front', size);
      },
      flying(on) {
        const node = el.current;
        if (!node) return;
        if (on) listening.current?.unmoved();
        flying.current = on;
        flag(node, 'is-flying', on);
        if (!on) {
          listening.current?.unmoved();
          const st = poseIf(node);
          if (st) paint(st);
        }
      },
    }),
    [w, it, size],
  );

  return (
    <button
      ref={el}
      type="button"
      className={cx('ipc', `ipc-${it.kind}`, color && vars({ '--m': color }), markOn && 'has-mark', className)}
      data-size={size}
      data-side={side}
      data-kind={it.kind}
      data-id={idOf(it)}
      aria-label={ariaLabel}
      tabIndex={live ? undefined : -1}
      {...rest}
    >
      {inner}
    </button>
  );
}
