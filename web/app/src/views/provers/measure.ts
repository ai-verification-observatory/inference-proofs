/* The Provers views' measurements: what the CSS laid out, read back for what the views do differently by it (the cards
   a row of the table holds, the form side by side is in, the plots' geometry, the size of each name on a plot). Read
   once drawn and again when the window changes size or the faces land (app/layout.ts). */
import { type RefObject, useLayoutEffect, useState } from 'react';
import { useLayout } from '../../app/layout';
import { is } from '../../lib/media';
import { perRow } from './model';
import type { Sizes } from './place';
import type { FrameInput } from './plots';

/* a custom property the CSS computes, as a number of px */
const cssPx = (el: Element, name: string): number => Number.parseFloat(getComputedStyle(el).getPropertyValue(name));

/* an element the CSS displays (one form of two drawn) */
export const displayed = (el: Element | null | undefined): boolean => !!el && el.getClientRects().length > 0;

/* a pointer's place in an element, from its top left corner */
export function pointIn(el: Element, e: { clientX: number; clientY: number }): { x: number; y: number } {
  const b = el.getBoundingClientRect();
  return { x: e.clientX - b.left, y: e.clientY - b.top };
}

/* a value read from an element once it is drawn and at each layout pass, kept while it reads the same */
function useRead<T>(
  ref: RefObject<Element | null>,
  first: T,
  read: (el: Element) => T,
  same: (a: T, b: T) => boolean,
): T {
  const [v, setV] = useState<T>(first);
  const update = (): void => {
    const el = ref.current;
    if (!el) return;
    const n = read(el);
    setV((o) => (same(o, n) ? o : n));
  };
  useLayoutEffect(update);
  useLayout(update);
  return v;
}

/* ---------- the home: the width of a card on the table and the cards a row holds (provers.css --provers-cw, -per) ---------- */
export type Table = { cw: number; per: number };
/* until it is read: a window of 1440 px (the page column 1344 px, a card 296 px) */
const TABLE: Table = { cw: 296, per: perRow(1344, 296) };
export const useTable = (ref: RefObject<Element | null>): Table =>
  useRead(
    ref,
    TABLE,
    (t) => {
      const cw = cssPx(t, '--provers-cw') || TABLE.cw;
      return { cw, per: cssPx(t, '--provers-per') || perRow(t.clientWidth, cw) };
    },
    (a, b) => a.cw === b.cw && a.per === b.per,
  );

/* ---------- side by side: the small cards over the ledger (provers.css --provers-narrow), else the two in hand ---------- */
export const useNarrow = (ref: RefObject<Element | null>): boolean =>
  useRead(
    ref,
    false,
    (el) => cssPx(el, '--provers-narrow') > 0,
    (a, b) => a === b,
  );

/* ---------- on two axes: the plots' geometry and each name's size ---------- */
export function planeInput(pl: HTMLElement): FrameInput {
  const px = (sel: string, get: (e: HTMLElement) => number): number[] =>
    [...pl.querySelectorAll<HTMLElement>(sel)].map(get);
  return {
    phone: is('phone'),
    plane: pl.clientWidth,
    innerHeight,
    label: Math.max(0, ...px('.provers-yax span', (x) => x.offsetWidth)),
    W: px('.provers-plot', (x) => x.clientWidth),
    rem: (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16,
  };
}
export function tagSizes(pl: HTMLElement): Sizes {
  const out: Record<string, { w: number; h: number }> = {};
  for (const mk of pl.querySelectorAll<HTMLElement>('.provers-mk')) {
    const tag = mk.querySelector<HTMLElement>(':scope > .provers-tag');
    const id = mk.getAttribute('data-id');
    if (tag && id) out[id] = { w: tag.offsetWidth, h: tag.offsetHeight };
  }
  return out;
}

/* a group's list opens above its mark when the mark stands low in the window (py: the mark from its plot's top) */
export function lowInWindow(el: Element | null, py: number): boolean {
  const plot = el?.closest('.provers-plot');
  return !!plot && plot.getBoundingClientRect().top + py > innerHeight * 0.56;
}

/* ---------- a picker's list: the shift that keeps it between the two gutters of the page (never past the left one) ---------- */
export function pickerShift(list: Element): number {
  const b = list.getBoundingClientRect();
  const g = is('phone') ? 16 : 48;
  let dx = 0;
  if (b.right > innerWidth - g) dx = innerWidth - g - b.right;
  if (b.left + dx < g) dx = g - b.left;
  return dx;
}
