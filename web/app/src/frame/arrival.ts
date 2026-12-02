/* A new screen, as the frame receives it: the finder that asked for it put away, the document's title, the scroll
   position, the journey of what kept its key from the screen left, the first focus; then the screen is no longer
   still (its first frame is drawn). */
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { key as keyOf } from '../app/addr';
import { dataKey, stopScroll } from '../app/motion';
import { frame, useFrame } from '../app/store';
import { controlOf } from '../card';
import { nextFrame } from '../lib/time';
import type { Leaf } from './meta';
import { landScreen } from './screens';

const seen = (n: Element | null): n is HTMLElement => {
  if (!(n instanceof HTMLElement)) return false;
  const r = n.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
};

/* the first focus on a screen of another view: the card that has just flown home from its page; else the view's own
   choice (data-autofocus) when it is in sight; else the stage */
function focusArrival(stage: HTMLElement, prev: Leaf, leaf: Leaf): void {
  const from = prev.view === 'prover' && leaf.view !== 'prover' ? prev.path.split('/')[2] : undefined;
  const home = from
    ? ([...stage.querySelectorAll<HTMLElement>('[data-key]')]
        .filter((n) => dataKey(n) === keyOf('card', from))
        .map(controlOf)
        .find((c) => c !== null && c.tabIndex >= 0 && c.getClientRects().length > 0) ?? null)
    : null;
  const auto = stage.querySelector('[data-autofocus]');
  if (seen(home)) home.focus({ preventScroll: true });
  else if (seen(auto)) auto.focus({ preventScroll: true });
  else stage.focus({ preventScroll: true });
}

/* the keys given back to the page: the focus on the stage, where the page does not scroll for it */
export function focusStage(): void {
  document.getElementById('stage')?.focus({ preventScroll: true });
}

export function useArrival(leaf: Leaf, stage: RefObject<HTMLElement | null>): void {
  const was = useRef<Leaf | null>(null);
  useLayoutEffect(() => {
    const prev = was.current;
    was.current = leaf;
    const nav = frame().nav;
    nav?.shutFinder();
    document.title = `${leaf.meta.title ? `${leaf.meta.title}, ` : ''}Inference Proofs`;
    if (prev && prev.key === leaf.key) return;
    const how = frame().how;
    if (prev && prev.view === leaf.view) {
      /* the same view: it moves its own pieces */
      nav?.arrived();
      if (how.y != null) window.scrollTo(0, how.y);
    } else {
      /* a scroll the view left was making ends there: this one puts its own */
      stopScroll();
      window.scrollTo(0, how.y ?? 0);
      /* what kept its key takes the journey from the screen left, then the focus goes where the eye is. Both once
         the view has laid itself out for this window (a view that measures draws again in the same task, after
         this effect) */
      const snap = prev ? (nav?.arrived() ?? null) : null;
      queueMicrotask(() => {
        const s = stage.current;
        if (!s) return;
        if (snap) landScreen(snap, s, true);
        if (prev && how.kind !== 'first') focusArrival(s, prev, leaf);
      });
    }
    /* the first frame of the screen is drawn: it is no longer still, and a first drawing is a move from then on */
    const drawn = nextFrame();
    drawn.start(() =>
      useFrame.setState((s) => ({
        still: false,
        how: { kind: s.how.kind === 'first' ? 'move' : s.how.kind, y: s.how.y },
      })),
    );
    return () => drawn.cancel();
  }, [leaf, stage]);
}
