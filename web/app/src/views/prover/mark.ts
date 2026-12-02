/* The card and the page are the same thing: pointing at a part of the page marks it on the card (the card's brackets).
   A mark is the reader's: only a pointer that really moved arms it, a focus the keyboard gave shows it, and the page
   moving under a pointer at rest never does. The mark follows the pointer after a short wait (110 ms on a part, 60 ms
   off it), on one owned timer; a scroll lets it go. */
import { type FocusEvent, type PointerEvent, type RefObject, useCallback, useState } from 'react';
import { useTimeout } from '../../lib/time';
import { byKeyboard, partAt, usePointerMoved, useScrolled } from './pointing';

export type MarkHandlers = {
  onPointerOver: (e: PointerEvent) => void;
  onPointerLeave: () => void;
  onFocus: (e: FocusEvent) => void;
  onBlur: () => void;
};
export function useMark(sheet: RefObject<HTMLElement | null>): {
  mark: string | null;
  letGo: () => void;
  on: MarkHandlers;
} {
  const [mark, setMark] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const wait = useTimeout();
  const point = useCallback(
    (target: EventTarget | null): void => {
      const part = partAt(target, sheet.current);
      wait.start(() => setMark(part), part ? 110 : 60);
    },
    [wait, sheet],
  );
  const off = useCallback((): void => {
    wait.cancel();
    setMark(null);
  }, [wait]);
  const letGo = useCallback((): void => {
    setArmed(false);
    off();
  }, [off]);
  usePointerMoved(sheet, (target) => {
    if (armed) return;
    setArmed(true);
    point(target);
  });
  useScrolled(() => {
    if (armed || mark) letGo();
  });
  return {
    mark,
    letGo,
    on: {
      onPointerOver: (e) => {
        if (armed) point(e.target);
      },
      onPointerLeave: off,
      onFocus: (e) => {
        if (byKeyboard(e.target)) point(e.target);
      },
      onBlur: off,
    },
  };
}
