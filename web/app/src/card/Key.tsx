/* The mark's brackets: laid around the marked part by the style sheet (card.css, anchor positioning) from the first
   frame. Drawn, they fade in; when the part they stand around changes, they slide there from where they stood. */
import { useRef } from 'react';
import { useKeyMoves } from './motion/key';

export function Key() {
  const ref = useRef<HTMLSpanElement>(null);
  useKeyMoves(ref);
  return <span ref={ref} className="ipc-key" aria-hidden="true" />;
}
