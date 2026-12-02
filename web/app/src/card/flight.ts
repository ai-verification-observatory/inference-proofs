/* A card that travels across the page. The card is already at its new place: it travels there from `from`, square (no
   lean), on a spring (app/spring.ts): it comes off the table as it leaves and is down when it lands, the height of its
   arc a measure of the way it has to go. A new flight of a card in flight takes over from where the card is, at the
   speed it has. Under the bar: z 40 to 50. Quiet under reduced motion.
   A card drawn by Card holds the part under the pointer while it flies: nothing is told until the pointer moves on the
   landed card. */
import { type Feel, MOVE, type Run, release, spring } from '../app/spring';
import { frame } from '../app/store';
import { reduced } from '../lib/media';
import type { CardHandle } from './handle';
import { heave } from './motion/heave';
import { paint, unmoved } from './motion/pose';
import { type Motion, motionOf } from './motion/registry';

type FlightOptions = {
  delay?: number;
  /* the spring: MOVE by default, DEAL for a card of a hand */
  feel?: Feel;
  z?: number;
  /* until 150 ms after it has landed the card takes no mouse click (keys stay live) */
  guard?: boolean;
  /* an arrival, not a move: it does not play while a screen is put back as it was */
  entrance?: boolean;
};
const GUARD_MS = 150;

const elOf = (c: CardHandle | HTMLElement): HTMLElement | null => (c instanceof HTMLElement ? c : c.el);

function lands(m: Motion | null, guard: boolean): void {
  if (!m) return;
  m.flags.set({ flying: false });
  unmoved(m);
  paint(m);
  if (guard) m.refuseUntil = performance.now() + GUARD_MS;
}

export function flight(card: CardHandle | HTMLElement, from: DOMRect | null, o: FlightOptions = {}): Run | null {
  const el = elOf(card);
  if (!el) return null;
  const m = motionOf(el);
  /* a card in flight is taken where it is: the flight stops, the card is back at its place, measured from there */
  const carry = m?.heave.fly ?? 0;
  const was = release(el, 'fly');
  if (!from || reduced()) return null;
  if (o.entrance && frame().still) return null;
  const to = el.getBoundingClientRect();
  if (!to.width) return null;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = from.width / to.width;
  const dist = Math.hypot(dx, dy);
  if (dist < 1 && Math.abs(s - 1) < 0.01) return null;
  const u = to.width / 100;
  /* the top of its arc, in px off the table; a flight that takes over carries the height the card was at */
  const up = Math.min(15, 4 + dist / 40) * u;
  const s0 = s - 1;
  const z = el.style.zIndex;
  const tf = el.style.transform;
  el.style.zIndex = String(Math.max(40, Math.min(50, o.z ?? 40)));
  if (m) {
    unmoved(m);
    m.flags.set({ flying: true });
    if (o.guard) m.refuseUntil = Number.POSITIVE_INFINITY;
  }
  return spring(el, 'fly', {
    from: { x: dx, y: dy, s },
    to: { x: 0, y: 0, s: 1 },
    feel: o.feel ?? MOVE,
    delay: o.delay ?? 0,
    velocity: was?.vel,
    write: ({ x = 0, y = 0, s: k = 1 }) => {
      el.style.transform = `translate(${x.toFixed(3)}px,${y.toFixed(3)}px) scale(${k.toFixed(5)})`;
      /* r: the share of the way still to go (1 when it leaves, 0 when it has landed) */
      const r = Math.min(
        1,
        Math.max(dist > 1 ? Math.hypot(x, y) / dist : 0, Math.abs(s0) > 0.01 ? Math.abs(k - 1) / Math.abs(s0) : 0),
      );
      if (m) heave(m, 'fly', up * 4 * r * (1 - r) + carry * r);
    },
    end: () => {
      el.style.transform = tf;
      el.style.zIndex = z;
      if (m) heave(m, 'fly', 0);
      if (!el.getAttribute('style')) el.removeAttribute('style');
      lands(m, !!o.guard);
    },
  });
}
