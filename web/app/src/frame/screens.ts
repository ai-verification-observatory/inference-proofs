/* The moves between two screens. Before the address changes the frame
   notes where every keyed element is (data-key: a prover's card is 'card:<id>'); once the new screen is drawn, an
   element that keeps its key takes the journey from where it was: a card at full size flies (its flight, src/card),
   another element travels (FLIP); a card that lands as its small form (a mark on a chart, a plate) is a copy that flies
   whole while the small card stays unseen, and the two change over at the same place as the copy comes to rest.
   One element travels; quiet under reduced motion.

   The moves are springs of the app's one engine (app/spring.ts), not Motion's layoutId: a move starts from where the
   element was drawn last (in flight or at rest), which a layout transition set before the new screen is laid out
   cannot know, and a move into a screen drawn on the server writes no style in its markup. */
import { dataKey } from '../app/motion';
import { arrive, hold, MOVE, release, SWAP, spring } from '../app/spring';
import { flight } from '../card/flight';
import { reduced } from '../lib/media';

type Was = { rect: DOMRect; el: HTMLElement; mine: boolean };
export type ScreenSnap = Map<string, Was>;

const near = (r: DOMRect): boolean =>
  r.width > 0 && r.bottom > -200 && r.top < innerHeight + 200 && r.right > -200 && r.left < innerWidth + 200;

/* where every keyed element is, before a change: the one holding what the reader acted on is where an element leaves
   from; else the first one on the page */
export function snapshotScreen(acted: Element | null): ScreenSnap {
  const m: ScreenSnap = new Map();
  for (const n of document.querySelectorAll<HTMLElement>('[data-key]')) {
    const r = n.getBoundingClientRect();
    if (!near(r)) continue;
    const k = dataKey(n);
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
  arrive(
    node,
    (n) => {
      const to = n.getBoundingClientRect();
      if (!to.width || !near(to)) return null;
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      const sx = from.width / to.width;
      const sy = from.height / to.height;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return null;
      return { x: dx, y: dy, sx, sy };
    },
    { origin: '0 0' },
  );
}

const isSmall = (n: HTMLElement): boolean => ['mini', 'plate'].includes(n.dataset['size'] ?? '');

/* a card that lands as its small form: the copy of the card flies there and gives way to the small one */
function morph(node: HTMLElement, was: Was, wait: number): void {
  const from = was.rect;
  const to = node.getBoundingClientRect();
  const g = was.el.cloneNode(true);
  if (!(g instanceof HTMLElement) || !to.width) return;
  const s = to.width / from.width;
  const dx = to.left - from.left;
  const dy = to.top - from.top;
  const dist = Math.hypot(dx, dy);
  g.removeAttribute('data-key');
  for (const n of g.querySelectorAll('[data-autofocus], [id]')) {
    n.removeAttribute('data-autofocus');
    n.removeAttribute('id');
  }
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;margin:0;z-index:55;pointer-events:none;--card-w:${from.width}px;transform-origin:0 0`;
  document.body.append(g);
  /* the small card is unseen until the copy is on it */
  hold(node, { o: 0 });
  let swapped = false;
  const swap = (): void => {
    if (swapped) return;
    swapped = true;
    arrive(node, { o: 0 }, { feel: SWAP });
    spring(g, 'fade', {
      from: { o: 1 },
      to: { o: 0 },
      feel: SWAP,
      write: (v) => {
        g.style.opacity = (v.o ?? 0).toFixed(4);
      },
      end: () => g.remove(),
    });
  };
  const run = spring(g, 'pose', {
    from: { x: 0, y: 0, s: 1 },
    to: { x: dx, y: dy, s },
    feel: MOVE,
    delay: wait,
    write: (v) => {
      const x = v.x ?? 0;
      const y = v.y ?? 0;
      const k = v.s ?? 1;
      g.style.transform = `translate(${x.toFixed(3)}px,${y.toFixed(3)}px) scale(${k.toFixed(5)})`;
      /* the change-over starts when the copy is all but there (3 % of the way left) */
      const r = Math.max(
        dist > 1 ? Math.hypot(dx - x, dy - y) / dist : 0,
        Math.abs(s - 1) > 0.01 ? Math.abs(s - k) / Math.abs(s - 1) : 0,
      );
      if (r < 0.03) swap();
    },
    end: (rest) => {
      if (rest) swap();
      else if (!swapped) {
        g.remove();
        release(node, 'pose');
      }
    },
  });
  if (!run) {
    g.remove();
    release(node, 'pose');
  }
}

/* after a change of screen: one element a key takes the journey. A card at full size first, then a small one. */
export function landScreen(snap: ScreenSnap, stage: ParentNode, guard: boolean): void {
  if (reduced()) return;
  const rank = (n: HTMLElement): number => (isSmall(n) ? 1 : 0);
  const best = new Map<string, HTMLElement>();
  for (const n of stage.querySelectorAll<HTMLElement>('[data-key]')) {
    const k = dataKey(n);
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
