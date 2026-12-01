/* The little state that is not in the address: what the frame is doing (a screen put back as it was, the finder),
   and what a move is doing. One store, typed; read it with a selector: useFrame((s) => s.still). */
import { create } from 'zustand';
import { notWritten } from './fresh';
import type { Meta } from './views';

export type How = {
  /* Back or Forward */
  pop: boolean;
  /* the first drawing of the page: a typed address, a reload */
  first: boolean;
  /* the address asked for is the one already shown (a link to this very screen, clicked again) */
  same: boolean;
  /* the scroll position the frame puts back once the screen is drawn, or null */
  y: number | null;
};

export type FrameState = {
  /* true while a screen is put back as it was (Back, Forward, a reload, the window resized, the faces landed):
     no entrance plays */
  still: boolean;
  /* how the screen shown was reached */
  how: How;
  /* the finder: open, what is typed, the option in hand */
  finder: { open: boolean; text: string; active: number };
  /* counts layout passes (a resize, the faces landing): a view that measures listens to it */
  layout: { n: number; why: 'resize' | 'fonts' | null };
  /* the leaf route's Meta: the place lit, the title, the way back */
  meta: Meta;
  /* counts the times a link asked for the address already shown (a view brings its item back in sight) */
  same: number;
  /* the address left for the one shown (the old mount()'s `from`), or null on the first drawing */
  from: string | null;
  /* the prover last walked with in Learn: a step whose address names none is walked with it (set in the browser only) */
  walked: string | null;
};

export const useFrame = create<FrameState>()(() => ({
  still: false,
  how: { pop: false, first: true, same: false, y: null },
  finder: { open: false, text: '', active: -1 },
  layout: { n: 0, why: null },
  meta: { title: '', description: '', place: null, up: null },
  same: 0,
  from: null,
  walked: null,
}));

/* the page shown is the one the prerender wrote, and is about to be hydrated (entry-client.tsx draws it afresh, before
   it is shown, for an old #/ address, a query, the 404 page or an empty root): it is on screen already, so its first
   drawing is still and plays no entrance. Read when this module loads, before entry-client.tsx changes the address. */
export const prerendered: boolean = (() => {
  if (typeof document === 'undefined') return false;
  const root = document.getElementById('root');
  return !!root?.firstChild && !notWritten(document, location);
})();

/* read outside React, at the moment it is needed (a handler, an effect) */
export const frame = (): FrameState => useFrame.getState();
