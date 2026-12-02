/* The moves of the systems not run (./deck.ts): the pile dealt to the reasons on the first drawing, a card drawn from
   its small card to the deck, a card put back from the deck to its small card. Quiet under reduced motion. */
import { reveal } from '../../app/motion';
import { arrive, DEAL, SWAP } from '../../app/spring';
import { type CardHandle, flight } from '../../card';
import { reduced } from '../../lib/media';
import type { DeckView } from './deck';

/* what the page shows when the address changes: the card on the deck, the small card of the system drawn, and whether
   the focus is on the deck's buttons */
export function deckView(o: {
  quiet: boolean;
  held: CardHandle | null;
  mini: CardHandle | null;
  buttons: HTMLElement | null;
}): DeckView {
  return {
    quiet: o.quiet,
    held: o.held?.el?.getBoundingClientRect() ?? null,
    mini: o.mini?.el?.getBoundingClientRect() ?? null,
    onAct: !!o.buttons?.contains(document.activeElement),
  };
}

/* the pile opens: its cards are dealt to their reasons, in reading order, with the page (the last has landed within
   half a second). Where no pile is on screen (a narrow window), or a card is drawn, there is nothing to deal from */
export function dealNotRun(
  root: HTMLElement,
  pile: CardHandle | null,
  minis: Iterable<CardHandle>,
  open: boolean,
): void {
  const pr = pile?.el?.getBoundingClientRect();
  const dealt = !!pr?.width && open;
  if (pr && dealt && !reduced()) {
    const list = [...minis];
    const step = Math.min(14, 120 / Math.max(1, list.length));
    list.forEach((c, i) => {
      const b = c.el?.getBoundingClientRect();
      if (!b) return;
      flight(
        c,
        new DOMRect(pr.left + pr.width / 2 - b.width / 2, pr.top + pr.height * 0.3 - b.height / 2, b.width, b.height),
        { delay: i * step, feel: DEAL, entrance: true },
      );
    });
  }
  reveal(
    root.querySelectorAll(
      `.provers-lede, .provers-more, .provers-reason > header, .provers-def${dealt ? '' : ', .provers-minis'}`,
    ),
    { stagger: 18, y: 6 },
  );
}

/* a card drawn flies from its small card; the deck's buttons come when it has landed (none is drawn under a card in
   flight) */
export function drawFly(card: CardHandle, from: DOMRect | null, buttons: HTMLElement | null): void {
  flight(card, from);
  if (buttons) arrive(buttons, { o: 0 }, { feel: SWAP, delay: 240 });
}

/* a card put back goes from where it stood to its small card, fading, and keeps its last pose until it is taken off the
   page (gone) */
export function putBackFly(el: HTMLElement | null, from: DOMRect, to: HTMLElement | null, gone: () => void): void {
  const b = to?.getBoundingClientRect();
  if (!el || !b || !from.width) {
    gone();
    return;
  }
  const x = b.left + b.width / 2 - from.left - from.width / 2;
  const y = b.top + b.height / 2 - from.top - from.height / 2;
  if (!arrive(el, { x: 0, y: 0, s: 1, o: 1 }, { to: { x, y, s: b.width / from.width, o: 0 }, keep: true, end: gone }))
    gone();
}
