/* What the frame keeps in each entry of the history (history.state, beside the router's own keys): where the entry was
   pushed from, how deep in the visit it is, the scroll position it was left at, and whether it is the finder's step.
   Read and written only through these functions. */
import type { HistoryState } from '@tanstack/react-router';

declare module '@tanstack/history' {
  interface HistoryState {
    /* the address this entry was pushed from */
    prev?: string;
    /* how deep in the visit */
    d?: number;
    /* the scroll position the entry was left at */
    y?: number;
    /* the step the finder holds while open */
    finder?: number;
  }
}

/* a history state as the frame reads it: an object, else null (an entry made by another script, or none) */
export function stateOf(s: unknown): HistoryState | null {
  return s && typeof s === 'object' ? s : null;
}

/* the state of the entry shown, or null on the server */
export const entryState = (): HistoryState | null => (typeof history === 'undefined' ? null : stateOf(history.state));

/* the address this entry was pushed from, or null (the first entry of a visit) */
export const prev = (): string | null => entryState()?.prev ?? null;

/* Writes the entry's state. A browser refuses a write when a page writes its history too often (Safari: 100 in 30 s,
   a SecurityError); the write is then lost, as the scroll position it would keep is the only thing it holds. */
function writeState(s: HistoryState, push: boolean): boolean {
  try {
    if (push) history.pushState(s, '');
    else history.replaceState(s, '');
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'SecurityError') return false;
    throw e;
  }
}

/* the entry shown keeps the scroll position it is left at */
export function saveScroll(): void {
  writeState({ ...entryState(), y: Math.round(scrollY) }, false);
}

/* a step of the history pushed for the finder, at the address shown (it was pushed from nowhere: Back from it is
   the finder closed): false when the browser refused it */
export function pushFinderStep(d: number): boolean {
  const s: HistoryState = { ...entryState(), d, finder: 1 };
  delete s.prev;
  return writeState(s, true);
}
