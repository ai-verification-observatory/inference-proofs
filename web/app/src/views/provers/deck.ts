/* The systems not run: the deck beside the list. One card is drawn at a time (?s=<system>): it leaves its small card,
   turns on the way and lands on the deck; the next system is the same card with another record; Put back returns it to
   its small card. The deck is a state that follows the address: next() is the deck for another system drawn, from what
   the page showed (./moves read it), and the moves of the view play what it asks for. */
import type { Side } from '../../card';
import type { NotRun } from '../../data/ip';

export type Held = { n: NotRun; side: Side; key: number };
export type Deck = {
  /* the system of the address the deck is drawn for */
  s: string | null;
  held: Held | null;
  /* a card put back, on its way from where it stood to its small card */
  leaving: { h: Held; from: DOMRect } | null;
  /* a card drawn, to fly from its small card (and turn on the way, when it plays) */
  draw: { key: number; from: DOMRect | null; animate: boolean } | null;
  /* where the focus was when the system changed: on the deck's buttons, and the system drawn before */
  focus: { onAct: boolean; was: string | null } | null;
  /* the keys handed out to the cards drawn */
  keys: number;
};
/* what the page showed when the address changed */
export type DeckView = { quiet: boolean; held: DOMRect | null; mini: DOMRect | null; onAct: boolean };

/* the first drawing: a card of the address is on the deck, turned to its back (nothing plays) */
export const firstDeck = (s: string | null, drawn: NotRun | null): Deck => ({
  s,
  held: drawn ? { n: drawn, side: 'back', key: 0 } : null,
  leaving: null,
  draw: null,
  focus: null,
  keys: 0,
});

export function nextDeck(d: Deck, s: string | null, drawn: NotRun | null, v: DeckView): Deck {
  const focus = { onAct: v.onAct, was: d.s };
  /* the next system: the same card, another record; its text changes in place */
  if (drawn && d.held) return { ...d, s, held: { ...d.held, n: drawn }, focus };
  /* put back: the card returns to its small card, then is gone */
  const leaving = d.held && !v.quiet && v.held?.width ? { h: d.held, from: v.held } : d.leaving;
  if (!drawn) return { ...d, s, held: null, leaving, focus };
  const key = d.keys + 1;
  return {
    ...d,
    s,
    held: { n: drawn, side: v.quiet ? 'back' : 'front', key },
    leaving,
    draw: { key, from: v.mini, animate: !v.quiet },
    focus,
    keys: key,
  };
}
