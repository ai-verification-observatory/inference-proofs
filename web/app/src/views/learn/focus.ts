/* Where the focus goes in Learn: the focus helpers of the view, the one place it reads which control holds the focus
   and gives it back.

   A move to another screen of Learn can take away the control that held the focus (a tab of another chapter, a row
   of the card's other side): the focus then goes to the control that stands in its place, else to the current step's
   tab, else to the heading. */
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { scrollTo } from '../../app/motion';
import { arrive, SWAP } from '../../app/spring';
import { frame } from '../../app/store';

/* a control that holds the focus, by what it is; 'body' when nothing does */
export type FocusKey =
  | { k: 'body' }
  | { k: 'control'; selector: '.learn-pickb' | '.learn-turn' | '.learn-next' | '.learn-prev' | '.learn-why summary' }
  | { k: 'chapter' }
  | { k: 'row'; part: string }
  | { k: 'tab' };

const CONTROLS = ['.learn-pickb', '.learn-turn', '.learn-next', '.learn-prev', '.learn-why summary'] as const;

function keyOf(root: HTMLElement | null, a: Element | null): FocusKey | null {
  if (!a || a === document.body) return { k: 'body' };
  if (!root?.contains(a)) return null;
  for (const s of CONTROLS) if (a.closest(s)) return { k: 'control', selector: s };
  if (a.closest('.learn-chs')) return { k: 'chapter' };
  const row = a.closest<HTMLElement>('.learn-src');
  if (row) return { k: 'row', part: row.getAttribute('data-part') ?? '' };
  return { k: 'tab' };
}

function selectorOf(key: FocusKey): string | null {
  switch (key.k) {
    case 'body':
    case 'tab':
      return null;
    case 'control':
      return key.selector;
    case 'chapter':
      return '.learn-chs [aria-current]';
    case 'row':
      return `.learn-src[data-part="${CSS.escape(key.part)}"]`;
    default:
      return null;
  }
}

/* The control that held the focus last, kept as the focus moves (a control taken out of the page keeps its key: no
   event says it left), and a way to give the focus back after a move: to the same control, else the current tab,
   else the heading. Nothing is moved while a control of the page still holds the focus. */
export function useFocusKeeper(root: RefObject<HTMLElement | null>): (acted: boolean) => void {
  const key = useRef<FocusKey | null>(null);
  useEffect(() => {
    key.current = keyOf(root.current, document.activeElement);
    const into = (e: FocusEvent): void => {
      key.current = keyOf(root.current, e.target instanceof Element ? e.target : null);
    };
    /* the focus left for nowhere: the page's body, unless its control was taken out of the page (Chrome tells that
       too, as the control leaves; it is then gone once the move has been drawn) */
    const out = (e: FocusEvent): void => {
      const t = e.target;
      if (e.relatedTarget !== null || !(t instanceof Node)) return;
      queueMicrotask(() => {
        if (t.isConnected && document.activeElement === document.body) key.current = { k: 'body' };
      });
    };
    document.addEventListener('focusin', into);
    document.addEventListener('focusout', out);
    return () => {
      document.removeEventListener('focusin', into);
      document.removeEventListener('focusout', out);
    };
  }, [root]);
  return (acted: boolean): void => {
    const k = key.current;
    const a = document.activeElement;
    if (k == null || (a && a !== document.body && a.isConnected)) return;
    if (k.k === 'body' && !acted) return;
    const r = root.current;
    const sel = selectorOf(k);
    const n =
      (sel ? r?.querySelector<HTMLElement>(sel) : null) ??
      r?.querySelector<HTMLElement>('.learn-tab[aria-current]') ??
      r?.querySelector<HTMLElement>('.learn-head h1');
    n?.focus({ preventScroll: true });
  };
}

/* The hub, a step and an article are screens of one view: from another of them, the page starts at its top and the
   focus goes where the frame puts it on a new screen (the control marked data-autofocus, when in sight) */
export function useArrival(root: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const fr = frame();
    if (fr.how.kind === 'first' || !fr.from || !/^\/learn(\/|\?|$)/.test(fr.from)) return;
    if (fr.how.kind !== 'pop' && fr.how.y == null) window.scrollTo(0, 0);
    const auto = root.current?.querySelector<HTMLElement>('[data-autofocus]');
    const r = auto?.getBoundingClientRect();
    const f = auto && r && r.width > 0 && r.bottom > 0 && r.top < innerHeight ? auto : document.getElementById('stage');
    f?.focus({ preventScroll: true });
  }, [root]);
}

/* the one-column form (learn.css has the same query) */
const ONE_Q = '(max-width:1099px),(max-height:649px)';
export const oneColumn = (): boolean => typeof matchMedia !== 'undefined' && matchMedia(ONE_Q).matches;

/* the lowest edge of the page in sight: the fixed foot's top (Back and Next, the small card) in one column, else the
   window's */
export function floorOf(nav: HTMLElement | null, strip: HTMLElement | null): number {
  const foot = nav?.getBoundingClientRect();
  if (!oneColumn() || !foot?.height) return innerHeight;
  return Math.min(foot.top, !strip || strip.hidden ? foot.top : strip.getBoundingClientRect().top);
}

/* the prover field opened: its list scrolled to the current prover, which takes the focus when asked; the field
   brought up when its list would pass under the floor */
export function openList(box: HTMLElement, list: HTMLElement, cur: HTMLElement | null, focus: boolean, floor: number) {
  if (cur) {
    list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2);
    if (focus) cur.focus({ preventScroll: true });
  }
  if (list.getBoundingClientRect().bottom > floor - 8) scrollTo(box, true);
  arrive(list, { o: 0, y: -6 }, { feel: SWAP });
}

/* The section of an article being read: the last whose top has passed 40% of the window's height (-1 before the
   first), followed as the page scrolls; read again for another article (slug) */
export function useSpy(article: RefObject<HTMLElement | null>, slug: string): number {
  const [at, setAt] = useState(-1);
  useLayoutEffect(() => {
    if (!slug) return;
    const secs = [...(article.current?.querySelectorAll(':scope > section') ?? [])];
    const read = (): void => {
      let n = -1;
      secs.forEach((s, k) => {
        if (s.getBoundingClientRect().top < innerHeight * 0.4) n = k;
      });
      setAt(n);
    };
    addEventListener('scroll', read, { passive: true });
    read();
    return () => removeEventListener('scroll', read);
  }, [article, slug]);
  return at;
}

/* a section of an article brought in sight, its heading focused: the address stays the article's */
export function toSection(article: HTMLElement | null, n: number): void {
  const sec = article?.querySelectorAll(':scope > section')[n];
  if (!sec) return;
  scrollTo(sec, true);
  sec.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
}

/* the row of the last step that names a part takes the focus */
export function focusRow(root: HTMLElement | null, part: string): void {
  root?.querySelector<HTMLElement>(`.learn-src[data-part="${CSS.escape(part)}"]`)?.focus({ preventScroll: true });
}

/* the row of tabs brings the current tab to its middle where it scrolls (a phone) */
export function tabInSight(tabs: HTMLElement | null): void {
  const cur = tabs?.querySelector<HTMLElement>('[aria-current]');
  if (tabs && cur && tabs.scrollWidth > tabs.clientWidth)
    tabs.scrollLeft = cur.offsetLeft - (tabs.clientWidth - cur.offsetWidth) / 2;
}
