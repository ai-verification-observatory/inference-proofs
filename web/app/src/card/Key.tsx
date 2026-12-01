/* The mark's brackets (Card.mark): laid around the marked part by the style sheet (card.css, anchor positioning) from
   the first frame. Drawn, they fade in; when the part they stand around moves (another part marked), they slide there
   from where they stood. Nothing moves on a screen put back. */
import { useLayoutEffect, useRef } from 'react';
import { frame } from '../app/store';
import { type KeyAt, keyAt, moveKey } from './live';

export function Key() {
  const ref = useRef<HTMLSpanElement>(null);
  const at = useRef<KeyAt | null>(null);
  /* after every commit: the key's place is the style sheet's; a change of it is a move */
  useLayoutEffect(() => {
    const k = ref.current;
    if (!k) return;
    const now = keyAt(k);
    const was = at.current;
    at.current = now;
    if (was && now && was.x === now.x && was.y === now.y) return;
    moveKey(k, was, frame().still);
  });
  return <span ref={ref} className="ipc-key" aria-hidden="true" />;
}
