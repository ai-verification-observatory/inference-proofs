/* What a card does under the pointer, after it is drawn (all of it imperative, in effects: nothing here is rendered).

   The answer to a pointer: a spring of the card's pose (app/spring.ts, POINT) that follows the pointer. A card on the
   table leans 2 degrees at most and comes up 6 px; a card in hand does not lean (it is being read): it comes up 4 px. No shadow: the hard cut edge of
   the stock grounds the card. Everything settles in under 300 ms. The light is half what the lamp gives on a turn, and
   it falls on stock and ink only: black type stays black (card.css).

   The part under the pointer is told (the 'ipc:part' event, and onPart) only once the pointer has really moved over
   the card: a card that lands under a resting pointer, or is drawn under it, tells nothing.

   The classes a card takes while it is off the table (is-lit, is-raised, is-turning, is-flying) are its flags: set
   here, and set again after every render of the card (React writes the class attribute it renders). */
import { arrive, FADE, POINT, release, SWAP, spring, TURN, type Vals, wipe } from '../app/spring';
import { reduced } from '../lib/media';

/* ---------- the two numbers a card is drawn by, registered as js/card.js registered them: the model's ink (--m) and the
   side it shows (--turn). By script, as js/card.js did. Where it fails (registered already) the CSS still reads them;
   nothing is drawn differently at rest. ---------- */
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
/* the pose goes to its target (st.t) from where it is, at the speed it has: the spring of the card's answer */
const AT = { rx: 0.004, ry: 0.004, z: 0.004, gx: 0.004, gy: 0.004, gl: 0.004, lie: 0.004 };
const aims = new WeakMap<State, { aim(to: Vals): void }>();
const valsOf = (p: Pose): Vals => ({ ...p });
function wake(st: State): void {
  const run = aims.get(st);
  if (run) {
    run.aim(valsOf(st.t));
    return;
  }
  const r = spring(st.el, 'point', {
    from: valsOf(st.c),
    to: valsOf(st.t),
    feel: POINT,
    precision: AT,
    prompt: true,
    write: (v) => {
      for (const k of KEYS) st.c[k] = v[k] ?? st.c[k];
      paint(st);
    },
    end: () => aims.delete(st),
  });
  if (r) aims.set(st, r);
}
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
      release(el, 'point');
    },
  };
}

/* ---------- the heave: how far the card is off the table, for its flight and its turn at once ---------- */
type Lift = { fly: number; turn: number; rx: number };
const lifts = new WeakMap<HTMLElement, Lift>();
export const heaved = (el: HTMLElement, part: 'fly' | 'turn'): number => lifts.get(el)?.[part] ?? 0;
export function heave(el: HTMLElement, part: 'fly' | 'turn', z: number, rx = 0): void {
  const h = el.querySelector<HTMLElement>('.ipc-heave');
  if (!h) return;
  const l = lifts.get(el) ?? { fly: 0, turn: 0, rx: 0 };
  l[part] = z;
  if (part === 'turn') l.rx = rx;
  if (Math.abs(l.fly) < 0.005 && Math.abs(l.turn) < 0.005 && Math.abs(l.rx) < 0.0005) {
    lifts.delete(el);
    h.style.removeProperty('transform');
    if (!h.getAttribute('style')) h.removeAttribute('style');
    return;
  }
  lifts.set(el, l);
  h.style.transform = `translateZ(${(l.fly + l.turn).toFixed(2)}px) rotateX(${l.rx.toFixed(3)}deg)`;
}

/* ---------- the turn ---------- */
/* The turn is one number, t (0 the front, 1 the back), on a spring (TURN, at rest within 400 ms): the card turns by it,
   each face dims as it turns from the lamp (the most when the card is edge on), and the card comes off the table by it
   (11 % of its width, leaning 5 degrees, edge on), all from the same number. A second gesture during a turn sends it
   back from where it is, at the speed it has: it comes back the way it went, as dimmed and as high as it got. At rest
   the card is drawn by card.css from its data-side (--turn) and nothing of the turn is left on it. `turned` is called
   once the card's data-side has changed. */
const leans = new WeakMap<HTMLElement, number>();
const bare = (n: HTMLElement): void => {
  if (!n.getAttribute('style')) n.removeAttribute('style');
};
export function turned(el: HTMLElement, side: string, quiet: boolean): void {
  const turn = el.querySelector<HTMLElement>('.ipc-turn');
  if (!turn || !el.querySelector('.ipc-back')) return;
  const st = states.get(el);
  if (st) paint(st);
  const to = side === 'back' ? 1 : 0;
  const was = release(el, 'turn');
  /* a screen put back as it was, reduced motion, or a card not drawn (out of the page, display:none): the card is on
     its side at once */
  if (reduced() || quiet || !el.getClientRects().length) {
    flag(el, 'is-turning', false);
    leans.delete(el);
    return;
  }
  /* the lean of the lift is the first turn's: a turn sent back comes down the way it went up */
  const lean = was ? (leans.get(el) ?? 1) : to === 1 ? 1 : -1;
  leans.set(el, lean);
  const u = el.offsetWidth / 100;
  const dims = [...el.querySelectorAll<HTMLElement>('.ipc-dim')];
  flag(el, 'is-turning', true);
  spring(el, 'turn', {
    from: { t: was?.vals.t ?? 1 - to },
    to: { t: to },
    feel: TURN,
    velocity: was?.vel,
    write: (v) => {
      const t = v.t ?? to;
      const a = Math.sin(Math.PI * t);
      turn.style.transform = `rotateY(${(-180 * t).toFixed(3)}deg)`;
      const dim = Math.min(0.64, Math.max(0, 0.64 * (1 - Math.abs(Math.cos(Math.PI * t)))));
      for (const d of dims) d.style.opacity = dim.toFixed(4);
      heave(el, 'turn', 11 * u * a, lean * 5 * a);
    },
    end: (rest) => {
      turn.style.removeProperty('transform');
      bare(turn);
      for (const d of dims) {
        d.style.removeProperty('opacity');
        bare(d);
      }
      heave(el, 'turn', 0, 0);
      if (rest) {
        flag(el, 'is-turning', false);
        leans.delete(el);
      }
    },
  });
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
  if (o.fresh && !calm && !o.still) arrive(key, { o: 0 }, { feel: SWAP, slot: 'fade' });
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
export function wipeIn(n: HTMLElement): void {
  wipe(n, { opaque: true });
}

/* ---------- another record on the same card: the ink changes through the old one (--m, mixed in sRGB) ---------- */
export function inkFrom(el: HTMLElement, from: string, to: string): void {
  release(el, 'ink');
  spring(el, 'ink', {
    from: { p: 0 },
    to: { p: 1 },
    feel: FADE,
    write: (v) => {
      el.style.setProperty('--m', `color-mix(in srgb, ${from}, ${to} ${((v.p ?? 1) * 100).toFixed(2)}%)`);
    },
    end: () => {
      el.style.removeProperty('--m');
      if (!el.getAttribute('style')) el.removeAttribute('style');
    },
  });
}
