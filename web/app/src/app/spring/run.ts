/* The engine's moves: one move per element and slot, taken over from where it is, and the registry of the moves
   (app/spring.ts states the engine's contract). */
import { reduced } from '../../lib/media';
import type { Feel, Vals } from './feel';

/* the engine's numbers, whatever their names */
type Nums = Record<string, number>;

/* how near its mark a number is at rest: px for an offset, a ratio for a scale or an opacity */
const PRECISION: Vals = { x: 0.2, y: 0.2, s: 0.0005, sx: 0.0005, sy: 0.0005, o: 0.004, t: 0.001 };
const precisionOf = (k: string, p: Vals | undefined): number => p?.[k] ?? PRECISION[k] ?? 0.005;

/* the numbers that are set, as the engine reads them */
export function nums(v: Vals): Nums {
  const out: Nums = {};
  for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = x;
  return out;
}

/* ---------------- the engine, loaded once the page has loaded ---------------- */
type Engine = typeof import('../engine');
type Ctrl = InstanceType<Engine['Controller']>;
let engine: Engine | null = null;
let loading: Promise<void> | null = null;
const waiting = new Set<Live>();

/* never rejects: an engine that cannot load ends every move held where it rests, and a later move asks again */
export function warm(): Promise<void> {
  loading ??= import('../engine').then(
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
export type Live = {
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
/* what a move hears from the engine: a frame, and its rest. The engine keeps these with the update that gave them, so
   every update of a move (its launch and each aim) gives them again: an aim without them goes on unseen. */
function handlers(l: Live, c: Ctrl): { onChange: () => void; onRest: () => void } {
  return {
    onChange: () => {
      if (l.over) return;
      l.vals = nums(c.get());
      l.spec.write(l.vals);
    },
    onRest: () => {
      if (!l.over && c.idle) finish(l, true);
    },
  };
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
    ...handlers(l, c),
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

export function register(l: Live): void {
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
        ...handlers(l, l.ctrl),
      });
    },
    stop: () => finish(l, false),
    get vals() {
      return l.vals;
    },
  };
}
