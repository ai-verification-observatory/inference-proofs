/* The moves of Who runs it, the glossary and Autoresearch on the app's engine (app/spring.ts, app/motion.ts): what was
   where before a change is drawn, a page arriving, a definition arriving. Each plays nothing while the frame puts a
   screen back (frame().still). */
import { land, reveal, type Snapshot, scrollTo, snapshot } from '../../app/motion';
import { arrive, SWAP } from '../../app/spring';
import { frame } from '../../app/store';
import { all, type Refs } from './place';

/* ---------------- what was where, before a change is drawn ---------------- */
/* where every keyed element was */
export type Before = { keys: Snapshot };
export function measure(r: Refs): Before | null {
  const root = r.root.current;
  return root ? { keys: snapshot(root) } : null;
}

/* ---------------- a page arrives ---------------- */
export function arriveChapter(r: Refs, before: Before | null): void {
  const root = r.root.current;
  if (!root || frame().still) return;
  if (before) land(before.keys, root);
  reveal(
    [...all('.rules-head > *', r.main.current), ...all('.rules-item, .rules-letter', r.main.current)].slice(0, 14),
    {
      stagger: 16,
      y: 8,
    },
  );
}
/* the way back arrives with the view */
export function arriveBand(r: Refs): void {
  reveal(all('.rules-row > .crumb', r.band.current), { stagger: 14, y: 4 });
}

/* Autoresearch arrives: the way back, its head, the mock-up, its parts */
export function arriveArticle(r: Refs): void {
  reveal(all('.rules-main > .crumb, .rules-head > *, .rules-mock, .rules-item', r.main.current), { stagger: 24, y: 8 });
}

/* a definition arrives in 100 ms; on the page's first drawing it is there at once */
export function defArrives(el: HTMLElement): void {
  if (!frame().still && frame().how.kind !== 'first') arrive(el, { o: 0, y: 4 }, { feel: SWAP });
}
/* a definition is brought in sight, once the page is placed */
export function defInSight(el: HTMLElement): void {
  if (!frame().still) scrollTo(el, frame().how.kind !== 'first', { block: 'nearest' });
}
