/* Where the rules bring the reader: the elements of the view the moves read, the part of the page an address names
   brought under the sticky band, the focus put on it, the links a click or a key is on, the reader's own gestures.
   The view's components call these and read no layout themselves. */
import { createRef, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { scrollTo } from '../../app/motion';
import { actedOn } from '../../app/nav';

export type Refs = {
  root: RefObject<HTMLDivElement | null>;
  band: RefObject<HTMLDivElement | null>;
  row: RefObject<HTMLDivElement | null>;
  nav: RefObject<HTMLElement | null>;
  line: RefObject<HTMLElement | null>;
  main: RefObject<HTMLDivElement | null>;
};

/* a listener of an element of the view, for the events of what it holds (the links of the site's text) */
export function useOn<K extends 'click' | 'keydown'>(
  ref: RefObject<HTMLElement | null>,
  type: K,
  fn: (e: HTMLElementEventMap[K]) => void,
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener(type, fn);
    return () => el.removeEventListener(type, fn);
  }, [ref, type, fn]);
}

/* the view's elements the moves read, made once */
export function useRefs(): Refs {
  return useState(
    (): Refs => ({
      root: createRef(),
      band: createRef(),
      row: createRef(),
      nav: createRef(),
      line: createRef(),
      main: createRef(),
    }),
  )[0];
}

/* what the address names in the page: a rule or a part, a term of the glossary, a letter of it */
export type Spot = { t: 'item'; id: string } | { t: 'term'; id: string } | { t: 'letter'; letter: string } | null;

export const one = (s: string, r: ParentNode | null | undefined): HTMLElement | null => {
  const n = r?.querySelector(s);
  return n instanceof HTMLElement ? n : null;
};
export const all = (s: string, r: ParentNode | null | undefined): HTMLElement[] =>
  r ? [...r.querySelectorAll<HTMLElement>(s)] : [];
export const itemNode = (main: ParentNode | null, id: string | null): HTMLElement | null =>
  id ? one(`.rules-item[data-item="${CSS.escape(id)}"]`, main) : null;

/* ---------------- where a part of the page is brought to ---------------- */
/* the y under the sticky line (--stick) and the row of chapters */
function topOf(r: Refs): number {
  const b = r.band.current;
  const stick = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stick'));
  const d = b ? getComputedStyle(b).display : 'none';
  let band = 0;
  if (d === 'contents') band = r.row.current?.offsetHeight ?? 0;
  else if (d !== 'none') band = b?.offsetHeight ?? 0;
  return (Number.isNaN(stick) ? 0 : stick) + band + 12;
}
/* always: one screen for one address. Otherwise only when the part is out of sight or low in the window */
export function show(r: Refs, node: Element | null, smooth: boolean, always: boolean): void {
  if (!node) return;
  const top = topOf(r);
  const y = node.getBoundingClientRect().top;
  if (always || y < top - 2 || y > innerHeight * 0.62) scrollTo(Math.max(0, scrollY + y - top), smooth);
}
/* the part the address names: brought under the band (unless `only`), and the keys start from it */
export function place(r: Refs, at: Spot, smooth: boolean, only: boolean): void {
  const main = r.main.current;
  if (!main || !at) return;
  if (at.t === 'letter') {
    const node = one(`#rules-l-${CSS.escape(at.letter)}`, main);
    if (!node || only) return;
    scrollTo(Math.max(0, scrollY + node.getBoundingClientRect().top - topOf(r) + 4), smooth);
    const f = actedOn() && node.nextElementSibling ? one('a', node.nextElementSibling) : null;
    f?.focus({ preventScroll: true });
    return;
  }
  const node = at.t === 'term' ? one(`#rules-t-${CSS.escape(at.id)}`, main) : itemNode(main, at.id);
  if (!node) return;
  if (!only) show(r, node, smooth, true);
  const f = document.activeElement;
  if (f && (f.id === 'stage' || (f.tagName === 'H1' && main.contains(f))))
    (one('.rules-tg', node) ?? one('a[href], button', node))?.focus({ preventScroll: true });
}
/* the term opened in place is in sight */
export function seeDef(r: Refs): void {
  const d = one('.rules-def', r.main.current);
  if (d) scrollTo(d, false, { block: 'nearest' });
}
export function focusHead(r: Refs): void {
  one('h1', r.main.current)?.focus({ preventScroll: true });
}
/* the rule the address names, asked again: brought back in sight */
export function showItem(r: Refs, id: string): void {
  show(r, itemNode(r.main.current, id), true, true);
}

/* ---------------- the reader's own gestures ---------------- */
/* the arrows walk the names of a list */
export function walk(r: Refs, from: EventTarget | null, down: boolean): boolean {
  const tg = from instanceof Element ? from.closest<HTMLElement>('.rules-nm a') : null;
  if (!tg) return false;
  const list = all('.rules-nm h2 a', r.main.current);
  const n = list[list.indexOf(tg) + (down ? 1 : -1)];
  n?.focus();
  return !!n;
}

/* ---------------- a term opened in place ---------------- */
/* the term a click inside `within` is on, and the text it stands in (its slot) */
export function termAt(target: EventTarget | null, within: Element | null): { id: string; slot: string } | null {
  const el = target instanceof Element ? target.closest<HTMLElement>('a.term[data-term]') : null;
  if (!el || !within?.contains(el)) return null;
  const slot = el?.closest<HTMLElement>('[data-slot]')?.getAttribute('data-slot');
  return slot ? { id: el.getAttribute('data-term') ?? '', slot } : null;
}
/* a link a click is on, that leads inside the app in this tab and is not the way back */
export function linkAt(target: EventTarget | null): HTMLAnchorElement | null {
  const a = target instanceof Element ? target.closest('a[href]') : null;
  return a instanceof HTMLAnchorElement && a.target !== '_blank' && !a.classList.contains('crumb') ? a : null;
}
const termIn = (root: ParentNode | null, slot: string, term: string): HTMLElement | null =>
  one(`[data-slot="${CSS.escape(slot)}"] a.term[data-term="${CSS.escape(term)}"]`, root);
/* the link a definition opened from says it is open while it is */
export function expand(root: ParentNode | null, slot: string, term: string, open: boolean): void {
  termIn(root, slot, term)?.setAttribute('aria-expanded', open ? 'true' : 'false');
}
export function focusTerm(root: ParentNode | null, slot: string, term: string): void {
  termIn(root, slot, term)?.focus({ preventScroll: true });
}

/* true once the reader has wheeled, touched, pressed a key or a pointer since `reset` (a placing the address asked for
   is not done again then) */
export function useTouched(): { touched(): boolean; reset(): void } {
  const t = useRef(false);
  useEffect(() => {
    const on = (): void => {
      t.current = true;
    };
    const TOUCH = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    for (const e of TOUCH) addEventListener(e, on, { capture: true, passive: true });
    return () => {
      for (const e of TOUCH) removeEventListener(e, on, true);
    };
  }, []);
  return useMemo(
    () => ({
      touched: () => t.current,
      reset: () => {
        t.current = false;
      },
    }),
    [],
  );
}
