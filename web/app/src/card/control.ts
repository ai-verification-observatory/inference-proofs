/* The card's control, a button laid over the whole card (Card.tsx), seen from the page: the focus given to it, and the
   part of the print under the pointer. The control lies over the print, so a pointer's target is the control: the
   print under it is read at the pointer's point. */

export const controlOf = (card: Element): HTMLElement | null => card.querySelector<HTMLElement>(':scope > .ipc-hit');

/* the keyboard's focus to a card's control, the page left where it is */
export function focusCard(card: Element | null | undefined): void {
  const c = card ? controlOf(card) : null;
  c?.focus({ preventScroll: true });
}

/* the part of the print under a point of the window, or null on plain stock */
export function partUnder(card: Element, x: number, y: number): HTMLElement | null {
  for (const n of document.elementsFromPoint(x, y)) {
    const p = card.contains(n) ? n.closest<HTMLElement>('[data-part]') : null;
    if (p && card.contains(p)) return p;
  }
  return null;
}

/* the part a click on a card lands on: none for plain stock, or for a click from the keyboard (detail 0) */
export const partClicked = (e: {
  detail: number;
  clientX: number;
  clientY: number;
  currentTarget: Element;
}): HTMLElement | null => (e.detail > 0 ? partUnder(e.currentTarget, e.clientX, e.clientY) : null);
