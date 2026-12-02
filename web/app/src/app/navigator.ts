/* The frame's navigation: one Navigator for the page in a browser, made by entry-client.tsx with the router it drives
   and held by the store for app/nav.ts. It owns what the frame does with the history, and its three listeners (Back
   and Forward, the scroll position kept, the page hidden), removed by dispose().

   History: a move to another screen is one step (a push); a change on the same screen is none (a replace). Every entry
   knows the address it was pushed from (prev): up(address) is one step back when that is where the reader came from
   (the paths are compared, not the queries), else a push to the address. So Back never draws again what was closed.
   Each entry keeps the scroll position it was left at (y), put back on Back, Forward and a reload. While the finder is
   open it holds one step of its own, at the address shown: Back closes it and leads nowhere else. */
import { type ScreenSnap, snapshotScreen } from '../frame/screens';
import { timeout } from '../lib/time';
import { canonical, parse } from './addr';
import { addressOf } from './base';
import { entryState, prev, pushFinderStep, saveScroll, stateOf } from './entry';
import type { AppRouter } from './router';
import { frame, useFrame } from './store';
import { metaOf } from './views';

/* what the frame is doing with the history */
type Doing =
  | { readonly kind: 'rest' }
  /* an address was asked for (a link, Back, Forward): the screen left is noted; the frame lands it on the new one */
  | { readonly kind: 'moving'; readonly snap: ScreenSnap }
  /* up() stepped back to the entry it was pushed from: should Back land on another screen (the history was not as
     the entry said), the reader is taken to href */
  | { readonly kind: 'stepping-up'; readonly key: string; readonly href: string; readonly at: number };

/* the finder's step of the history: none, or the finder open, with where the page and the focus were (put back when
   it closes) and whether a step of the history is its own (held: false when the browser refused the push) */
type FinderStep =
  | { readonly kind: 'none' }
  | { readonly kind: 'open'; readonly y: number; readonly focus: Element | null; readonly held: boolean };

export type GoOptions = { replace?: boolean; from?: Element | null; force?: boolean };
export type CloseOptions = { silent?: boolean; keepFocus?: boolean; popped?: boolean };

const REST: Doing = { kind: 'rest' };
const NO_STEP: FinderStep = { kind: 'none' };

/* the address the browser shows, read from location (the router may not have read it yet) */
const shownNow = (): string => addressOf(location.pathname + location.search) ?? '/';

export class Navigator {
  readonly #router: AppRouter;
  #doing: Doing = REST;
  #finder: FinderStep = NO_STEP;
  #depth: number;
  /* steps of the history the frame takes back itself (the finder giving its step back): nothing moves */
  #selfPops = 0;
  /* when the screen last changed: the frame drops the second click of a double click within 250 ms of it */
  #movedAt = -1e4;
  /* the element the reader acted on, and when: a move leaves from it */
  #acted: { readonly el: Element; readonly at: number } | null = null;
  /* the finder closed by a move it asked for: put away with the new screen (shutFinder), or after a second */
  readonly #shut = timeout();
  /* the scroll position kept once the page has stopped scrolling for 140 ms */
  readonly #keep = timeout();

  /* The router is made once Back and Forward are heard: the window calls its popstate listeners in the order they
     were added, and the frame must be told of a step before the router, which may draw the entry at once, hears it. */
  constructor(makeRouter: () => AppRouter) {
    history.scrollRestoration = 'manual';
    this.#depth = entryState()?.d ?? 0;
    addEventListener('popstate', this.#pop);
    addEventListener('scroll', this.#scroll, { passive: true });
    addEventListener('pagehide', saveScroll);
    this.#router = makeRouter();
  }

  get router(): AppRouter {
    return this.#router;
  }

  dispose(): void {
    removeEventListener('popstate', this.#pop);
    removeEventListener('scroll', this.#scroll);
    removeEventListener('pagehide', saveScroll);
    this.#shut.cancel();
    this.#keep.cancel();
  }

  /* the address shown */
  here(): string {
    const l = this.#router.state.location;
    return canonical(l.pathname + l.searchStr);
  }

  act(el: Element | null): void {
    this.#acted = el ? { el, at: Date.now() } : null;
  }
  /* the element the reader acted on in the last 1.2 s */
  actedOn(): Element | null {
    const a = this.#acted;
    return a && Date.now() - a.at < 1200 ? a.el : null;
  }
  /* ms from the last change of screen to `at` (a time on performance.now()'s clock, such as an event's timeStamp) */
  sinceMove(at: number): number {
    return at - this.#movedAt;
  }

  go(address: string, o: GoOptions = {}): void {
    if (o.from) this.act(o.from);
    const want = canonical(address);
    /* a result picked in the finder: the finder's step of the history becomes the new address */
    const onStep = this.#leaveFinder();
    if (this.#doing.kind === 'stepping-up') this.#doing = REST;
    const from = this.here();
    if (want === from && !o.force) {
      this.shutFinder();
      if (onStep) this.#dropFinderStep();
      /* a link to the address already shown: the view brings its item back in sight */
      if (!o.replace) useFrame.setState((s) => ({ same: s.same + 1 }));
      return;
    }
    const s = entryState();
    this.#doing = { kind: 'moving', snap: snapshotScreen(this.actedOn()) };
    useFrame.setState({ how: { kind: 'move', y: null }, still: false, from });
    if (onStep) {
      this.#movedAt = performance.now();
      this.#navigate(want, true, { d: ++this.#depth, prev: from });
    } else if (o.replace) {
      this.#navigate(want, true, {
        ...(s?.prev ? { prev: s.prev } : {}),
        ...(s?.y != null ? { y: s.y } : {}),
        d: s?.d ?? this.#depth,
      });
    } else {
      saveScroll();
      this.#movedAt = performance.now();
      this.#navigate(want, false, { d: ++this.#depth, prev: from });
    }
  }

  /* close what a push opened: one step back when the entry before is the address, else a move to it */
  up(address: string): void {
    const want = parse(address);
    const was = prev();
    if (was && parse(was).key === want.key) {
      this.#doing = { kind: 'stepping-up', key: want.key, href: canonical(address), at: performance.now() };
      history.back();
    } else this.go(canonical(address));
  }

  /* one step up, as Esc does: the view's way back, else Provers */
  back(): void {
    const leaf = this.#router.state.matches.at(-1);
    const u = metaOf(leaf?.loaderData).up;
    if (u) this.up(u);
    else if (parse(this.here()).key !== '') this.up('/');
  }

  /* the screen left, noted when the move to the screen drawn was asked for: given once */
  arrived(): ScreenSnap | null {
    const d = this.#doing;
    if (d.kind !== 'moving') return null;
    this.#doing = REST;
    return d.snap;
  }

  openFinder(text?: string): void {
    if (!frame().finder.open) {
      const focus = document.activeElement;
      const y = scrollY;
      saveScroll();
      this.#finder = { kind: 'open', y, focus, held: pushFinderStep(this.#depth) };
    }
    /* what is typed changes: the best match is in hand again */
    useFrame.setState(({ finder: f }) => ({
      finder: f.open && text === undefined ? f : { open: true, text: text ?? '', active: null },
    }));
  }

  /* o.silent: the focus is not given back. o.keepFocus: the focus stays where it is. o.popped: Back has already taken
     the finder's step. */
  closeFinder(o: CloseOptions = {}): void {
    if (!frame().finder.open) return;
    useFrame.setState({ finder: { open: false } });
    const step = this.#finder;
    this.#finder = NO_STEP;
    const at = document.activeElement;
    if (at instanceof HTMLElement && at.closest('.find') && !o.keepFocus) {
      at.blur();
      const back = step.kind === 'open' ? step.focus : null;
      if (!o.silent && back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    }
    if (step.kind === 'open') {
      if (Math.abs(scrollY - step.y) > 1) window.scrollTo(0, step.y);
      if (step.held && !o.popped) this.#dropFinderStep();
    }
  }

  /* the finder closed by a move it asked for, put away now, with the new screen */
  shutFinder(): void {
    if (!this.#shut.pending) return;
    this.#shut.cancel();
    this.#putAway();
  }

  /* A move asked for while the finder is open: it stays on screen until the new screen is drawn (the frame calls
     shutFinder then), so no frame shows the page behind it. True when a step of the history was the finder's. */
  #leaveFinder(): boolean {
    if (!frame().finder.open) return false;
    this.#shut.start(() => this.#putAway(), 1000);
    const step = this.#finder;
    this.#finder = NO_STEP;
    return step.kind === 'open' && step.held;
  }

  #putAway(): void {
    if (!frame().finder.open) return;
    useFrame.setState({ finder: { open: false } });
    const at = document.activeElement;
    if (at instanceof HTMLElement && at.closest('.find')) at.blur();
  }

  #dropFinderStep(): void {
    this.#selfPops++;
    history.back();
  }

  #navigate(href: string, replace: boolean, state: { prev?: string; y?: number; d: number }): void {
    void this.#router.navigate({ href, replace, resetScroll: false, state });
  }

  /* Back and Forward: the frame is told before the router draws the entry */
  readonly #pop = (e: PopStateEvent): void => {
    if (this.#selfPops > 0) {
      this.#selfPops--;
      return;
    }
    const es = stateOf(e.state);
    /* Forward onto the step the finder held (always the last of the history): there is nothing there */
    if (es?.finder && !frame().finder.open) {
      this.#dropFinderStep();
      return;
    }
    this.#movedAt = performance.now();
    if (frame().finder.open) this.closeFinder({ silent: true, popped: true });
    const d = this.#doing;
    if (d.kind === 'stepping-up' && performance.now() - d.at < 1000 && parse(shownNow()).key !== d.key) {
      this.#doing = REST;
      queueMicrotask(() => this.go(d.href));
      return;
    }
    const from = this.here();
    this.#doing = { kind: 'moving', snap: snapshotScreen(this.actedOn()) };
    useFrame.setState({ how: { kind: 'pop', y: es?.y ?? null }, still: true, from });
  };

  readonly #scroll = (): void => {
    this.#keep.start(saveScroll, 140);
  };
}
