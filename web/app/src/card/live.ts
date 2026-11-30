/* What a card does under the pointer, after it is drawn (all of it imperative, in effects: nothing here is rendered).

   The answer to a pointer: one loop for every card that is being answered. A card on the table leans 2 degrees at most
   and comes up 6 px; a card in hand does not lean (it is being read): it comes up 4 px. No shadow: the hard cut edge of
   the stock grounds the card. Everything settles in under 300 ms. The light is half what the lamp gives on a turn, and
   it falls on stock and ink only: black type stays black (card.css).

   The part under the pointer is told (the 'ipc:part' event, and onPart) only once the pointer has really moved over
   the card: a card that lands under a resting pointer, or is drawn under it, tells nothing.

   The classes a card takes while it is off the table (is-lit, is-raised, is-turning, is-flying) are its flags: set
   here, and set again after every render of the card (React writes the class attribute it renders). */
import { reduced } from '../lib/media';

/* ---------- the two numbers a card moves by, registered so that they can be moved: the model's ink (--m) and the turn
   (--turn). By script, as js/card.js did: an @property rule makes WebKit draw a running transition of --turn at its
   end value. Where it fails (registered already) the CSS still reads them; nothing is drawn differently at rest. ---------- */
if (typeof CSS !== 'undefined' && typeof CSS.registerProperty === 'function')
  for (const p of [
    { name: '--m', syntax: '<color>', inherits: true, initialValue: '#9a7bff' },
    { name: '--turn', syntax: '<number>', inherits: true, initialValue: '0' },
  ])
    try {
      CSS.registerProperty(p);
    } catch {
      /* registered already */
    }

/* ---------- flags: classes set by the card's motion, kept across renders ---------- */
const flagsOf = new WeakMap<Element, Set<string>>();
export function flag(el: Element, name: string, on: boolean): void {
  let s = flagsOf.get(el);
  if (!s) {
    s = new Set();
    flagsOf.set(el, s);
  }
  if (on) s.add(name);
  else s.delete(name);
  el.classList.toggle(name, on);
}
export function reflag(el: Element): void {
  for (const n of flagsOf.get(el) ?? []) el.classList.add(n);
}

/* ---------- where the pointer last was, for every card (one listener for the page) ---------- */
type Pt = { x: number; y: number };
let ptr: Pt | null = null;
if (typeof document !== 'undefined')
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'touch') ptr = { x: e.clientX, y: e.clientY };
    },
    { capture: true, passive: true },
  );

/* ---------- the pose ---------- */
type Pose = { rx: number; ry: number; z: number; gx: number; gy: number; gl: number; lie: number };
const KEYS = ['rx', 'ry', 'z', 'gx', 'gy', 'gl', 'lie'] as const;
type State = { el: HTMLElement; hot: boolean; c: Pose; t: Pose; lie: number };
const states = new WeakMap<HTMLElement, State>();
const moving = new Set<State>();
let raf = 0;
const LEAN: Partial<Record<string, number>> = { table: 2 };
const LIFT: Partial<Record<string, number>> = { hand: 4, table: 6, mini: 4, plate: 4 };
const GLOSS = 0.5;
const lift = (el: HTMLElement): number => LIFT[el.dataset.size ?? ''] ?? 4;

export function pose(el: HTMLElement, lie = 0): State {
  let st = states.get(el);
  if (!st) {
    st = {
      el,
      hot: false,
      lie,
      c: { rx: 0, ry: 0, z: 0, gx: 0, gy: 0, gl: 0, lie },
      t: { rx: 0, ry: 0, z: 0, gx: 0, gy: 0, gl: 0, lie },
    };
    states.set(el, st);
  }
  return st;
}
export const poseIf = (el: HTMLElement): State | null => states.get(el) ?? null;

export function paint(st: State): void {
  const el = st.el;
  const c = st.c;
  const tilt = el.firstElementChild ? el.querySelector<HTMLElement>('.ipc-tilt') : null;
  if (!tilt) return;
  const u = el.offsetWidth / 100;
  const flat = el.dataset.size === 'mini' || el.dataset.size === 'plate';
  /* z is the lift, in px */
  tilt.style.transform = flat
    ? `translate3d(0,${(-c.z * 0.5).toFixed(2)}px,0)`
    : `translate3d(0,${(-c.z * 0.5).toFixed(2)}px,${c.z.toFixed(2)}px) rotate(${c.lie.toFixed(3)}deg) rotateX(${c.rx.toFixed(3)}deg) rotateY(${c.ry.toFixed(3)}deg)`;
  if (flat) return;
  /* the cut edge of the stock shows on the side that is nearer the reader */
  const base = Math.max(1.5, u * 0.62);
  el.style.setProperty('--lx', `${(-c.ry * 0.085 * u).toFixed(2)}px`);
  el.style.setProperty('--ly', `${(base + c.rx * 0.085 * u).toFixed(2)}px`);
  const back = el.dataset.side === 'back';
  const lit = c.gl > 0.004;
  flag(el, 'is-lit', st.hot || lit);
  /* off the table (lifted or leaning): the card is seen in perspective. At rest it is flat on the page, so its rules
     and type fall on whole pixels (card.css) */
  flag(el, 'is-raised', c.z > 0.01 || Math.abs(c.rx) > 0.001 || Math.abs(c.ry) > 0.001);
  /* the band's own light, under its type (card.css .ipc-field:before) */
  if (lit) {
    el.style.setProperty('--gl', c.gl.toFixed(3));
    el.style.setProperty('--gx', (c.gx * (back ? -1 : 1)).toFixed(3));
    el.style.setProperty('--gy', c.gy.toFixed(3));
  } else if (el.style.getPropertyValue('--gl')) {
    el.style.removeProperty('--gl');
    el.style.removeProperty('--gx');
    el.style.removeProperty('--gy');
  }
  for (const face of el.querySelectorAll<HTMLElement>('.ipc-face')) {
    const isBack = face.classList.contains('ipc-back');
    const mir = isBack ? -1 : 1;
    const on = isBack === back ? c.gl : 0;
    const S = face.querySelector<HTMLElement>('.ipc-shade');
    const G = face.querySelector<HTMLElement>('.ipc-glint');
    /* at rest the lights carry no transform: they are paint on the face, not layers */
    if (S) {
      S.style.opacity = on > 0.004 ? (0.14 + on * 0.7).toFixed(3) : '';
      S.style.transform =
        on > 0.004
          ? `translate3d(${((c.gx * mir * 15 + 13) * on).toFixed(2)}%,${((c.gy * 15 + 15) * on).toFixed(2)}%,0)`
          : '';
    }
    if (G) {
      G.style.opacity = on.toFixed(3);
      G.style.transform = lit ? `translate3d(${((c.gx * mir * 0.8 + c.gy * 0.34) * 10.5).toFixed(2)}%,0,0)` : '';
    }
  }
}
function tick(): void {
  for (const st of [...moving]) {
    let still = true;
    for (const k of KEYS) {
      const d = st.t[k] - st.c[k];
      if (Math.abs(d) > 0.004) {
        st.c[k] += d * 0.3;
        still = false;
      } else st.c[k] = st.t[k];
    }
    paint(st);
    if (still && !st.hot) moving.delete(st);
  }
  raf = moving.size ? requestAnimationFrame(tick) : 0;
}
const wake = (st: State): void => {
  moving.add(st);
  if (!raf) raf = requestAnimationFrame(tick);
};
function rest(st: State): void {
  st.hot = false;
  Object.assign(st.t, { rx: 0, ry: 0, z: 0, gl: 0, lie: st.lie });
  wake(st);
}
/* keyboard focus: the card comes up, square, and no light crosses it: the ring says where the keys are */
function focusPose(el: HTMLElement): void {
  if (reduced()) return;
  const st = pose(el);
  st.hot = false;
  Object.assign(st.t, { rx: 0, ry: 0, z: lift(el), gl: 0, lie: 0 });
  wake(st);
}
/* the same element at another size (a card picked up from the table): it lies square, the cut edge as card.css draws it */
export function resized(el: HTMLElement): void {
  const st = states.get(el);
  if (st) {
    st.lie = 0;
    st.t.lie = 0;
    st.c.lie = 0;
  }
  el.style.removeProperty('--lx');
  el.style.removeProperty('--ly');
  if (st) paint(st);
}

export type Listening = { unmoved(): void; stop(): void };
/* a live card answers the pointer and tells the part under it */
export function listen(
  el: HTMLElement,
  o: { onPart: (part: string | null, side: string) => void; flying: () => boolean },
): Listening {
  const ac = new AbortController();
  const on = { signal: ac.signal };
  const amp = (): number => LEAN[el.dataset.size ?? ''] ?? 0;
  el.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || reduced()) return;
      const st = pose(el);
      const b = el.getBoundingClientRect();
      const px = (e.clientX - b.left) / b.width - 0.5;
      const py = (e.clientY - b.top) / b.height - 0.5;
      st.hot = true;
      Object.assign(st.t, {
        ry: px * 2 * amp(),
        rx: -py * 2 * amp() * 0.8,
        z: e.buttons ? 1 : lift(el),
        gx: px * 2,
        gy: py * 2,
        gl: GLOSS,
        lie: 0,
      });
      wake(st);
    },
    on,
  );
  el.addEventListener(
    'pointerleave',
    () => {
      const st = states.get(el);
      if (st && !el.matches(':focus-visible')) rest(st);
      else if (st) focusPose(el);
    },
    on,
  );
  /* el's `at` is where the pointer was when the card was made, stopped flying or was left; the first move away from
     there counts */
  let over: string | null = null;
  let moved = false;
  let at: Pt | null = ptr && { x: ptr.x, y: ptr.y };
  const tell = (p: string | null): void => {
    if (p === over) return;
    over = p;
    const side = el.dataset.side ?? 'front';
    el.dispatchEvent(new CustomEvent('ipc:part', { bubbles: true, detail: { part: p, side, card: el } }));
    o.onPart(p, side);
  };
  const partAt = (e: Event): string | null => {
    const t = e.target;
    const n = t instanceof Element ? t.closest<HTMLElement>('[data-part]') : null;
    return n ? (n.dataset.part ?? null) : null;
  };
  const unmoved = (): void => {
    moved = false;
    at = ptr && { x: ptr.x, y: ptr.y };
    tell(null);
  };
  el.addEventListener(
    'pointermove',
    (e) => {
      if (!moved) {
        if (o.flying()) return;
        if (!at) {
          at = { x: e.clientX, y: e.clientY };
          return;
        }
        if (e.clientX === at.x && e.clientY === at.y) return;
        moved = true;
      }
      tell(partAt(e));
    },
    on,
  );
  el.addEventListener(
    'pointerover',
    (e) => {
      if (moved) tell(partAt(e));
    },
    on,
  );
  el.addEventListener('pointerleave', unmoved, on);
  el.addEventListener(
    'pointerdown',
    () => {
      const st = states.get(el);
      if (st && !reduced()) {
        st.t.z = 1;
        wake(st);
      }
    },
    on,
  );
  el.addEventListener(
    'pointerup',
    () => {
      const st = states.get(el);
      if (st?.hot) {
        st.t.z = lift(el);
        wake(st);
      }
    },
    on,
  );
  el.addEventListener(
    'focus',
    () => {
      if (el.matches(':focus-visible')) focusPose(el);
    },
    on,
  );
  el.addEventListener(
    'blur',
    () => {
      const st = states.get(el);
      if (st) rest(st);
    },
    on,
  );
  return {
    unmoved,
    stop: () => {
      ac.abort();
      const st = states.get(el);
      if (st) moving.delete(st);
    },
  };
}

/* ---------- the turn ---------- */
/* The turn, in 420 ms: the card comes off the table, and each side is as bright as it faces the lamp. The turn is one
   number, --turn (0 the front, 1 the back), registered (card.css): card.css turns the card by it and dims each face by
   the same number, so a turn stopped half way and sent back dims exactly as far as it went. A second gesture during a
   turn turns the card round from where it is; nothing starts again from zero. `turned` is called once the card's
   data-side has changed. */
const heaves = new WeakMap<HTMLElement, Animation>();
const ends = new WeakMap<HTMLElement, (e: TransitionEvent) => void>();
export function turned(el: HTMLElement, side: string, quiet: boolean): void {
  const turn = el.querySelector<HTMLElement>('.ipc-turn');
  const heave = el.querySelector<HTMLElement>('.ipc-heave');
  if (!turn || !heave || !el.querySelector('.ipc-back')) return;
  const st = states.get(el);
  if (st) paint(st);
  if (reduced()) return;
  if (quiet) {
    /* a screen put back as it was: the card is on its side at once */
    turn.style.transition = 'none';
    getComputedStyle(turn).getPropertyValue('--turn');
    turn.style.transition = '';
    return;
  }
  const u = el.offsetWidth / 100;
  const D = 420;
  const ease = 'cubic-bezier(.3,.6,.3,1)';
  const lift = (): Animation =>
    heave.animate(
      [
        { transform: 'translateZ(0) rotateX(0)' },
        { transform: `translateZ(${11 * u}px) rotateX(${side === 'back' ? 5 : -5}deg)`, offset: 0.4 },
        { transform: `translateZ(${-0.4 * u}px) rotateX(0)`, offset: 0.88 },
        { transform: 'translateZ(0) rotateX(0)' },
      ],
      { duration: D, easing: ease },
    );
  flag(el, 'is-turning', true);
  /* the side turned away is back in sight for the turn (card.css .is-turning) and leaves when the turn and its lift are
     over; a turn sent back while it runs takes the lift back down the way it came */
  const running = (): boolean =>
    turn
      .getAnimations()
      .some((a) => a instanceof CSSTransition && a.transitionProperty === '--turn' && a.playState === 'running');
  const settle = (): void => {
    if (!running() && !heaves.has(el)) flag(el, 'is-turning', false);
  };
  const up = heaves.get(el);
  if (up && up.playState === 'running') up.reverse();
  else {
    const an = lift();
    heaves.set(el, an);
    const end = (): void => {
      if (heaves.get(el) === an) {
        heaves.delete(el);
        settle();
      }
    };
    an.onfinish = end;
    an.oncancel = end;
  }
  const old = ends.get(el);
  if (old) {
    turn.removeEventListener('transitionend', old);
    turn.removeEventListener('transitioncancel', old);
  }
  const onEnd = (e: TransitionEvent): void => {
    if (e.target === turn && e.propertyName === '--turn') settle();
  };
  ends.set(el, onEnd);
  turn.addEventListener('transitionend', onEnd);
  turn.addEventListener('transitioncancel', onEnd);
  /* a card that is not drawn (out of the page, display:none) does not turn: nothing will end, so nothing is waited for */
  getComputedStyle(turn).getPropertyValue('--turn');
  if (!running()) {
    heaves.get(el)?.cancel();
    flag(el, 'is-turning', false);
  }
}

/* ---------- the mark ---------- */
/* where a part is on its sheet, in px of the sheet as laid out (a card that is flying or leaning measures the same) */
function boxIn(node: HTMLElement, root: HTMLElement): { x: number; y: number; w: number; h: number } | null {
  let x = 0;
  let y = 0;
  let n: Element | null = node;
  while (n instanceof HTMLElement && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent;
  }
  return n === root ? { x, y, w: node.offsetWidth, h: node.offsetHeight } : null;
}
/* Point at a part: corner brackets and a rule in the model's ink at its left (black where the part lies on the ink).
   The key is drawn by the card in the print of the part; this lays it around the part. `fresh`: the key has just been
   drawn (it fades in, it does not slide); `still`: a screen put back (no slide). */
export function placeKey(
  key: HTMLElement,
  target: HTMLElement,
  o: { fresh: boolean; still: boolean; model: boolean },
): void {
  const print = target.closest<HTMLElement>('.ipc-print');
  if (!print) return;
  const b = boxIn(target, print);
  const u = print.offsetWidth / 100;
  if (!b || !u || !b.w) return; /* not laid out yet: the mark is laid when the card is drawn again */
  /* out into the margin by a little; a part that runs edge to edge (the band) is bracketed just inside its edges */
  const bleed = b.w >= print.offsetWidth - 1;
  const padX = bleed ? -1.5 * u : Math.min(2.2 * u, b.x - 1.2 * u);
  const padY = bleed ? -1.5 * u : target.classList.contains('ipc-cr') ? 0 : 0.9 * u;
  const x = (b.x - padX) / u;
  const y = (b.y - padY) / u;
  const w = (b.w + 2 * padX) / u;
  const h = (b.h + 2 * padY) / u;
  key.classList.toggle('is-on-ink', !!target.closest('.ipc-field:not(.is-open)') || o.model);
  const calm = reduced();
  const quiet = o.fresh || o.still;
  if (quiet || calm) key.style.transition = 'none';
  key.style.width = `calc(var(--u)*${w.toFixed(2)})`;
  key.style.height = `calc(var(--u)*${h.toFixed(2)})`;
  key.style.transform = `translate(calc(var(--u)*${x.toFixed(2)}),calc(var(--u)*${y.toFixed(2)}))`;
  if (quiet) {
    key.getBoundingClientRect();
    if (!calm) key.style.transition = '';
  }
  if (o.fresh && !calm && !o.still)
    key.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
}
/* the place of a mark is written in the card's unit, which follows the window at once: the mark goes with it, it does
   not slide */
if (typeof window !== 'undefined') {
  let t = 0;
  window.addEventListener('resize', () => {
    const keys = document.querySelectorAll<HTMLElement>('.ipc-key');
    if (!keys.length) return;
    for (const k of keys) k.style.transition = 'none';
    cancelAnimationFrame(t);
    t = requestAnimationFrame(() => {
      t = requestAnimationFrame(() => {
        if (!reduced()) for (const k of document.querySelectorAll<HTMLElement>('.ipc-key')) k.style.transition = '';
      });
    });
  });
}

/* ---------- the wipe of a part that arrives (Card.show) ---------- */
export function wipeIn(n: Element): void {
  if (reduced()) return;
  n.animate(
    [
      { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
      { clipPath: 'inset(0 0 0 0)', opacity: 1 },
    ],
    { duration: 300, easing: 'cubic-bezier(.3,.6,.3,1)' },
  );
}
