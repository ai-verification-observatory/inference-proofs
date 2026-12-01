/* A card that travels across the page (Card.flight, Card.deal, Card.reorder of js/card.js). The card is already at its
   new place: it travels there from `from`, coming up and going down square (no lean). Under the bar: z 40 to 50.
   opts.guard: until 150 ms after it has landed the card takes no pointer click (the card's own capture listener reads
   data-landing). opts.entrance: an arrival, not a move: it does not play while frame().still. Quiet under reduced
   motion. Pass the card's handle when there is one: it holds the card's part events while it flies. */
import { frame, prerendered } from '../app/store';
import { reduced } from '../lib/media';
import type { CardHandle } from './Card';

type Flying = HTMLElement & { _fly?: Animation | null; _landT?: number };
export type FlightOptions = {
  delay?: number;
  duration?: number;
  max?: number;
  z?: number;
  guard?: boolean;
  entrance?: boolean;
};

function elOf(c: CardHandle | HTMLElement): Flying | null {
  return c instanceof HTMLElement ? c : c.el;
}

export function flight(card: CardHandle | HTMLElement, from: DOMRect | null, o: FlightOptions = {}): Animation | null {
  const el = elOf(card);
  const handle = card instanceof HTMLElement ? null : card;
  if (!el) return null;
  if (el._fly) {
    el._fly.cancel();
    el._fly = null;
    el.classList.remove('is-flying');
  }
  if (!from || reduced()) return null;
  if (o.entrance && frame().still) {
    if (prerendered && frame().how.first) asIfDealt(el, from);
    return null;
  }
  const to = el.getBoundingClientRect();
  if (!to.width) return null;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = from.width / to.width;
  const dist = Math.hypot(dx, dy);
  if (dist < 1 && Math.abs(s - 1) < 0.01) return null;
  const dur = o.duration || Math.round(Math.min(o.max ?? 380, 220 + dist * 0.16));
  const u = to.width / 100;
  const z = el.style.zIndex;
  el.style.zIndex = String(Math.max(40, Math.min(50, o.z ?? 40)));
  if (handle) handle.flying(true);
  else el.classList.add('is-flying');
  const fly = el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${s})` }, { transform: 'none' }], {
    duration: dur,
    delay: o.delay ?? 0,
    easing: 'cubic-bezier(.22,.82,.24,1)',
    fill: 'backwards',
  });
  el._fly = fly;
  const heave = el.querySelector('.ipc-heave');
  const up = Math.min(15, 4 + dist / 40) * u;
  heave?.animate(
    [
      { transform: 'translateZ(0)' },
      { transform: `translateZ(${up}px)`, offset: 0.4 },
      { transform: `translateZ(${-0.5 * u}px)`, offset: 0.9 },
      { transform: 'translateZ(0)' },
    ],
    { duration: dur, delay: o.delay ?? 0, easing: 'ease-out' },
  );
  if (o.guard) {
    el.dataset.landing = '1';
    clearTimeout(el._landT);
  }
  const done = (): void => {
    if (el._fly === fly) {
      el._fly = null;
      el.style.zIndex = z;
      if (!el.getAttribute('style')) el.removeAttribute('style');
      if (handle) handle.flying(false);
      else el.classList.remove('is-flying');
    }
    if (o.guard) {
      clearTimeout(el._landT);
      el._landT = window.setTimeout(() => {
        delete el.dataset.landing;
      }, 150);
    }
  };
  fly.onfinish = done;
  fly.oncancel = done;
  return fly;
}

/* An arrival the hand-written app played on the first drawing of a page, which the prerender has already put on screen
   at rest (it does not play: the first paint does not move). Chrome rasterizes a card whose layer is first drawn under a
   scale apart from one first drawn at rest (some glyphs land a pixel apart, and stay so once the card has landed): the
   card is laid out afresh and drawn for one frame at a scale of 0.9999 (under 0.03 px at its edges), which leaves it as
   the hand-written app's flight left it. Nothing moves; other browsers draw it as before. */
function asIfDealt(el: HTMLElement, from: DOMRect): void {
  const to = el.getBoundingClientRect();
  const s = to.width ? from.width / to.width : 1;
  const dist = Math.hypot(
    from.left + from.width / 2 - to.left - to.width / 2,
    from.top + from.height / 2 - to.top - to.height / 2,
  );
  /* no flight (the card is where it would fly from), or one that does not scale: nothing to leave */
  if (s === 1 || (dist < 1 && Math.abs(s - 1) < 0.01)) return;
  const a = document.activeElement;
  if (a && el.contains(a)) return;
  el.style.display = 'none';
  void el.offsetWidth;
  el.style.removeProperty('display');
  if (!el.getAttribute('style')) el.removeAttribute('style');
  el.animate([{ transform: 'scale(0.9999)' }, { transform: 'none' }], { duration: 1 });
}

/* a hand dealt from one place: each flight 300 ms at most, the whole hand down within 500 ms of the gesture */
export function deal(
  cards: ReadonlyArray<CardHandle | HTMLElement>,
  from: DOMRect | ((el: CardHandle | HTMLElement, i: number) => DOMRect | null) | null,
  o: { stagger?: number; duration?: number } = {},
): Array<Animation | null> {
  if (frame().still) return cards.map(() => null);
  const step = Math.min(o.stagger ?? 46, 200 / Math.max(1, cards.length));
  return cards.map((c, i) =>
    flight(c, typeof from === 'function' ? from(c, i) : from, {
      delay: i * step,
      z: 40 + i,
      ...(o.duration ? { duration: Math.min(300, o.duration) } : {}),
      max: 300,
    }),
  );
}

/* a hand that has changed order (React has drawn the new order): each card travels from where it was */
export function reorder(
  cards: ReadonlyArray<CardHandle | HTMLElement>,
  first: ReadonlyMap<CardHandle | HTMLElement, DOMRect>,
  o: { stagger?: number } = {},
): Array<Animation | null> {
  return cards.map((c, i) =>
    flight(c, first.get(c) ?? null, { delay: i * (o.stagger ?? 0), z: 40 + cards.length - i }),
  );
}
