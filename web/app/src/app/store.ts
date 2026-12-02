/* The little state that is not in the address: how the screen shown was reached, the finder, what a move is doing,
   and the frame's navigation while the frame is mounted. One store, typed; read it with a selector:
   useFrame((s) => s.still), or frame() at the moment it is needed (a handler, an effect). */
import { create } from 'zustand';
import { entryState } from './entry';
import { notWritten } from './fresh';
import type { KeyFn } from './keys';
import type { Navigator } from './navigator';

/* how the screen shown was reached: the first drawing of the page (a typed address, a reload; it is a move once its
   first frame is drawn), a move (a link followed, the address changed by the screen itself), or Back and Forward.
   y: the scroll position the frame puts back once the screen is drawn (the one the history entry was left at), or
   null */
export type How = { readonly kind: 'first' | 'move' | 'pop'; readonly y: number | null };

/* the finder: closed, or open with what is typed and the option in hand (null: the best match, once something is
   typed; frame/useFinder.ts) */
export type FinderState =
  | { readonly open: false }
  | { readonly open: true; readonly text: string; readonly active: number | null };

/* a view's keys (app/keys.ts): a function for a key's name, in lower case */
export type KeyMap = ReadonlyMap<string, KeyFn>;

export type FrameState = {
  /* true while a screen is put back as it was (Back, Forward, a reload, the window resized, the faces landed):
     no entrance plays */
  still: boolean;
  how: How;
  finder: FinderState;
  /* counts layout passes (a resize, the faces landing): useLayout (app/layout.ts) answers each */
  layout: { n: number; why: 'resize' | 'fonts' | null };
  /* counts the times a link asked for the address already shown (a view brings its item back in sight) */
  same: number;
  /* the address left for the one shown, or null on the first drawing */
  from: string | null;
  /* the keys of the views mounted, the latest last (app/keys.ts) */
  keys: readonly KeyMap[];
  /* the page's navigation (app/navigator.ts), in a browser */
  nav: Navigator | null;
  /* the address of the axes last drawn (the Provers views' switch of layouts leads back to it), or null before any */
  axes: string | null;
  /* the prover last walked with in Learn: the finder's steps and an article's ways back into the walk name it (set in
     the browser only) */
  walked: string | null;
};

/* the page shown is the one the prerender wrote, and is about to be hydrated (entry-client.tsx draws it afresh, before
   it is shown, for an old #/ address, a query, the 404 page or an empty root): it is on screen already, so its first
   drawing is still and plays no entrance. Read when this module loads, before entry-client.tsx changes the address. */
export const prerendered: boolean = (() => {
  if (typeof document === 'undefined') return false;
  const root = document.getElementById('root');
  return !!root?.firstChild && !notWritten(document, location);
})();

/* the first drawing: a reload puts the entry back where it was left, and a page the prerender drew is still */
function first(): Pick<FrameState, 'how' | 'still'> {
  const y = entryState()?.y ?? null;
  return { how: { kind: 'first', y }, still: y !== null || prerendered };
}

export const useFrame = create<FrameState>()(() => ({
  ...first(),
  finder: { open: false },
  layout: { n: 0, why: null },
  same: 0,
  from: null,
  keys: [],
  nav: null,
  axes: null,
  walked: null,
}));

export const frame = (): FrameState => useFrame.getState();
