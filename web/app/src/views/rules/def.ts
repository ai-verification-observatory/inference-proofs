/* Rules, Who runs it, the glossary and Autoresearch as the frame knows them (js/rules.js): ported with the view. */
import type { Board } from '../../app/board';
import type { Meta } from '../../app/views';
import type { Note } from '../../data/note';
import type { RulesWords } from '../../data/rules';
import type { View } from '../../data/view';

type Shared = { board: Board; view: View; note: Note };
export type RulesParams = { sec: string | null; item: string | null; term: string | null; at: string | null };

export function params(
  _d: Shared,
  _w: RulesWords,
  path: ReadonlyArray<string | undefined>,
  q: { term?: string | undefined; at?: string | undefined },
): RulesParams | null {
  const [a, b, c] = path;
  if (a === 'rules') return { sec: b ?? null, item: c ?? null, term: q.term ?? null, at: q.at ?? null };
  if (a === 'about') return { sec: 'about', item: b ?? null, term: q.term ?? null, at: null };
  return { sec: 'glossary', item: b ?? null, term: q.term ?? null, at: q.at ?? null };
}
export function canon(_d: Shared, _w: RulesWords, _p: RulesParams): string | null {
  return null;
}
export function meta(_d: Shared, _w: RulesWords, p: RulesParams): Meta {
  return { title: 'Rules', description: '', place: p.sec === 'about' ? 'about' : 'rules', up: '/' };
}
export function autoresearchMeta(_w: RulesWords): Meta {
  return { title: 'Autoresearch', description: '', place: null, up: '/' };
}
