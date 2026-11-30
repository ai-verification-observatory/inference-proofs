/* Rules, Who runs it, the glossary and Autoresearch as the frame knows them (js/rules.js, App.view('rules') and
   App.view('autoresearch')): what each reads of its address, the address written one way, its title, the place it
   lights and its way back, its entries in the finder, and every address it writes (for the prerender).

   Addresses: /rules, /rules/<chapter>[/<rule>], /about[/<part>], /glossary[/<term>], ?term=<id> on any of them (a
   term opened in place), ?at=<letter> on the glossary; /autoresearch. */
import type { Board } from '../../app/board';
import type { FinderEntry, Meta } from '../../app/views';
import type { Note } from '../../data/note';
import type { RulesWords } from '../../data/rules';
import type { View } from '../../data/view';
import { model, type Params } from './model';

type Shared = { board: Board; view: View; note: Note };
export type RulesParams = Params;

/* the address read: null when the chapter is one this place does not have (the frame's page of nothing) */
export function params(
  d: Shared,
  w: RulesWords,
  path: ReadonlyArray<string | undefined>,
  q: { term?: string | undefined; at?: string | undefined },
): RulesParams | null {
  return model(d.board, d.view, w).read(path, { term: q.term ?? null, at: q.at ?? null });
}
/* the address written one way: an item, a term, a part or a letter this place does not have is dropped (the chapter
   stays), a rule answers to its own id, who runs it is /about, the glossary is /glossary */
export function canon(d: Shared, w: RulesWords, p: RulesParams): string | null {
  return model(d.board, d.view, w).canon(p);
}
export function meta(d: Shared, w: RulesWords, p: RulesParams): Meta {
  const m = model(d.board, d.view, w);
  return { title: m.title(p), description: '', place: p.sec === 'about' ? 'about' : 'rules', up: m.up(p) };
}
/* reached from the foot: no place of the bar is lit */
export function autoresearchMeta(w: RulesWords): Meta {
  return { title: w.autoresearch.title, description: '', place: null, up: '/' };
}

/* the finder's entries of this place: the chapters, every rule (a check and a criterion under their own groups), every
   term of the glossary */
export function finder(d: Shared, w: RulesWords): FinderEntry[] {
  return model(d.board, d.view, w).finder();
}

/* every address of these views, as they write them, for the prerender */
export function addresses(d: Shared, w: RulesWords): string[] {
  return model(d.board, d.view, w).addresses();
}
