/* The moves between two screens (js/core.js: snapshot, travel, morph, land). Before the address changes the frame
   notes where every keyed element is (data-key: a prover's card is 'card:<id>'); once the new screen is drawn, an
   element that keeps its key takes the journey from where it was: a card at full size flies (its flight, src/card),
   another element travels (FLIP); a card that lands as its small form (a mark on a chart, a plate) is a copy that flies
   whole for the first 85 % of the move while the small card stays unseen, then the two change over at the same place.
   One element travels; quiet under reduced motion.

   The moves are the hand-written app's own WAAPI recipe, not Motion's layoutId: a flight's duration follows the
   distance it travels (220 ms + 0.16 ms a pixel, at most 380), which a layout transition set before the new screen
   is laid out cannot know. */
import { actedOn } from '../app/nav';
import { flight } from '../card/flight';
import { reduced } from '../lib/media';

type Was = { rect: DOMRect; el: HTMLElement; mine: boolean };
export type ScreenSnap = Map<string, Was>;

const near = (r: DOMRect): boolean =>
  r.width > 0 && r.bottom > -200 && r.top < innerHeight + 200 && r.right > -200 && r.left < innerWidth + 200;

/* where every keyed element is, before a change: the one the reader acted on is where an element leaves from; else
   the first one on the page */
export function snapshotScreen(): ScreenSnap {
  const m: ScreenSnap = new Map();
  const acted = actedOn();
  for (const n of document.querySelectorAll<HTMLElement>('[data-key]')) {
    const r = n.getBoundingClientRect();
    if (!near(r)) continue;
    const k = n.dataset.key ?? '';
    const mine = !!acted && (acted === n || n.contains(acted));
    if (!m.has(k) || mine) m.set(k, { rect: r, el: n, mine });
  }
  return m;
}

function travel(node: HTMLElement, from: DOMRect, guard: boolean): void {
  if (reduced() || !node.isConnected) return;
  if (node.classList.contains('ipc')) {
    flight(node, from, guard ? { guard: true } : {});
    return;
  }
  const to = node.getBoundingClientRect();
  if (!to.width || !near(to)) return;
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  const sx = from.width / to.width;
  const sy = from.height / to.height;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
  node.animate(
    [
      { transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` },
      { transformOrigin: '0 0', transform: 'none' },
    ],
    { duration: Math.round(Math.min(360, 200 + Math.hypot(dx, dy) * 0.16)), easing: 'cubic-bezier(.22,.82,.24,1)' },
  );
}

const isSmall = (n: HTMLElement): boolean => n.dataset.size === 'mini' || n.dataset.size === 'plate';

/* a card that lands as its small form: the copy of the card flies there and gives way to the small one */
function morph(node: HTMLElement, was: Was, wait: number): void {
  const from = was.rect;
  const to = node.getBoundingClientRect();
  const g = was.el.cloneNode(true);
  if (!(g instanceof HTMLElement)) return;
  const s = to.width / from.width;
  const D = 340;
  g.removeAttribute('data-key');
  g.removeAttribute('data-autofocus');
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;margin:0;z-index:55;pointer-events:none;--card-w:${from.width}px;transform-origin:0 0`;
  document.body.append(g);
  const end = (): void => g.remove();
  const at = `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${s})`;
  const an = g.animate(
    [
      { transform: 'none', opacity: 1, easing: 'cubic-bezier(.5,0,.2,1)' },
      { transform: at, opacity: 1, offset: 0.85, easing: 'linear' },
      { transform: at, opacity: 0 },
    ],
    { duration: D, delay: wait, fill: 'backwards' },
  );
  an.onfinish = end;
  an.oncancel = end;
  node.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], {
    duration: D,
    delay: wait,
    fill: 'backwards',
  });
}

/* after a change of screen: one element a key takes the journey. A card at full size first, then a small one. */
export function landScreen(snap: ScreenSnap, stage: ParentNode, guard: boolean): void {
  if (reduced()) return;
  const rank = (n: HTMLElement): number => (isSmall(n) ? 1 : 0);
  const best = new Map<string, HTMLElement>();
  for (const n of stage.querySelectorAll<HTMLElement>('[data-key]')) {
    const k = n.dataset.key ?? '';
    if (!snap.has(k) || !near(n.getBoundingClientRect())) continue;
    const b = best.get(k);
    if (!b || rank(n) < rank(b)) best.set(k, n);
  }
  /* guard: a card that lands on the stage after a change of address takes no pointer click until it has landed */
  const small: Array<[HTMLElement, Was]> = [];
  for (const [k, n] of best) {
    const was = snap.get(k);
    if (!was) continue;
    if (isSmall(n) && was.el.classList.contains('ipc') && !isSmall(was.el)) small.push([n, was]);
    else travel(n, was.rect, guard && !isSmall(n) && was.el !== n);
  }
  /* several cards on their way to one column part: the one that lands lowest leaves first and flies under the others,
     the last 30 ms after the first whatever their number */
  small.sort((a, b) => b[0].getBoundingClientRect().top - a[0].getBoundingClientRect().top);
  const gap = small.length > 1 ? 30 / (small.length - 1) : 0;
  for (const [i, [n, was]] of small.entries()) morph(n, was, Math.round(i * gap));
}
