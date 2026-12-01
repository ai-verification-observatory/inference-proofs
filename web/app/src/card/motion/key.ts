/* The moves of the mark's brackets (card/Key.tsx). The style sheet lays them around the marked part (card.css, anchor
   positioning) from the first frame and keeps them there as the card is laid out again; their moves are the card's:
   drawn, they fade in; when the part they stand around changes, they slide there from where they stood. Nothing
   moves on a screen put back. */
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { arrive, FADE, release, SWAP } from '../../app/spring';
import { frame } from '../../app/store';

/* where the brackets stand in their print, in the card's unit (a card drawn at another width keeps their place) */
type At = { x: number; y: number };
function at(key: HTMLElement): At | null {
  const u = (key.parentElement?.offsetWidth ?? 0) / 100;
  return u ? { x: key.offsetLeft / u, y: key.offsetTop / u } : null;
}

/* the brackets laid at their part after a commit: their fade in when just drawn, their slide when the part changed */
function moved(key: HTMLElement, from: At | null, now: At | null): void {
  if (frame().still) return;
  if (!from) {
    arrive(key, { o: 0 }, { feel: SWAP, slot: 'fade' });
    return;
  }
  const u = (key.parentElement?.offsetWidth ?? 0) / 100;
  if (!now || !u) return;
  /* a slide taken over goes on from where it is drawn */
  const { x: wx = 0, y: wy = 0 } = release(key, 'pose')?.vals ?? {};
  const x = (from.x - now.x) * u + wx;
  const y = (from.y - now.y) * u + wy;
  if (Math.abs(x) >= 0.5 || Math.abs(y) >= 0.5) arrive(key, { x, y }, { feel: FADE });
}

/* after every commit of the card: the brackets' place is the style sheet's; a change of it is a move */
export function useKeyMoves(ref: RefObject<HTMLElement | null>): void {
  const last = useRef<At | null>(null);
  useLayoutEffect(() => {
    const key = ref.current;
    if (!key) return;
    const now = at(key);
    const was = last.current;
    last.current = now;
    if (was && now && was.x === now.x && was.y === now.y) return;
    moved(key, was, now);
  });
  /* taken off the card: its moves stop */
  useLayoutEffect(() => {
    const key = ref.current;
    return () => {
      if (!key) return;
      release(key, 'pose');
      release(key, 'fade');
    };
  }, [ref]);
}
