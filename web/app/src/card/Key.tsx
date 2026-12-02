/* The mark: brackets around the marked part, or a foil over it (look), laid by the style sheet (card.css, anchor
   positioning) from the first frame. Drawn, it fades in; when the part it stands at changes, it slides there from where
   it stood. */
import { useRef } from 'react';
import { cx } from '../lib/cx';
import type { MarkLook } from './model';
import { useKeyMoves } from './motion/key';

export function Key({ look }: { look: MarkLook }) {
  const ref = useRef<HTMLSpanElement>(null);
  useKeyMoves(ref);
  return <span ref={ref} className={cx('ipc-key', look === 'holo' && 'is-holo')} aria-hidden="true" />;
}
