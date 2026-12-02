/* The label a reader of the page hears for a card: what the side up says, in one sentence. */

import type { Figure } from '../../data/ip';
import { assertNever } from '../../lib/assert';
import { params, times } from '../../lib/format';
import { causeOf, leadOf, NIL, noBase, rungOf, shortModel, val } from './read';
import { type Rank, standing } from './standing';
import type { Item, Side, Sys, World } from './types';

function rankWords(rank: Rank | null): string {
  if (!rank) return '';
  switch (rank.at) {
    case 'placed':
      return `, ${rank.word} of ${rank.of} passed on this model`;
    case 'unranked':
      return ', not ranked';
    default:
      return assertNever(rank);
  }
}

function prover(w: World, d: Sys, side: Side): string {
  const st = standing(w, d);
  const r = rungOf(w, d);
  const miss = (f: Figure | null): string => {
    const why = causeOf(f, noBase(r));
    return `${NIL}${why ? `, ${why}` : ''}`;
  };
  if (side === 'back') {
    const tx = val(d.total_x);
    const cost =
      tx == null
        ? `Generating and proving one reply vs. serving: ${miss(d.total_x)}`
        : `Generating and proving one reply costs ${times(tx)} plain serving`;
    return `${d.name} (back). ${cost}. Checks: ${st.detail}.`;
  }
  const head = leadOf(d);
  const what = head.whole ? 'Generating and proving one reply' : 'Proving one reply';
  const px = val(head.figure);
  const cost = px == null ? `${what} vs. serving: ${miss(head.figure)}` : `${what} costs ${times(px)} plain serving`;
  return `${d.name} on ${r ? shortModel(r.model) : d.rung}. ${st.word}, ${st.detail}${rankWords(st.rank)}. ${cost}.`;
}

/* what a card is called, at every size: the name it prints */
export function cardName(it: Item): string {
  switch (it.kind) {
    case 'prover':
    case 'notrun':
      return it.data.name;
    case 'model':
      return shortModel(it.data.model);
    case 'pile':
      return `${it.data.count} ${it.data.label}`;
    default:
      return assertNever(it);
  }
}

/* a full card, on the side that is up */
export function label(w: World, it: Item, side: Side): string {
  switch (it.kind) {
    case 'prover':
      return prover(w, it.data, side);
    case 'model':
      return `${shortModel(it.data.model)}, ${params(it.data.parameters_total)} parameters`;
    case 'notrun':
      return side === 'back' ? `${it.data.name}, not run: ${it.data.reason}` : `${it.data.name}, not run`;
    case 'pile':
      return `${it.data.count} ${it.data.label}`;
    default:
      return assertNever(it);
  }
}
