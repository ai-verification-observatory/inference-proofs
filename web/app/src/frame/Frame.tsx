/* The frame (js/core.js): the bar, the note line, the stage, the foot and the finder, and what the frame does by itself
   for every view: one thing of the bar lit, the document's title, the way back (the crumb, Esc), the keys of the whole
   app, the first focus on a new screen, the scroll position put back on Back, Forward and a reload, and the second
   click of a double click dropped when the first one has just changed the screen. */
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { key as keyOf } from '../app/addr';
import { keyFn } from '../app/keys';
import { startLayout } from '../app/layout';
import { stopScroll } from '../app/motion';
import {
  act,
  addressOf,
  attach,
  back,
  closeFinder,
  go,
  openFinder,
  shutFinder,
  sinceMove,
  takeSnapshot,
  up,
} from '../app/nav';
import { preloadDefs } from '../app/router';
import { warm } from '../app/spring';
import { frame, useFrame } from '../app/store';
import { words } from '../app/words';
import { Card, CardWorld, world } from '../card';
import { NAMES } from '../data/load';
import { preloadAll, VIEWS } from '../views/registry';
import { Bar, Finder } from './Bar';
import { preloadFinder, setFinderCard, setFinderClose, setFinderIndex } from './Finder';
import { Foot, NoteLine } from './Foot';
import { ownEntries } from './index';
import { type Leaf, useLeaf } from './meta';
import { landScreen } from './screens';

const root = getRouteApi('__root__');

export function Frame() {
  const { board, view, note } = root.useLoaderData();
  const router = useRouter();
  const leaf = useLeaf();
  const View = VIEWS[leaf.view];
  const stage = useRef<HTMLElement>(null);
  /* the world every card is printed in: the board, the view, the note, the site's words */
  const cards = useMemo(() => world({ ip: board.ip, view, note, words }), [board, view, note]);
  /* what the views add to the finder (each def's finder(), in the old app's order of views), read once it opens */
  setFinderIndex(async () => {
    const source = router.options.context.source;
    const [rules, provers, proverD, learnD, rulesD] = await Promise.all([
      source.get('rules'),
      import('../views/provers/def'),
      import('../views/prover/def'),
      import('../views/learn/def'),
      import('../views/rules/def'),
    ]);
    const d = { board, view, note };
    return [...provers.finder(d), ...proverD.finder(board), ...learnD.finder(d), ...rulesD.finder(d, rules)];
  });
  /* a row of cards in the finder: the mini card, which the finder's option holds */
  setFinderCard((e) => {
    if (e.card?.kind === 'prover') {
      const s = board.system(e.card.id);
      return s ? <Card kind="prover" data={s} size="mini" live={false} tabIndex={-1} /> : null;
    }
    if (e.card?.kind === 'model') {
      const r = board.rung(e.card.id);
      return r ? <Card kind="model" data={r} size="mini" live={false} tabIndex={-1} /> : null;
    }
    return null;
  });

  /* the frame's listeners, once */
  useEffect(() => {
    const detach = attach(router);
    /* the engine of the moves, every view and what each reads, the finder's list: read once the page is drawn, when the
       reader first stirs (the pointer, a key, a touch, the wheel) or 400 ms after, whichever comes first. They are in
       before a gesture needs them: a pointer press comes before its click, and the first move to another screen is
       drawn at once, a card flying from the frame it was clicked in. A move asked for before the engine is in holds
       its first frame until it lands (app/spring.ts). */
    const STIRS = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'] as const;
    let read = false;
    const ready = (): void => {
      if (read) return;
      read = true;
      clearTimeout(idle);
      for (const e of STIRS) removeEventListener(e, ready, true);
      void warm().catch(() => {});
      preloadFinder();
      preloadAll();
      const source = router.options.context.source;
      for (const n of NAMES) source.get(n).catch(() => {});
      preloadDefs();
    };
    const idle = window.setTimeout(ready, 400);
    for (const e of STIRS) addEventListener(e, ready, { capture: true, passive: true });
    const stopLayout = startLayout();
    setFinderClose(() => closeFinder());
    /* a second click never lands elsewhere */
    const dbl = (e: MouseEvent): void => {
      if (e.detail >= 2 && sinceMove() < 250) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    /* a click on a link into the app is a move inside it; the crumb is the way back */
    const click = (e: MouseEvent): void => {
      const t = e.target instanceof Element ? e.target : null;
      const k = t?.closest('[data-key]');
      if (k) act(k);
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = t?.closest('a[href]');
      if (!(a instanceof HTMLAnchorElement) || a.target === '_blank') return;
      const address = addressOf(a.getAttribute('href'));
      if (address == null) return;
      e.preventDefault();
      if (a.classList.contains('crumb')) up(address);
      else go(address, { from: a });
    };
    const keys = (e: KeyboardEvent): void => {
      const t = e.target instanceof Element ? e.target : null;
      if (e.key === 'Enter' || e.key === ' ') {
        const k = t?.closest('[data-key]');
        if (k) act(k);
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
        if (open) {
          closeFinder();
          return;
        }
        if (typing) return;
        const esc = keyFn('Escape');
        if (esc) {
          esc(e);
          return;
        }
        back();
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
      if (e.key === '1' || e.key === '2' || e.key === '3') go(['/', '/learn', '/rules'][Number(e.key) - 1] ?? '/');
    };
    document.addEventListener('click', dbl, true);
    document.addEventListener('click', click);
    document.addEventListener('keydown', keys);
    return () => {
      clearTimeout(idle);
      for (const e of STIRS) removeEventListener(e, ready, true);
      detach();
      stopLayout();
      document.removeEventListener('click', dbl, true);
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', keys);
    };
  }, [router]);

  /* a new screen: the title, the way back, the scroll position, the first focus; then the screen is no longer still */
  const was = useRef<Leaf | null>(null);
  useLayoutEffect(() => {
    const prev = was.current;
    was.current = leaf;
    /* the finder that asked for this screen goes with the screen it leaves */
    shutFinder();
    useFrame.setState({ meta: leaf.meta });
    document.title = `${leaf.meta.title ? `${leaf.meta.title}, ` : ''}Inference Proofs`;
    const how = frame().how;
    const mounted = !prev || prev.view !== leaf.view;
    if (prev && prev.key === leaf.key) return;
    if (!mounted) {
      /* the same view: it moves its own pieces */
      takeSnapshot();
      if (how.y != null) window.scrollTo(0, how.y);
    } else {
      /* a scroll the view left was making ends there: this one puts its own */
      stopScroll();
      window.scrollTo(0, how.y ?? 0);
      /* what kept its key takes the journey from the screen left, then the keys start where the eye is. Both once the
         view has laid itself out for this window (a view that measures draws again in the same task, after this
         effect: js/core.js mounted the view, measured, before it landed) */
      const snap = prev ? takeSnapshot() : null;
      queueMicrotask(() => {
        if (snap && stage.current) landScreen(snap, stage.current, true);
        if (prev && !how.first) {
          const s = stage.current;
          const seen = (n: Element | null): n is HTMLElement => {
            if (!(n instanceof HTMLElement)) return false;
            const r = n.getBoundingClientRect();
            return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
          };
          /* the card that has just flown home from its page; else the view's own choice when it is in sight; else the
             stage */
          const from = prev.view === 'prover' ? prev.path.split('/')[2] : undefined;
          const home =
            from && leaf.view !== 'prover'
              ? ([...(s?.querySelectorAll<HTMLElement>('[data-key]') ?? [])].find(
                  (n) => n.dataset.key === keyOf('card', from) && n.tabIndex >= 0 && n.getClientRects().length > 0,
                ) ?? null)
              : null;
          const auto = s?.querySelector('[data-autofocus]') ?? null;
          const f = seen(home) ? home : seen(auto) ? auto : s;
          f?.focus({ preventScroll: true });
        }
      });
    }
    const t = requestAnimationFrame(() => useFrame.setState({ still: false, how: { ...frame().how, first: false } }));
    return () => cancelAnimationFrame(t);
  }, [leaf]);

  return (
    <CardWorld value={cards}>
      <a
        className="skip"
        href="#stage"
        onClick={(e) => {
          e.preventDefault();
          stage.current?.focus();
        }}
      >
        To the page
      </a>
      <Bar note={note} place={leaf.meta.place} />
      <NoteLine note={note} />
      <main className={`stage view-${leaf.view}`} id="stage" tabIndex={-1} ref={stage}>
        <View key={leaf.view} />
      </main>
      <Foot ip={board.ip} view={view} note={note} />
      <Finder own={ownEntries(board)} />
    </CardWorld>
  );
}
