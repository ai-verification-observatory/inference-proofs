/* The rules' moves on the app's engine (app/spring.ts, app/motion.ts): the line under the chapter shown, what was
   where before a change is drawn, a chapter arriving, a rule opened or closed in place, a definition arriving. Each is
   quiet under reduced motion and plays nothing while the frame puts a screen back (frame().still). */
import { land, reveal, type Snapshot, scrollTo, snapshot } from '../../app/motion';
import { actedOn } from '../../app/nav';
import { arrive, FADE, MOVE, type Run, release, SWAP, spring } from '../../app/spring';
import { frame } from '../../app/store';
import { reduced } from '../../lib/media';
import { all, itemNode, one, type Refs, show } from './place';

const idOf = (n: HTMLElement): string => n.getAttribute('data-item') ?? ' head';
/* the head and every rule of the list: what moves when a rule opens */
const movers = (main: ParentNode | null): HTMLElement[] =>
  [one('.rules-head', main), ...all('.rules-item', main)].filter((n): n is HTMLElement => !!n);
const shown = (n: Element | null): boolean => !!n && getComputedStyle(n).display !== 'none';

/* ---------------- the line under the chapter ---------------- */
/* placed by the browser (rules.css); it glides from the chapter it was under to the one shown, and the row of
   chapters is scrolled to the one shown */
export function markChapter(r: Refs, was: string | null): void {
  const on = r.line.current;
  const n = r.nav.current;
  const a = one('a[aria-current]', n);
  if (!on || !n || !a) return;
  const from = was && was !== a.getAttribute('data-s') ? one(`a[data-s="${CSS.escape(was)}"]`, n) : null;
  if (from && on.offsetWidth && !frame().still)
    arrive(on, { x: from.offsetLeft - on.offsetLeft, sx: from.offsetWidth / on.offsetWidth }, { feel: MOVE });
  if (n.scrollWidth > n.clientWidth + 2)
    n.scrollTo({ left: Math.max(0, a.offsetLeft - 16), behavior: reduced() || frame().still ? 'auto' : 'smooth' });
}

/* ---------------- what was where, before a change is drawn ---------------- */
export type Before = {
  first: Map<string, DOMRect>;
  /* the rule to keep where it is: the one acted on, else the one in focus, else the one that was open */
  anchor: string | null;
  acting: boolean;
  /* the opened rule showed the states of the margin */
  hadCells: boolean;
  /* where every keyed element was (the plates of the band) */
  keys: Snapshot;
};
export function measure(r: Refs, open: string | null): Before | null {
  const main = r.main.current;
  const root = r.root.current;
  if (!main || !root) return null;
  const acted = actedOn();
  const af = document.activeElement;
  const acting = acted?.isConnected ? acted.closest('.rules-item') : null;
  const focused = af && main.contains(af) ? af.closest('.rules-item') : null;
  const was = itemNode(main, open);
  const anchor = acting ?? focused ?? was;
  return {
    first: new Map(movers(main).map((n) => [idOf(n), n.getBoundingClientRect()])),
    anchor: anchor instanceof HTMLElement ? anchor.getAttribute('data-item') : null,
    acting: !!acting,
    hadCells: shown(was ? one('.rules-cells', was) : null),
    keys: snapshot(root),
  };
}

/* ---------------- a chapter arrives ---------------- */
export function arriveChapter(r: Refs, before: Before | null): void {
  const root = r.root.current;
  if (!root || frame().still) return;
  if (before) land(before.keys, root);
  const b = r.band.current;
  const heads = one('.rules-heads', b);
  const plates = b && heads && getComputedStyle(b).display === 'contents' && !heads.hidden ? [heads] : [];
  reveal(
    [...all('.rules-head > *', r.main.current), ...plates, ...all('.rules-item, .rules-letter', r.main.current)].slice(
      0,
      14,
    ),
    { stagger: 16, y: 8 },
  );
}
/* the row of chapters and the way back arrive with the view */
export function arriveBand(r: Refs): void {
  reveal(all('.rules-row > .crumb, .rules-secs a', r.band.current), { stagger: 14, y: 4 });
}

/* Autoresearch arrives: the way back, its head, the mock-up, its parts */
export function arriveArticle(r: Refs): void {
  reveal(all('.rules-main > .crumb, .rules-head > *, .rules-mock, .rules-item', r.main.current), { stagger: 24, y: 8 });
}

/* ---------------- a rule opened or closed in place ---------------- */
/* what an opened rule adds is uncovered downward, from its height closed (a clip that opens; nothing moves) */
function uncover(n: HTMLElement, by: number): Run | null {
  release(n, 'clip');
  const was = n.style.clipPath;
  return spring(n, 'clip', {
    from: { b: by },
    to: { b: -2 },
    feel: MOVE,
    precision: { b: 0.2 },
    write: ({ b = -2 }) => {
      n.style.clipPath = `inset(-2px -14px ${b.toFixed(2)}px -14px)`;
    },
    end: () => {
      n.style.clipPath = was;
      if (!n.getAttribute('style')) n.removeAttribute('style');
    },
  });
}
/* the rule acted on stays where it was (the page is scrolled by what moved above it); every rule moves from where it
   was to where it is; the opened rule is uncovered and its rows fade in; the closed rule's states arrive. Returns the
   moves, to be stopped when another change comes. */
export function fold(r: Refs, before: Before | null, was: string | null, next: string | null, kept: boolean): Run[] {
  const main = r.main.current;
  const runs: Run[] = [];
  const run = (x: Run | null): void => {
    if (x) runs.push(x);
  };
  const k = before?.anchor ?? null;
  const first = before?.first ?? new Map<string, DOMRect>();
  const a2 = itemNode(main, k);
  const f0 = k ? first.get(k) : undefined;
  if (a2 && f0 && !kept) window.scrollBy(0, a2.getBoundingClientRect().top - f0.top);
  const nN = itemNode(main, next);
  const nW = itemNode(main, was);
  if (!reduced() && !frame().still && before) {
    const list = movers(main);
    const last = new Map(list.map((n) => [idOf(n), n.getBoundingClientRect()]));
    for (const n of list) {
      const a = first.get(idOf(n));
      const b = last.get(idOf(n));
      const dy = a && b ? a.top - b.top : 0;
      if (Math.abs(dy) >= 1) run(arrive(n, { y: dy }));
    }
    const f1 = next ? first.get(next) : undefined;
    const l1 = next ? last.get(next) : undefined;
    if (nN && f1 && l1) {
      if (l1.height > f1.height + 1) run(uncover(nN, l1.height - f1.height));
      /* where the band stands in for the margin's states (the narrow layouts), it is there at once */
      const swap = !shown(one('.rules-cells', nN));
      for (const n of all('.rules-r, .rules-hb, .rules-onward', nN))
        if (!(swap && n.classList.contains('rules-hb'))) run(arrive(n, { o: 0 }, { feel: FADE }));
    }
    /* the closed rule: what it adds to the opened one (its states) arrives in 100 ms */
    const cells = nW && was && first.has(was) && !before.hadCells ? one('.rules-cells', nW) : null;
    if (cells) run(arrive(cells, { o: 0 }, { feel: SWAP }));
  }
  const acting = !!before?.acting;
  if (nN && !acting && !kept) show(r, nN, true, true);
  if (acting && a2) one('.rules-tg', a2)?.focus({ preventScroll: true });
  return runs;
}

/* a definition arrives in 100 ms; on the page's first drawing it is there at once */
export function defArrives(el: HTMLElement): void {
  if (!frame().still && !frame().how.first) arrive(el, { o: 0, y: 4 }, { feel: SWAP });
}
/* a definition is brought in sight, once the page is placed */
export function defInSight(el: HTMLElement): void {
  if (!frame().still) scrollTo(el, !frame().how.first, { block: 'nearest' });
}
