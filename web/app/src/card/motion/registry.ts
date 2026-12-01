/* The card's part of the motion engine: one record for each card drawn, from its first commit to its last, keyed by
   its element (a flight is asked for by element, from any view). It holds what the card's moves share: the pose
   that answers the pointer, how far the card is off the table, its turn, the clicks it refuses after landing, the
   part under the pointer. Its flags are the card's classes while it is off the table (is-lit, is-raised,
   is-turning, is-flying): the card reads them as a store, so React writes every class the card has. */
import type { Side, Size } from '../model';

/* ---------- the flags, a store the card reads ---------- */
export type Flags = {
  readonly lit: boolean;
  readonly raised: boolean;
  readonly turning: boolean;
  readonly flying: boolean;
};
const AT_REST: Flags = { lit: false, raised: false, turning: false, flying: false };
const FLAGS = ['lit', 'raised', 'turning', 'flying'] as const satisfies readonly (keyof Flags)[];
type FlagStore = {
  get(): Flags;
  set(changed: Partial<Flags>): void;
  subscribe(listener: () => void): () => void;
};
export function flagStore(): FlagStore {
  let flags = AT_REST;
  const listeners = new Set<() => void>();
  return {
    get: () => flags,
    set(changed) {
      const next = { ...flags, ...changed };
      if (FLAGS.every((k) => next[k] === flags[k])) return;
      flags = next;
      for (const l of listeners) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/* ---------- the record ---------- */
/* the pose that answers the pointer: tilt (degrees), lift (px) and the light across the face (-1 to 1, and its
   strength); `hot` while the pointer is on the card */
export type Pose = { rx: number; ry: number; z: number; gx: number; gy: number; gl: number };
export const FLAT: Pose = { rx: 0, ry: 0, z: 0, gx: 0, gy: 0, gl: 0 };
export type Answer = { hot: boolean; c: Pose; t: Pose; aim: ((to: Pose) => void) | null };
/* how far the card is off the table, in px, for its flight and its turn at once; the turn leans it (degrees) */
export type Heave = { fly: number; turn: number; rx: number };
/* the turn: at rest on the side the card shows, or turning, leaning the way the first gesture sent it */
export type Turn = { at: 'rest' } | { at: 'turning'; lean: 1 | -1 };
/* the part under the pointer: told only once the pointer has really moved over the card, from where it was (`from`)
   when the card was drawn, landed or was left */
export type Told = { part: string | null; moved: boolean; from: Point | null };
type Point = { x: number; y: number };

export type Motion = {
  readonly el: HTMLElement;
  readonly flags: FlagStore;
  size: Size;
  side: Side;
  answer: Answer | null;
  heave: Heave;
  turn: Turn;
  /* a mouse click is refused until this time (performance.now()): a card that has just flown under the pointer does
     not take the second click of a double click */
  refuseUntil: number;
  told: Told;
  /* tells the card's view the part under the pointer (null: none); set while the card is live */
  tell: ((part: string | null, side: Side) => void) | null;
};

const cards = new WeakMap<Element, Motion>();
export const motionOf = (el: Element): Motion | null => cards.get(el) ?? null;

export function attach(el: HTMLElement, flags: FlagStore, size: Size, side: Side): Motion {
  follow();
  const m: Motion = {
    el,
    flags,
    size,
    side,
    answer: null,
    heave: { fly: 0, turn: 0, rx: 0 },
    turn: { at: 'rest' },
    refuseUntil: 0,
    told: { part: null, moved: false, from: pointer },
    tell: null,
  };
  cards.set(el, m);
  return m;
}
export function detach(m: Motion): void {
  if (cards.get(m.el) === m) cards.delete(m.el);
}

/* ---------- where the pointer last was, on the page (one listener, from the first card drawn) ---------- */
let pointer: Point | null = null;
let following = false;
function follow(): void {
  if (following) return;
  following = true;
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'touch') pointer = { x: e.clientX, y: e.clientY };
    },
    { capture: true, passive: true },
  );
}
export const pointerAt = (): Point | null => pointer;
