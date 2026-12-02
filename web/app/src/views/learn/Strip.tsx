/* One column: the card's small form in the fixed foot, and beside it what this step printed (sources.ts Slot). Until
   the step prints the cost, the small card has no band; until it prints the standing, no chip. */
import type { Ref } from 'react';
import type { BoardSystem } from '../../app/board';
import { Card } from '../../card';
import { assertNever } from '../../lib/assert';
import type { Slot } from './sources';

function SlotOf({ slot }: { slot: Slot }) {
  const v = slot.v;
  switch (v.k) {
    case 'fig':
      return (
        <>
          <small>{slot.label}</small>
          <b>
            {v.num}
            {v.unit ? <i>{v.unit}</i> : null}
          </b>
        </>
      );
    case 'none':
      return (
        <>
          <small>{slot.label}</small>
          <b>not measured</b>
        </>
      );
    case 'mark':
      return (
        <>
          <small>{slot.label}</small>
          <b>
            <i className={`cell ${v.ink}`} />
            {v.text}
          </b>
          {v.reading ? <small>our reading</small> : null}
        </>
      );
    default:
      return assertNever(v);
  }
}

type Props = {
  sys: BoardSystem;
  hidden: boolean;
  band: boolean;
  chip: boolean;
  slot: Slot | null;
  toCard(): void;
  ref?: Ref<HTMLDivElement>;
};

export function Strip({ sys, hidden, band, chip, slot, toCard, ref }: Props) {
  const cls = ['learn-strip', !band && 'is-noband', !chip && 'is-nochip'].filter(Boolean).join(' ');
  /* the small card and what was printed beside it both bring the card in sight: a pointer's shortcut, out of the tab
     order (the card itself is in it) */
  return (
    <div className={cls} hidden={hidden} ref={ref}>
      <span className="learn-stripc">
        <Card kind="prover" data={sys} size="mini" tabIndex={-1} onClick={toCard} />
      </span>
      <button className="learn-stripgo" type="button" tabIndex={-1} aria-hidden="true" onClick={toCard}>
        <span className="learn-slot">{slot ? <SlotOf slot={slot} /> : null}</span>
        <svg className="learn-down" viewBox="0 0 10 18" aria-hidden="true">
          <path d="M5 0V16.5M1 12.5l4 4 4-4" />
        </svg>
      </button>
    </div>
  );
}
