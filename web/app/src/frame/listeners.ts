/* The frame's listeners on the page, one hook each, each removed when the frame goes: the navigation (its own
   listeners: app/navigator.ts), the read ahead, the second click of a double click, the links, the keys. */
import { useEffect, useState } from 'react';
import { ahead } from '../app/ahead';
import { addressOf } from '../app/base';
import { preloadDefs } from '../app/defs';
import { keyFn } from '../app/keys';
import { back, closeFinder, go, openFinder, up } from '../app/nav';
import { Navigator } from '../app/navigator';
import type { AppRouter } from '../app/router';
import { warm } from '../app/spring';
import { frame, useFrame } from '../app/store';
import { NAMES } from '../data/load';
import { timeout } from '../lib/time';
import { VIEWS } from '../views/registry';

/* the frame's navigation, while the frame is mounted */
export function useNavigator(router: AppRouter): void {
  useEffect(() => {
    const nav = new Navigator(router);
    useFrame.setState({ nav });
    return () => {
      nav.dispose();
      useFrame.setState({ nav: null });
    };
  }, [router]);
}

/* The engine of the moves, every view and what each reads: read once the page is drawn, when the reader first stirs
   (the pointer, a key, a touch, the wheel) or 400 ms after, whichever comes first. They are in before a gesture needs
   them: a pointer press comes before its click, and the first move to another screen is drawn at once. A move asked
   for before the engine is in holds its first frame until it lands (app/spring.ts). True once read (the finder's
   list reads its own chunk then: frame/useFinder.ts). */
const STIRS: ReadonlyArray<keyof WindowEventMap> = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'];
export function useReadAhead(router: AppRouter): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready) return;
    const idle = timeout();
    let done = false;
    const read = (): void => {
      if (done) return;
      done = true;
      setReady(true);
      void warm();
      for (const v of Object.values(VIEWS)) ahead(v.preload?.());
      for (const n of NAMES) ahead(router.options.context.source.get(n));
      preloadDefs();
    };
    idle.start(read, 400);
    for (const e of STIRS) addEventListener(e, read, { capture: true, passive: true });
    return () => {
      idle.cancel();
      for (const e of STIRS) removeEventListener(e, read, true);
    };
  }, [ready, router]);
  return ready;
}

/* a second click never lands elsewhere: the second click of a double click is dropped when the first one has just
   changed the screen */
export function useDoubleClickGuard(): void {
  useEffect(() => {
    const dbl = (e: MouseEvent): void => {
      const since = frame().nav?.sinceMove() ?? Number.POSITIVE_INFINITY;
      if (e.detail >= 2 && since < 250) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    document.addEventListener('click', dbl, true);
    return () => document.removeEventListener('click', dbl, true);
  }, []);
}

/* a click on a link into the app is a move inside it, the crumb's the way back; a click on a keyed element is where a
   move leaves from */
export function useLinkClicks(): void {
  useEffect(() => {
    const click = (e: MouseEvent): void => {
      const t = e.target instanceof Element ? e.target : null;
      const k = t?.closest('[data-key]');
      if (k) frame().nav?.act(k);
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = t?.closest('a[href]');
      if (!(a instanceof HTMLAnchorElement) || a.target === '_blank') return;
      const address = addressOf(a.getAttribute('href'));
      if (address == null) return;
      e.preventDefault();
      if (a.classList.contains('crumb')) up(address);
      else go(address, { from: a });
    };
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, []);
}

/* the keys of the whole app: "/" and Cmd or Ctrl K open the finder, Esc closes it or goes one step up (a view's Esc
   first), 1 2 3 go to the three places; a view's keys (app/keys.ts) come before the app's, never while typing or
   while the finder is open */
const PLACES: Readonly<Record<string, string>> = { '1': '/', '2': '/learn', '3': '/rules' };
export function useAppKeys(): void {
  useEffect(() => {
    const keys = (e: KeyboardEvent): void => {
      const t = e.target instanceof Element ? e.target : null;
      if (e.key === 'Enter' || e.key === ' ') {
        const k = t?.closest('[data-key]');
        if (k) frame().nav?.act(k);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openFinder();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const typing = !!t?.matches('input,textarea,select,[contenteditable="true"]');
      const open = frame().finder.open;
      if (e.key === 'Escape') {
        if (open) closeFinder();
        else if (!typing) {
          const esc = keyFn('Escape');
          if (esc) esc(e);
          else back();
        }
        return;
      }
      if (typing || open) return;
      if (e.key === '/') {
        e.preventDefault();
        openFinder();
        return;
      }
      const fn = keyFn(e.key);
      if (fn) {
        if (fn(e) !== false) e.preventDefault();
        return;
      }
      const place = PLACES[e.key];
      if (place) go(place);
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, []);
}
