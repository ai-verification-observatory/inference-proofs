/* A card that travels across the page (Card.flight, Card.deal, Card.reorder of js/card.js). The card is already at its
   new place: it travels there from `from`, square (no lean), on a spring (app/spring.ts): it comes off the table as it
   leaves and is down when it lands, the height of its arc a measure of the way it has to go. A new flight of a card in
   flight takes over from where the card is, at the speed it has. Under the bar: z 40 to 50.
   opts.guard: until 150 ms after it has landed the card takes no pointer click (the card's own capture listener reads
   data-landing). opts.entrance: an arrival, not a move: it does not play while frame().still. Quiet under reduced
   motion. Pass the card's handle when there is one: it holds the card's part events while it flies. */
import { DEAL, type Feel, MOVE, type Run, release, spring } from '../app/spring';
import { frame } from '../app/store';
import { reduced } from '../lib/media';
import type { CardHandle } from './Card';
import { heave, heaved } from './live';

type Flying = HTMLElement & { _landT?: number };
export type FlightOptions = {
  delay?: number;
  /* the spring: MOVE by default, DEAL for a card of a hand */
  feel?: Feel;
  z?: number;
  guard?: boolean;
  entrance?: boolean;
};

function elOf(c: CardHandle | HTMLElement): Flying | null {
  return c instanceof HTMLElement ? c : c.el;
}

export function flight(card: CardHandle | HTMLElement, from: DOMRect | null, o: FlightOptions = {}): Run | null {
  const el = elOf(card);
  const handle = card instanceof HTMLElement ? null : card;
  if (!el) return null;
  /* a card in flight is taken where it is: the flight stops, the card is back at its place, measured from there */
  const carry = heaved(el, 'fly');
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
  if (handle) handle.flying(true);
  else el.classList.add('is-flying');
  if (o.guard) {
    el.dataset.landing = '1';
    clearTimeout(el._landT);
  }
  return spring(el, 'fly', {
    from: { x: dx, y: dy, s },
    to: { x: 0, y: 0, s: 1 },
    feel: o.feel ?? MOVE,
    delay: o.delay ?? 0,
    velocity: was?.vel,
    write: (v) => {
      const x = v.x ?? 0;
      const y = v.y ?? 0;
      const k = v.s ?? 1;
      el.style.transform = `translate(${x.toFixed(3)}px,${y.toFixed(3)}px) scale(${k.toFixed(5)})`;
      /* r: the share of the way still to go (1 when it leaves, 0 when it has landed) */
      const r = Math.min(
        1,
        Math.max(dist > 1 ? Math.hypot(x, y) / dist : 0, Math.abs(s0) > 0.01 ? Math.abs(k - 1) / Math.abs(s0) : 0),
      );
      heave(el, 'fly', up * 4 * r * (1 - r) + carry * r);
    },
    end: () => {
      el.style.transform = tf;
      el.style.zIndex = z;
      heave(el, 'fly', 0);
      if (!el.getAttribute('style')) el.removeAttribute('style');
      if (handle) handle.flying(false);
      else el.classList.remove('is-flying');
      if (o.guard) {
        clearTimeout(el._landT);
        el._landT = window.setTimeout(() => {
          delete el.dataset.landing;
        }, 150);
      }
    },
  });
}

/* a hand dealt from one place: the last card of the hand has landed within 500 ms of the gesture */
export function deal(
  cards: ReadonlyArray<CardHandle | HTMLElement>,
  from: DOMRect | ((el: CardHandle | HTMLElement, i: number) => DOMRect | null) | null,
  o: { stagger?: number } = {},
): Array<Run | null> {
  if (frame().still) return cards.map(() => null);
  const step = Math.min(o.stagger ?? 30, 120 / Math.max(1, cards.length));
  return cards.map((c, i) =>
    flight(c, typeof from === 'function' ? from(c, i) : from, { delay: i * step, z: 40 + i, feel: DEAL }),
  );
}

/* a hand that has changed order (React has drawn the new order): each card travels from where it was */
export function reorder(
  cards: ReadonlyArray<CardHandle | HTMLElement>,
  first: ReadonlyMap<CardHandle | HTMLElement, DOMRect>,
  o: { stagger?: number } = {},
): Array<Run | null> {
  const step = Math.min(o.stagger ?? 0, 120 / Math.max(1, cards.length));
  return cards.map((c, i) =>
    flight(c, first.get(c) ?? null, { delay: i * step, z: 40 + cards.length - i, feel: DEAL }),
  );
}
