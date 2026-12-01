/* The roll of a numeral (card/Roll.tsx): when its value changes on a card already drawn, its columns roll to the new
   one, the short way round, leaving from the right 20 ms apart (the last at rest within 500 ms), on a spring of the
   app's engine (ROLL). A strip keeps the place it rolled to; once every column is at rest the numeral is one run of
   text again. Quiet under reduced motion. */
import { type RefObject, useLayoutEffect, useState } from 'react';
import { arrive, ROLL, release } from '../../app/spring';
import { reduced } from '../../lib/media';
import { type Column, rollPlan, rolls } from '../model/roll';

/* the plan of the roll while the numeral rolls from the value it rests at to `t`, else null */
export function useRoll(ref: RefObject<HTMLElement | null>, t: string): Column[] | null {
  const [settled, setSettled] = useState(t);
  const plan = settled === t ? null : rollPlan(settled, t);
  useLayoutEffect(() => {
    const node = ref.current;
    if (settled === t || !node) return;
    const p = rollPlan(settled, t);
    if (reduced() || !rolls(p)) {
      setSettled(t);
      return;
    }
    const strips = [...node.querySelectorAll<HTMLElement>(':scope > .ipc-c.is-roll > .ipc-cs')];
    const n = p.length;
    const gap = Math.min(20, 140 / Math.max(1, n - 1));
    let over = false;
    let pending = 0;
    const done = (): void => {
      if (!over && --pending <= 0) setSettled(t);
    };
    let i = 0;
    p.forEach((c, col) => {
      const strip = c.strip ? strips[i++] : undefined;
      if (!c.strip || !strip) return;
      pending++;
      const to = { y: -(c.strip.length - 1) };
      const run = arrive(
        strip,
        { y: 0 },
        { to, unit: 'em', feel: ROLL, delay: (n - 1 - col) * gap, keep: true, end: done },
      );
      if (!run) pending--;
    });
    if (!pending) setSettled(t);
    /* another value before this roll is at rest: it stops, and the next one rolls */
    return () => {
      over = true;
      for (const s of strips) release(s, 'pose');
    };
  }, [ref, settled, t]);
  return plan && rolls(plan) ? plan : null;
}
