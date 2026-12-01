/* Every move of the app runs on one engine: react-spring (./engine.ts), driven from code. A move is a spring that
   drives a few numbers of one element and writes them on it through the CSSOM (el.style), after mount: nothing that
   moves is written in markup, so a prerendered page carries no style attribute and hydrates as it was drawn.

   - One move per element and slot ('pose', 'fly', 'turn'...). A new move in a slot takes over from where the element
     is, at the speed it has: its values and their velocity carry over, nothing jumps or starts again from zero.
   - The first frame of a move is written at once, in the task of the change it answers: the frame painted next shows
     the element where it leaves from, never first where it goes.
   - Every move comes to rest within 500 ms (spring.test.ts), and is quiet under prefers-reduced-motion: nothing is
     written, the element stays where it is laid out.
   - The engine is a chunk of its own, loaded once the page has loaded (warm(), from the frame). A move asked for
     before it is in holds its first frame and starts when it lands; if it cannot load, the move ends where it rests.

   The registry of the moves (`slots`, the moves waiting for the engine, the engine once loaded) is the one
   module-level state of the motion engine. */
import { reduced } from '../lib/media';

/* the numbers a move drives, by name: spring(el, 'fade', {from: {o: 1}, to: {o: 0}, write: (v) => v.o ...}) */
export type Vals<K extends string = string> = { readonly [P in K]?: number | undefined };
/* a spring's feel: its period in seconds, were it not damped, and its damping ratio (1: it comes to rest without
   passing its mark; under 1 it passes it a little and comes back) */
export type Feel = { readonly frequency: number; readonly damping: number };

/* a card or a piece that travels across the page: half way in 60 ms, 90 % in 140 ms, at rest within 450 ms however far */
export const MOVE: Feel = { frequency: 0.22, damping: 1 };
/* a card of a hand dealt or laid again: stiffer, so that the last card of a staggered hand is down within 500 ms */
export const DEAL: Feel = { frequency: 0.18, damping: 1 };
/* what arrives where it stands: its opacity, a rise of a few px, a band printed again */
export const FADE: Feel = { frequency: 0.2, damping: 1 };
/* a change-over at one place (a card for its small form), in 100 ms */
export const SWAP: Feel = { frequency: 0.08, damping: 1 };
/* the turn of a card: it passes its side by 3 % and settles back, within 400 ms */
export const TURN: Feel = { frequency: 0.3, damping: 0.75 };
/* a column of a numeral rolling to its new figure */
export const ROLL: Feel = { frequency: 0.25, damping: 0.85 };
/* a card answering the pointer: it follows the pointer at once and closes 30 % of the way a frame (60 Hz)
   (overdamped: its slow time is 47 ms, its fast one 3 ms) */
export const POINT: Feel = { frequency: 0.0788, damping: 2 };

/* the engine's numbers, whatever their names */
type Nums = Record<string, number>;

/* how near its mark a number is at rest: px for an offset, a ratio for a scale or an opacity */
const PRECISION: Vals = { x: 0.2, y: 0.2, s: 0.0005, sx: 0.0005, sy: 0.0005, o: 0.004, t: 0.001 };
const precisionOf = (k: string, p: Vals | undefined): number => p?.[k] ?? PRECISION[k] ?? 0.005;

/* the numbers that are set, as the engine reads them */
function nums(v: Vals): Nums {
  const out: Nums = {};
  for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = x;
  return out;
}

/* the time a spring takes to come to rest from `distance` away, in ms: react-spring's own integration (1 ms steps),
   so a caller that waits for a move (a scroll) knows how long it is */
export function settles(feel: Feel, distance: number, precision: number, velocity = 0): number {
  const tension = ((2 * Math.PI) / feel.frequency) ** 2;
  const friction = (4 * Math.PI * feel.damping) / feel.frequency;
  const rest = precision / 10;
  let x = distance;
  let v = velocity;
  let t = 0;
  while (t < 5000 && !(Math.abs(v) <= rest && Math.abs(x) <= precision)) {
    v += -tension * 1e-6 * x - friction * 1e-3 * v;
    x += v;
    t++;
  }
  return t;
}

/* ---------------- the engine, loaded once the page has loaded ---------------- */
type Engine = typeof import('./engine');
type Ctrl = InstanceType<Engine['Controller']>;
let engine: Engine | null = null;
let loading: Promise<void> | null = null;
const waiting = new Set<Live>();

/* never rejects: an engine that cannot load ends every move held where it rests, and a later move asks again */
export function warm(): Promise<void> {
  loading ??= import('./engine').then(
    (m) => {
      engine = m;
      for (const l of [...waiting]) go(l);
      waiting.clear();
    },
    () => {
      loading = null;
      for (const l of [...waiting]) {
        l.spec.write(l.to);
        finish(l, true);
      }
    },
  );
  return loading;
}

/* ---------------- a move ---------------- */
export type Spec<K extends string = string> = {
  /* where the numbers start, and where they go */
  from: Vals<K>;
  to: Vals<K>;
  feel: Feel;
  /* ms before it starts: the first frame is written meanwhile */
  delay?: number;
  /* how near its mark each number is at rest (else PRECISION) */
  precision?: Vals<K> | undefined;
  /* the speed each number starts at, per ms; by default the speed of the move this one takes over from */
  velocity?: Vals | undefined;
  /* leaves in the next frame of the engine, not the frame after: a move that answers the pointer, asked for in an
     event, never in a long task */
  prompt?: boolean;
  /* writes the numbers on the element: called at once with `from`, then once a frame */
  write(v: Vals<K>): void;
  /* called once: at rest (true), or stopped or taken over by another move (false) */
  end?(rest: boolean): void;
};
type Live = {
  spec: Spec;
  key: object;
  slot: string;
  vals: Nums;
  to: Nums;
  vel: Vals | undefined;
  asked: number;
  ctrl: Ctrl | null;
  over: boolean;
};
export type Run<K extends string = string> = {
  /* sends the move to other numbers from where it is, at the speed it has */
  aim(to: Vals<K>): void;
  /* stops it where it is (its end is told: false) */
  stop(): void;
  /* the numbers written last */
  readonly vals: Vals;
};
/* a move stopped: its numbers and their speed, to take over from */
export type Was = { vals: Vals; vel: Vals };

const slots = new WeakMap<object, Map<string, Live>>();

function speedOf(l: Live): Vals {
  if (!l.ctrl) return { ...(l.vel ?? {}) };
  const v: Nums = {};
  for (const k of Object.keys(l.to)) {
    const s = l.ctrl.springs[k]?.velocity;
    v[k] = typeof s === 'number' ? s : (l.vel?.[k] ?? 0);
  }
  return v;
}

function finish(l: Live, rest: boolean): void {
  if (l.over) return;
  l.over = true;
  waiting.delete(l);
  l.ctrl?.stop();
  const m = slots.get(l.key);
  if (m?.get(l.slot) === l) m.delete(l.slot);
  l.spec.end?.(rest);
}

/* A move leaves at the next frame, from the first frame written at once: the engine's clock counts from the frame
   before, and a screen drawn in a long task would otherwise have the move leap by that task's time in its first step
   (WAAPI starts an animation's clock at its first frame the same way). */
function go(l: Live): void {
  requestAnimationFrame(() => launch(l));
}
function launch(l: Live): void {
  if (l.over || !engine) return;
  const c: Ctrl = new engine.Controller();
  l.ctrl = c;
  const { frequency, damping } = l.spec.feel;
  void c.start({
    from: l.vals,
    to: l.to,
    delay: Math.max(0, (l.spec.delay ?? 0) - (performance.now() - l.asked)),
    config: (k: string) => ({
      frequency,
      damping,
      precision: precisionOf(k, l.spec.precision),
      velocity: l.vel?.[k] ?? 0,
    }),
    onChange: () => {
      if (l.over) return;
      l.vals = nums(c.get());
      l.spec.write(l.vals);
    },
    onRest: () => {
      if (!l.over && c.idle) finish(l, true);
    },
  });
}

/* the move in a slot of an element stopped where it is, and its numbers and speed, to take over from */
export function release(key: object, slot: string): Was | null {
  const l = slots.get(key)?.get(slot);
  if (!l) return null;
  const was = { vals: { ...l.vals }, vel: speedOf(l) };
  finish(l, false);
  return was;
}

const near = (a: Nums, b: Nums, p: Vals | undefined): boolean =>
  Object.keys(b).every((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) <= precisionOf(k, p));

function register(l: Live): void {
  let m = slots.get(l.key);
  if (!m) {
    m = new Map();
    slots.set(l.key, m);
  }
  m.set(l.slot, l);
}

/* a move of one element (`key`, in `slot`): takes over the move in the slot, writes `from` at once, then springs to
   `to`. Null under reduced motion (its end is told at once, at rest) or when there is nowhere to go. */
export function spring<K extends string>(key: object, slot: string, spec: Spec<K>): Run<K> | null {
  const was = slots.get(key)?.get(slot);
  const vel = spec.velocity ?? (was ? speedOf(was) : undefined);
  if (was) finish(was, false);
  const from = nums(spec.from);
  const to = nums(spec.to);
  const still = !vel || Object.values(vel).every((v) => v === undefined || Math.abs(v) < 1e-6);
  if (reduced() || (still && near(from, to, spec.precision))) {
    spec.end?.(true);
    return null;
  }
  const l: Live = { spec, key, slot, vals: from, to, vel, asked: performance.now(), ctrl: null, over: false };
  register(l);
  l.spec.write(l.vals);
  if (engine) (spec.prompt ? launch : go)(l);
  else {
    waiting.add(l);
    void warm();
  }
  return {
    aim(next) {
      if (l.over) return;
      l.to = nums(next);
      if (!l.ctrl) return;
      const { frequency, damping } = l.spec.feel;
      void l.ctrl.start({
        to: l.to,
        config: (k: string) => ({ frequency, damping, precision: precisionOf(k, l.spec.precision) }),
      });
    },
    stop: () => finish(l, false),
    get vals() {
      return l.vals;
    },
  };
}

/* ---------------- a pose: an element drawn off where it is laid out ---------------- */
/* x, y: an offset (px, or em); s: a scale, or sx and sy; o: an opacity. Rest: no offset, scale 1, opacity 1. */
type PoseKey = 'x' | 'y' | 's' | 'sx' | 'sy' | 'o';
export type Pose = Vals<PoseKey>;
const REST: Readonly<Record<PoseKey, number>> = { x: 0, y: 0, s: 1, sx: 1, sy: 1, o: 1 };
const KEYS: readonly PoseKey[] = ['x', 'y', 's', 'sx', 'sy', 'o'];

type Styled = Element & ElementCSSInlineStyle;
/* writes a pose on an element, and gives the element back its own inline style for what it wrote when the move ends
   (a move in another slot may be writing the rest). A transition the style sheet sets on what the move writes
   (transform, opacity) is held off while it moves. */
function poser(el: Styled, o: { origin?: string | undefined; unit?: 'px' | 'em' | undefined }) {
  const st = el.style;
  const was = { transform: st.transform, opacity: st.opacity, origin: st.transformOrigin, transition: st.transition };
  let moved = false;
  let faded = false;
  let held = false;
  const u = o.unit ?? 'px';
  return {
    write({ x, y, s, sx, sy, o: op }: Pose): void {
      const t: string[] = [];
      if (x != null || y != null) t.push(`translate(${(x ?? 0).toFixed(3)}${u},${(y ?? 0).toFixed(3)}${u})`);
      if (s != null) t.push(`scale(${s.toFixed(5)})`);
      else if (sx != null || sy != null) t.push(`scale(${(sx ?? 1).toFixed(5)},${(sy ?? 1).toFixed(5)})`);
      if (!moved && !faded) {
        /* first frame: a transition of the style sheet on what moves is held off */
        held = /\b(all|transform|opacity)\b/.test(getComputedStyle(el).transitionProperty);
        if (held) st.transition = 'none';
        if (t.length && o.origin) st.transformOrigin = o.origin;
      }
      if (t.length) {
        moved = true;
        st.transform = t.join(' ');
      }
      if (op != null) {
        faded = true;
        st.opacity = op.toFixed(4);
      }
    },
    restore(): void {
      if (moved) {
        st.transform = was.transform;
        if (o.origin) st.transformOrigin = was.origin;
      }
      if (faded) st.opacity = was.opacity;
      if (held) st.transition = was.transition;
      if (!el.getAttribute('style')) el.removeAttribute('style');
    },
  };
}

export type ArriveOptions = {
  slot?: string;
  feel?: Feel;
  delay?: number;
  /* the pose it goes to (rest by default) */
  to?: Pose;
  origin?: string;
  unit?: 'px' | 'em';
  /* at its end the element keeps the pose written last (it is drawn anew by React, or removed) */
  keep?: boolean;
  end?(rest: boolean): void;
};

/* an element arrives where it is laid out, from a pose: `from`, or what from(el) measures once the move it may be in
   has been stopped and taken off (the element is measured where it is laid out). FLIP: it is laid out at its new
   place already; it is drawn from where it was, and goes. */
export function arrive(el: Styled, from: Pose | ((el: Styled) => Pose | null), o: ArriveOptions = {}): Run | null {
  const slot = o.slot ?? 'pose';
  const was = release(el, slot);
  if (reduced()) return null;
  const f = typeof from === 'function' ? from(el) : from;
  if (!f) return null;
  const fv: Record<PoseKey, number | undefined> = { ...REST_NONE };
  const tv: Record<PoseKey, number | undefined> = { ...REST_NONE };
  for (const k of KEYS) {
    const a = f[k];
    const b = o.to?.[k];
    /* asked for: from where it is said to be, to where it is said to go (rest by default) */
    if (a != null || b != null) {
      fv[k] = a ?? REST[k];
      tv[k] = b ?? REST[k];
    } else if (was?.vals[k] != null) {
      /* what the move taken over was drawing and this one does not ask for goes on to rest from where it is */
      fv[k] = was.vals[k];
      tv[k] = REST[k];
    }
  }
  const p = poser(el, o);
  return spring(el, slot, {
    from: fv,
    to: tv,
    feel: o.feel ?? MOVE,
    delay: o.delay ?? 0,
    /* an offset in em is at rest within a hundredth of one (0.2 px of a 20 px type) */
    precision: o.unit === 'em' ? { x: 0.01, y: 0.01 } : undefined,
    velocity: was?.vel,
    write: p.write,
    end(rest) {
      if (!o.keep) p.restore();
      o.end?.(rest);
    },
  });
}
const REST_NONE: Record<PoseKey, number | undefined> = {
  x: undefined,
  y: undefined,
  s: undefined,
  sx: undefined,
  sy: undefined,
  o: undefined,
};

/* a pose held where it is (an element kept unseen until another move takes it over): stopped by release() or by the
   next move in its slot, which gives the element back its own style */
export function hold(el: Styled, pose: Pose, slot = 'pose'): void {
  release(el, slot);
  if (reduced()) return;
  const p = poser(el, {});
  const v = nums(pose);
  p.write(v);
  register({
    spec: { from: v, to: v, feel: FADE, write: p.write, end: () => p.restore() },
    key: el,
    slot,
    vals: v,
    to: v,
    vel: undefined,
    asked: performance.now(),
    ctrl: null,
    over: false,
  });
}

/* an element printed again from its left edge (a clip that opens, as a band or a part of a card is printed): nothing of
   it moves. opaque: at full opacity while it is wiped in (a part of a card whose opacity the style sheet brings up). */
export function wipe(el: Styled, o: { opaque?: boolean; feel?: Feel; slot?: string } = {}): Run | null {
  const slot = o.slot ?? 'wipe';
  release(el, slot);
  if (reduced()) return null;
  const st = el.style;
  const was = { clip: st.clipPath, opacity: st.opacity, transition: st.transition };
  st.transition = 'none';
  if (o.opaque) st.opacity = '1';
  return spring(el, slot, {
    from: { w: 100 },
    to: { w: 0 },
    feel: o.feel ?? FADE,
    precision: { w: 0.1 },
    write: ({ w }) => {
      st.clipPath = `inset(0 ${(w ?? 0).toFixed(2)}% 0 0)`;
    },
    end: () => {
      st.clipPath = was.clip;
      st.opacity = was.opacity;
      st.transition = was.transition;
      if (!el.getAttribute('style')) el.removeAttribute('style');
    },
  });
}
