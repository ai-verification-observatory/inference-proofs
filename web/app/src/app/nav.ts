/* The way a visitor moves (js/core.js: App.go, App.up, App.back, App.prev, the history rules).

   History: a move to another screen is one step (a push); a change on the same screen is none (a replace). Every entry
   knows the address it was pushed from (prev): up(address) is one step back when that is where the visitor came from
   (the paths are compared, not the queries), else a push to the address. So Back never draws again what was closed.
   Each entry keeps the scroll position it was left at (y), put back on Back, Forward and a reload.

   Addresses are paths under the base with their query ('/p/flashprove/cost'); url(address) is the href of a link. */
import type { HistoryState } from '@tanstack/react-router';
import { type ScreenSnap, snapshotScreen } from '../frame/screens';
import { canonical, parse } from './addr';
import type { AppRouter } from './router';
import { frame, prerendered, useFrame } from './store';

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

export const BASE: string = import.meta.env.BASE_URL;

/* the href of an address: '/p/flashprove' -> '/app/p/flashprove' */
export const url = (address: string): string => BASE + address.replace(/^\/+/, '');
/* the address of an href of this app, or null for one that leads elsewhere */
export function addressOf(href: string | null): string | null {
  if (!href) return null;
  if (href.startsWith(BASE)) return `/${href.slice(BASE.length)}`;
  if (`${href}/` === BASE) return '/';
  return null;
}

let router: AppRouter | null = null;
let depth = 0;
/* the second click of a double click is dropped when the first one changed the screen less than 250 ms before */
let lastMove = -1e4;
/* App.up stepped back for an address: if the entry before is another one, the visitor is taken to the address */
let upTo: { key: string; href: string; at: number } | null = null;
/* steps of the history taken back by the frame itself (the finder giving its step back): nothing moves */
let skipPop = 0;
/* the element the visitor acted on, and when: the moves leave from it */
let acted: { el: Element; at: number } | null = null;

export const moved = (): void => {
  lastMove = performance.now();
};
export const sinceMove = (): number => performance.now() - lastMove;
export function act(el: Element | null): void {
  acted = el ? { el, at: Date.now() } : null;
}
export const actedOn = (): Element | null => (acted && Date.now() - acted.at < 1200 ? acted.el : null);

/* the address shown, as the frame writes it */
export function here(): string {
  if (!router) return '/';
  const l = router.state.location;
  return canonical(l.pathname + l.searchStr);
}

const state = (): HistoryState | null => {
  const s: unknown = typeof history === 'undefined' ? null : history.state;
  return s && typeof s === 'object' ? s : null;
};
/* the address this entry was pushed from, or null (the first entry of a visit) */
export const prev = (): string | null => state()?.prev ?? null;

export function saveScroll(): void {
  try {
    history.replaceState({ ...state(), y: Math.round(scrollY) }, '');
  } catch {
    /* not allowed here */
  }
}

/* asked by a link to the address already shown: the view is told (store.same), to bring its item back in sight */
function same(): void {
  useFrame.setState((s) => ({ same: s.same + 1 }));
}

/* where every keyed element was before the address changed: the frame lands them once the new screen is drawn */
let snap: ScreenSnap = new Map();
export function takeSnapshot(): ScreenSnap {
  const s = snap;
  snap = new Map();
  return s;
}

export type GoOptions = { replace?: boolean; from?: Element | null; force?: boolean };

export function go(address: string, o: GoOptions = {}): void {
  if (!router) return;
  if (o.from) act(o.from);
  const want = canonical(address);
  /* a result picked in the finder: the finder's step of the history becomes the new address */
  const onFinder = closeFinder({ keep: true, later: true });
  upTo = null;
  if (want === here() && !o.force) {
    shutFinder();
    if (onFinder) dropFinder();
    if (!o.replace) same();
    return;
  }
  const s = state();
  snap = snapshotScreen();
  if (onFinder) {
    useFrame.setState({ how: { pop: false, first: false, same: false, y: null }, still: false, from: here() });
    moved();
    void router.navigate({ href: want, replace: true, resetScroll: false, state: { d: ++depth, prev: here() } });
  } else if (o.replace) {
    useFrame.setState({ how: { pop: false, first: false, same: false, y: null }, still: false, from: here() });
    void router.navigate({
      href: want,
      replace: true,
      resetScroll: false,
      state: { ...(s?.prev ? { prev: s.prev } : {}), ...(s?.y != null ? { y: s.y } : {}), d: s?.d ?? depth },
    });
  } else {
    saveScroll();
    useFrame.setState({ how: { pop: false, first: false, same: false, y: null }, still: false, from: here() });
    moved();
    void router.navigate({ href: want, resetScroll: false, state: { d: ++depth, prev: here() } });
  }
}

/* close what a push opened: one step back when the entry before is the address, else a move to it */
export function up(address: string): void {
  const want = parse(address);
  const was = prev();
  if (was && parse(was).key === want.key) {
    upTo = { key: want.key, href: canonical(address), at: performance.now() };
    history.back();
  } else go(canonical(address));
}

/* one step up, as Esc does: the view's way back, else Provers */
export function back(): void {
  const u = frame().meta.up;
  if (u) up(u);
  else if (parse(here()).key !== '') up('/');
}

/* ---------------- the finder's step of the history ---------------- */
let finderEntry = false;
let finderY = 0;
let finderFocus: Element | null = null;

export function openFinder(text?: string): void {
  const f = frame().finder;
  if (!f.open) {
    finderFocus = document.activeElement;
    finderY = scrollY;
    try {
      saveScroll();
      history.pushState({ ...state(), d: depth, finder: 1, prev: undefined }, '');
      finderEntry = true;
    } catch {
      finderEntry = false;
    }
  }
  useFrame.setState((s) => ({ finder: { open: true, text: text ?? s.finder.text, active: s.finder.active } }));
}

/* o.keepFocus: the focus stays where it is. o.popped: Back has already taken the finder's step. o.keep: the step is
   left for the caller (go() makes it the new address). o.later: the finder is put away with the screen it opens
   (shutFinder(), called by the frame when the new screen is drawn): the hand-written app closed it and drew the new
   screen in one task, so no frame showed the page behind. Returns true when a step of the history is still the
   finder's. */
export function closeFinder(
  o: { silent?: boolean; keepFocus?: boolean; popped?: boolean; keep?: boolean; later?: boolean } = {},
): boolean {
  if (!frame().finder.open) return false;
  if (o.later) {
    shutting = window.setTimeout(shutFinder, 1000);
  } else {
    useFrame.setState({ finder: { open: false, text: '', active: -1 } });
    const at = document.activeElement;
    if (at instanceof HTMLElement && at.closest('.find') && !o.keepFocus) {
      at.blur();
      if (!o.silent && finderFocus instanceof HTMLElement && finderFocus.isConnected)
        finderFocus.focus({ preventScroll: true });
    }
  }
  const had = finderEntry;
  if (!o.keep && Math.abs(scrollY - finderY) > 1) window.scrollTo(0, finderY);
  if (o.popped) finderEntry = false;
  else if (!o.keep) dropFinder();
  return had && !!o.keep;
}
/* the finder closed by a move it asked for (closeFinder({later})): put away now, with the new screen */
let shutting = 0;
export function shutFinder(): void {
  if (!shutting) return;
  clearTimeout(shutting);
  shutting = 0;
  if (!frame().finder.open) return;
  useFrame.setState({ finder: { open: false, text: '', active: -1 } });
  const at = document.activeElement;
  if (at instanceof HTMLElement && at.closest('.find')) at.blur();
}
function dropFinder(): void {
  if (!finderEntry) return;
  finderEntry = false;
  skipPop++;
  try {
    history.back();
  } catch {
    skipPop--;
  }
}

/* ---------------- start: the router, Back and Forward ----------------
   Read when this module loads, before the router's history exists: the position a reload puts back, and the listener
   that hears Back and Forward first (the router's own listener, added when its history is made, comes after it). */
let onPop: ((e: PopStateEvent) => void) | null = null;
if (typeof window !== 'undefined') {
  const s0 = state();
  /* a reload put back where it was, or a page the prerender has already drawn on screen: the first drawing is still */
  useFrame.setState({
    how: { pop: false, first: true, same: false, y: s0?.y ?? null },
    still: s0?.y != null || prerendered,
  });
  addEventListener('popstate', (e) => onPop?.(e), true);
}

/* the address the browser shows, read from location (the router may not have read it yet) */
const shownNow = (): string => addressOf(location.pathname + location.search) ?? '/';

export function attach(r: AppRouter): () => void {
  router = r;
  try {
    history.scrollRestoration = 'manual';
  } catch {
    /* old */
  }
  depth = state()?.d ?? 0;
  /* Back and Forward: the frame is told before the router draws the entry */
  const pop = (e: PopStateEvent): void => {
    const st: unknown = e.state;
    const es: HistoryState | null = st && typeof st === 'object' ? st : null;
    if (skipPop > 0) {
      skipPop--;
      return;
    }
    /* Forward onto the step the finder held (always the last of the history): there is nothing there */
    if (es?.finder && !frame().finder.open) {
      skipPop++;
      try {
        history.back();
      } catch {
        skipPop--;
      }
      return;
    }
    moved();
    if (frame().finder.open) closeFinder({ silent: true, popped: true });
    const u = upTo;
    upTo = null;
    if (u && performance.now() - u.at < 1000 && parse(shownNow()).key !== u.key) {
      queueMicrotask(() => go(u.href));
      return;
    }
    snap = snapshotScreen();
    useFrame.setState({ how: { pop: true, first: false, same: false, y: es?.y ?? null }, still: true, from: here() });
  };
  onPop = pop;
  let t = 0;
  const scroll = (): void => {
    clearTimeout(t);
    t = window.setTimeout(saveScroll, 140);
  };
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('pagehide', saveScroll);
  return () => {
    onPop = null;
    removeEventListener('scroll', scroll);
    removeEventListener('pagehide', saveScroll);
  };
}
