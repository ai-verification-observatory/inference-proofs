/* A part of the print of a full card (data-part): unprinted while the view shows other parts only (card.css keeps its
   place as bare stock), wiped in when it comes to be printed, bracketed when it is the part pointed at. */
import { type ReactNode, type RefObject, useRef } from 'react';
import { cx } from '../../lib/cx';
import {
  type FullSize,
  type Keep,
  type Mark,
  type PartName,
  printed,
  type Side,
  type Sided,
  type World,
} from '../model';
import { useWipeIn } from '../motion/print';

/* one side of a full card as it is printed: which parts are printed (keep), which one is pointed at (mark) */
export type Print = { w: World; item: Sided; size: FullSize; side: Side; keep: Keep; mark: Mark };

/* printed while one of `names` is (a part, or print that goes with parts), wiped in when it comes to be */
export function usePrinted(
  p: Print,
  names: readonly PartName[],
): { ref: RefObject<HTMLSpanElement | null>; on: boolean } {
  const ref = useRef<HTMLSpanElement>(null);
  const on = names.some((n) => printed(p.item, n, p.keep));
  useWipeIn(ref, on);
  return { ref, on };
}

export function Part(props: { p: Print; name: PartName; className?: string; k?: string; children?: ReactNode }) {
  const { p, name, className, k, children } = props;
  const { ref, on } = usePrinted(p, [name]);
  const marked = p.mark.at === 'part' && p.mark.side === p.side && p.mark.part === name;
  return (
    <span
      ref={ref}
      className={cx(className, !on && 'is-unprinted', marked && 'is-marked') || undefined}
      data-part={name}
      data-k={k}
    >
      {children}
    </span>
  );
}
