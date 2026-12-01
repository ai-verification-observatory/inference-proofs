/* The frame's moves inside one screen (js/core.js: App.scrollTo, App.reveal, App.roll, App.move), on the app's one
   engine (./spring.ts). Every one is quiet under prefers-reduced-motion, writes transform and opacity only, takes over
   from where the element is when it is asked again, and plays nothing while frame().still (a screen put back as it
   was). The moves between screens (a card that travels to its page) are the frame's own (frame/screens.ts). */
import { flight } from '../card/flight';
import { reduced } from '../lib/media';
import { arrive, FADE, MOVE, ROLL, type Run, release, settles, spring } from './spring';
import { frame } from './store';

/* ---------------- the page scrolled to a place, on a spring ----------------
   scrollTo(y | element [, smooth [, {block: 'start' | 'center' | 'nearest', pad}]]). Returns the time it takes, in ms.
   The reader's wheel, touch or key takes over at once. An element is brought under the sticky line (--stick). */
let scrollOff: (() => void) | null = null;
export type ScrollOptions = { block?: 'start' | 'center' | 'nearest'; pad?: number };
const page = (): HTMLElement => document.documentElement;
/* the page's scroll stopped where it is (a new screen puts its own scroll position) */
export function stopScroll(): void {
  scrollOff?.();
  release(page(), 'scroll');
}
export function scrollTo(to: number | Element, smooth = false, o: ScrollOptions = {}): number {
  scrollOff?.();
  release(page(), 'scroll');
  let y = typeof to === 'number' ? to : 0;
  if (to instanceof Element) {
    const r = to.getBoundingClientRect();
    const stick = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stick'));
    const top = (Number.isNaN(stick) ? 56 : stick) + (o.pad ?? 16);
    const foot = innerHeight - 16;
    if (o.block === 'nearest') {
      if (r.top >= top && r.bottom <= foot) return 0;
      y = scrollY + (r.top < top || r.height > foot - top ? r.top - top : r.bottom - foot);
    } else if (o.block === 'center') y = scrollY + r.top + r.height / 2 - (top + foot) / 2;
    else y = scrollY + r.top - top;
  }
  y = Math.max(0, Math.min(Math.round(y), document.documentElement.scrollHeight - innerHeight));
  const y0 = scrollY;
  const dist = Math.abs(y - y0);
  if (!smooth || reduced() || dist < 2) {
    window.scrollTo(0, y);
    return 0;
  }
  const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const stop = (): void => {
    release(page(), 'scroll');
  };
  for (const e of evs) addEventListener(e, stop, { capture: true, passive: true });
  scrollOff = () => {
    for (const e of evs) removeEventListener(e, stop, true);
    scrollOff = null;
  };
  const off = scrollOff;
  spring(page(), 'scroll', {
    from: { y: y0 },
    to: { y },
    feel: MOVE,
    precision: { y: 1 },
    velocity: { y: 0 },
    write: (v) => window.scrollTo(0, v.y ?? y),
    end: () => {
      if (scrollOff === off) off();
    },
  });
  return settles(MOVE, dist, 1);
}

/* ---------------- staggered arrival: each piece comes up in place, the last at rest within 500 ms ----------------
   (the last leaves at most 200 ms after the first: spring.test.ts) */
export function reveal(
  list: Element | Iterable<Element> | null | undefined,
  o: { stagger?: number; y?: number } = {},
): void {
  const els = list instanceof Element ? [list] : [...(list ?? [])];
  if (reduced() || frame().still) return;
  const step = Math.min(o.stagger ?? 24, 200 / Math.max(1, els.length));
  els.forEach((n, i) => {
    if (n instanceof HTMLElement || n instanceof SVGElement)
      arrive(n, { o: 0, y: o.y ?? 10 }, { feel: FADE, delay: i * step });
  });
}

/* ---------------- rolling numerals: each column rolls the short way to its new character ----------------
   The element's text is replaced while it rolls and put back as plain text when it ends. Its digits are
   <span class="roll-d">, never <i> (an <i> inside .fig is a unit). Call it from an effect, after React has drawn
   the old text; React must not own the element's children (render it with no children, set its text here). */
type Rolling = HTMLElement & { _roll?: number };
const escText = (c: string): string => (c === ' ' ? ' ' : c);
export function roll(node: Rolling, text: string): void {
  const from = node.dataset.t ?? node.textContent ?? '';
  node.dataset.t = text;
  node.setAttribute('aria-label', text);
  if (from === text) {
    if (node.textContent !== text && !node.classList.contains('roll')) node.textContent = text;
    return;
  }
  if (reduced() || !node.isConnected || frame().still) {
    node.textContent = text;
    return;
  }
  /* a step of the strip is a line and a quarter of the size: the tail of a comma shows under its line while it rolls
     (base.css .roll-c.is-roll leaves that room in sight) and nothing of the next character stands in it */
  const token = (node._roll ?? 0) + 1;
  node._roll = token;
  const cs = getComputedStyle(node);
  const fs = Number.parseFloat(cs.fontSize);
  const lh = Number.parseFloat(cs.lineHeight) || fs * 1.2;
  const step = lh + Math.ceil(fs * 0.26);
  node.classList.add('roll');
  node.replaceChildren(
    ...[...text].map((c) => {
      const s = document.createElement('span');
      s.className = 'roll-c';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = escText(c);
      return s;
    }),
  );
  const cols = [...node.children].filter((c): c is HTMLElement => c instanceof HTMLElement);
  const src = ' '.repeat(Math.max(0, text.length - from.length)) + from;
  let pending = 0;
  const done = (): void => {
    pending--;
    if (pending <= 0 && node._roll === token) {
      node.classList.remove('roll');
      node.textContent = text;
    }
  };
  /* the columns leave from the right, 20 ms apart: the last is at rest within 500 ms */
  const gap = Math.min(20, 140 / Math.max(1, cols.length - 1));
  cols.forEach((col, i) => {
    const a = src[src.length - text.length + i] ?? ' ';
    const b = text[i] ?? ' ';
    if (a === b) return;
    const seq = [a];
    if (/\d/.test(a) && /\d/.test(b)) {
      const up = (+b - +a + 10) % 10;
      const dn = (+a - +b + 10) % 10;
      const st = up <= dn ? 1 : 9;
      let d = +a;
      while (d !== +b) {
        d = (d + st) % 10;
        seq.push(String(d));
      }
    } else seq.push(b);
    col.classList.add('is-roll');
    const z = document.createElement('span');
    z.className = 'roll-z';
    z.textContent = escText(b);
    const strip = document.createElement('span');
    strip.className = 'roll-s';
    for (const c of seq) {
      const d = document.createElement('span');
      d.className = 'roll-d';
      d.style.height = `${step}px`;
      d.textContent = escText(c);
      strip.append(d);
    }
    col.replaceChildren(z, strip);
    pending++;
    /* the strip is drawn anew (text) once every column is at rest: it keeps the place it rolled to */
    const r = arrive(
      strip,
      { y: 0 },
      { to: { y: -(seq.length - 1) * step }, feel: ROLL, delay: (cols.length - 1 - i) * gap, keep: true, end: done },
    );
    if (!r) pending--;
  });
  if (!pending) {
    node.classList.remove('roll');
    node.textContent = text;
  }
}

/* ---------------- a change on the same screen: what keeps its key travels from where it was ----------------
   const snap = snapshot(); setState(...); then, once React has drawn it (a layout effect), land(snap). An element
   that keeps its data-key, or is passed, moves from its old place to its new one (FLIP, on the MOVE spring). */
export type Snapshot = Map<Element | string, DOMRect>;
const near = (r: DOMRect): boolean =>
  r.width > 0 && r.bottom > -200 && r.top < innerHeight + 200 && r.right > -200 && r.left < innerWidth + 200;
export function snapshot(root: ParentNode = document, also: Iterable<Element> = []): Snapshot {
  const m: Snapshot = new Map();
  for (const n of root.querySelectorAll<HTMLElement>('[data-key]')) {
    const r = n.getBoundingClientRect();
    const k = n.dataset.key ?? '';
    if (near(r) && !m.has(k)) m.set(k, r);
  }
  for (const n of also) m.set(n, n.getBoundingClientRect());
  return m;
}
export function travel(node: Element, from: DOMRect): Run | null {
  if (reduced() || !node.isConnected) return null;
  /* a card flies (its own flight: it comes up and goes down square) */
  if (node instanceof HTMLElement && node.classList.contains('ipc')) return flight(node, from);
  if (!(node instanceof HTMLElement || node instanceof SVGElement)) return null;
  return arrive(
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
export function land(snap: Snapshot, root: ParentNode = document): void {
  if (reduced()) return;
  for (const [k, from] of snap) {
    if (typeof k !== 'string') {
      travel(k, from);
      continue;
    }
    /* a page may draw a thing in two forms and show one (side by side): the one shown travels */
    const n = [...root.querySelectorAll(`[data-key="${CSS.escape(k)}"]`)].find((x) => x.getClientRects().length > 0);
    if (n) travel(n, from);
  }
}
