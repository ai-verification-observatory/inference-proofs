/* The card and the page point at each other (with dom.ts, the only modules of the prover page that read the DOM): the
   part of the card a pointer or the keyboard's focus is on in the sheet, the part a click on the card lands on and
   where it is drawn on the page, a pointer that really moved, a scroll. */
import { type RefObject, useEffect, useEffectEvent } from 'react';
import type { Section } from './def';
import { secOf } from './dom';

type El = RefObject<HTMLElement | null>;

/* the part of the card a pointer or the focus is on, in the sheet: a row, a figure, a block, not a whole section */
export function partAt(target: EventTarget | null, sheet: HTMLElement | null): string | null {
  const n = target instanceof Element ? target.closest<HTMLElement>('[data-part]:not(.prover-sec)') : null;
  return n && sheet?.contains(n) ? (n.dataset['part'] ?? null) : null;
}
/* a part the card leads to: the first one drawn on the page, and the section it is (or is in) */
export function partOn(
  sheet: HTMLElement,
  part: string,
): { el: HTMLElement; section: Section | null; whole: boolean } | null {
  const el = [...sheet.querySelectorAll<HTMLElement>(`[data-part="${part}"]`)].find(
    (n) => n.offsetParent !== null && !n.closest('[hidden]'),
  );
  if (!el) return null;
  const sec = el.closest<HTMLElement>('.prover-sec');
  return { el, section: sec ? secOf(sec) : null, whole: sec === el };
}
/* the part of the card a click on it lands on (none for plain stock, or a click from the keyboard) */
export function partClicked(e: { detail: number; target: EventTarget | null; currentTarget: Element }): string | null {
  const n = e.detail && e.target instanceof Element ? e.target.closest<HTMLElement>('[data-part]') : null;
  return n && e.currentTarget.contains(n) ? (n.dataset['part'] ?? null) : null;
}
/* a focus the keyboard gave (a mark is shown for it, not for a click) */
export const byKeyboard = (target: EventTarget | null): boolean =>
  target instanceof Element && target.matches(':focus-visible');
/* a pointer that really moved: a scroll fires pointerover on what arrives under a pointer at rest */
export function usePointerMoved(sheet: El, onMove: (target: EventTarget | null) => void): void {
  const heard = useEffectEvent(onMove);
  useEffect(() => {
    let x = -1;
    let y = -1;
    const move = (e: PointerEvent): void => {
      if (e.clientX === x && e.clientY === y) return;
      x = e.clientX;
      y = e.clientY;
      if (e.target instanceof Node && sheet.current?.contains(e.target)) heard(e.target);
    };
    addEventListener('pointermove', move, { passive: true });
    return () => removeEventListener('pointermove', move);
  }, [sheet]);
}
/* the page scrolled, by anyone */
export function useScrolled(onScroll: () => void): void {
  const heard = useEffectEvent(onScroll);
  useEffect(() => {
    const f = (): void => heard();
    addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
}
