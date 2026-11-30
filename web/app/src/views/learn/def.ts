/* Learn as the frame knows it (js/learn.js, App.view('learn')): ported with the view. */
import type { Board } from '../../app/board';
import type { Meta } from '../../app/views';
import type { Note } from '../../data/note';
import type { View } from '../../data/view';

type Shared = { board: Board; view: View; note: Note };
export type LearnSearch = {
  prover?: string | undefined;
  side?: string | undefined;
  open?: string | undefined;
  from?: string | undefined;
};
export type LearnParams = { at: 'hub' | 'step' | 'read'; step: string | null; article: string | null };

export function params(
  _d: Shared,
  p: { a?: string | undefined; b?: string | undefined },
  _q: LearnSearch,
): LearnParams {
  if (p.a === 'read') return { at: 'read', step: null, article: p.b ?? '' };
  return p.a ? { at: 'step', step: p.a, article: null } : { at: 'hub', step: null, article: null };
}
export function canon(_d: Shared, _p: LearnParams, _q: LearnSearch): string | null {
  return null;
}
export function meta(_d: Shared, p: LearnParams, _q: LearnSearch): Meta {
  return { title: 'Learn', description: '', place: 'learn', up: p.at === 'hub' ? '/' : '/learn' };
}

/* every address of Learn, for the prerender: ported with the view */
export function addresses(_d: Shared): string[] {
  return ['/learn'];
}
