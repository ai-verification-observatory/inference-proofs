/* Side by side's moves: what the page showed before another pair is drawn, and what plays once it is: a card laid in a
   place that was empty comes in from beside it, numerals roll, words come up, and the focus stays where the reader was.
   Quiet under reduced motion and while the frame puts a screen back (frame().still). */
import { reveal, roll } from '../../app/motion';
import { arrive, FADE } from '../../app/spring';
import { frame } from '../../app/store';
import { type CardHandle, flight } from '../../card';
import { reduced } from '../../lib/media';
import type { SideParams } from './def';
import { displayed } from './measure';
import { famOf } from './model';

export type Place = 'a' | 'b';
export const PLACES = ['a', 'b'] as const;
/* a place's card in hand and its small card: the CSS shows one of them */
export type Forms = { hand: CardHandle | null; mini: CardHandle | null };
export const shownCard = (c: Forms): CardHandle | null => [c.hand, c.mini].find((h) => displayed(h?.el)) ?? null;

/* the first drawing: what stands on the page comes up in turn */
export function revealSide(root: HTMLElement, from: string | null): void {
  if (famOf(from) == null)
    reveal(root.querySelectorAll('.provers-ttl > *, .provers-choose, .provers-row, .provers-acts'), {
      stagger: 14,
      y: 6,
    });
  else reveal(root.querySelectorAll('.provers-choose, .provers-row, .provers-acts'), { stagger: 12, y: 6 });
}

export type SideBefore = {
  /* the same pair (only the side turned) */
  same: boolean;
  /* the control that held the focus: a place's Change button, or Turn */
  pick: string | null;
  turned: boolean;
  /* each cell's numeral and text */
  rolls: Map<string, string>;
  texts: Map<string, string>;
  /* the places that were empty and hold a card now */
  laid: Record<Place, boolean>;
};
export function sideBefore(led: HTMLElement | null, was: SideParams, now: SideParams): SideBefore {
  const at = document.activeElement;
  const rolls = new Map<string, string>();
  const texts = new Map<string, string>();
  for (const n of led?.querySelectorAll<HTMLElement>('[data-cell]') ?? []) {
    const k = n.getAttribute('data-cell') ?? '';
    texts.set(k, n.textContent ?? '');
    const r = n.querySelector<HTMLElement>('[data-roll]');
    if (r) rolls.set(k, r.getAttribute('data-t') ?? r.textContent ?? '');
  }
  return {
    same: was.a === now.a && was.b === now.b,
    pick: at instanceof HTMLElement ? (at.getAttribute('data-pick') ?? null) : null,
    turned: !!at?.classList.contains('provers-turn'),
    rolls,
    texts,
    laid: { a: !was.a && !!now.a, b: !was.b && !!now.b },
  };
}

/* another pair drawn */
export function playSide(o: {
  root: HTMLElement;
  led: HTMLElement | null;
  b: SideBefore;
  cards: Record<Place, Forms>;
}): void {
  const { root, b } = o;
  if (b.same) return;
  const quiet = reduced() || frame().still;
  if (!quiet) {
    /* a card laid in a place that was empty comes in from beside it */
    for (const k of PLACES) {
      const h = shownCard(o.cards[k]);
      const box = root.querySelector(`[data-slot="${k}"]`)?.getBoundingClientRect();
      if (!h?.el || !box?.width || !b.laid[k]) continue;
      flight(h, new DOMRect(box.left + (k === 'a' ? -60 : 60), box.top + 20, h.el.offsetWidth, h.el.offsetHeight));
    }
    /* what changed says so: numerals roll, words come up */
    for (const c of o.led?.querySelectorAll<HTMLElement>('[data-cell]') ?? []) {
      const k = c.getAttribute('data-cell') ?? '';
      const n = c.querySelector<HTMLElement>('[data-roll]');
      const was = b.rolls.get(k);
      if (n && was != null && was !== n.textContent) {
        const now = n.textContent ?? '';
        n.textContent = was;
        roll(n, now);
      } else if (b.texts.has(k) && b.texts.get(k) !== c.textContent && c.firstElementChild)
        arrive(c, { o: 0, y: 5 }, { feel: FADE });
    }
  }
  /* the focus: on the control it was on, else on a card laid */
  const focus = (sel: string): void => root.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
  if (b.pick) focus(`[data-pick="${b.pick}"]`);
  else if (b.turned) focus('.provers-turn');
  else if (!root.contains(document.activeElement)) focus('.provers-slot:not(.is-empty) .ipc, .provers-choose .ipc');
}

/* a small card out of sight in its list is no place for a card to travel to: it loses its key */
export function unkeyHidden(box: HTMLElement): void {
  const b = box.getBoundingClientRect();
  for (const c of box.querySelectorAll<HTMLElement>('.ipc')) {
    const r = c.getBoundingClientRect();
    if (r.top < b.top - 1 || r.bottom > b.bottom + 1) c.removeAttribute('data-key');
  }
}
