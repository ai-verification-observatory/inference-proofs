/* The card's hooks into its motion: what Card.tsx calls, each with one concern. The card holds a ref to its button and
   gives each hook what it draws; the hooks keep the card's record in the engine (./registry.ts) and run its moves. */
import { type RefObject, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { release } from '../../app/spring';
import { frame } from '../../app/store';
import type { Side, Size } from '../model';
import type { PartListener } from '../props';
import { listen, resized } from './pose';
import { attach, detach, type Flags, flagStore, motionOf } from './registry';
import { turned } from './turn';

type Button = RefObject<HTMLButtonElement | null>;

/* The card's record in the engine, from its first commit to its last, and the flags its moves set (read as a store:
   a change of them draws the card again, with its classes). While it is drawn it refuses a mouse click for a moment
   after it has landed (flight.ts guard). */
export function useMotion(ref: Button, size: Size, side: Side): Flags {
  const [store] = useState(flagStore);
  const flags = useSyncExternalStore(store.subscribe, store.get, store.get);
  /* the shape of the last commit: the record starts from it, and a change of it is a move */
  const laid = useRef({ size, side });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = attach(el, store, laid.current.size, laid.current.side);
    const refuse = (e: MouseEvent): void => {
      if (e.detail > 0 && performance.now() < m.refuseUntil) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    el.addEventListener('click', refuse, true);
    return () => {
      el.removeEventListener('click', refuse, true);
      /* taken off the page: the card's own moves stop (a flight is its caller's) */
      release(el, 'turn');
      release(el, 'ink');
      detach(m);
    };
  }, [ref, store]);
  /* another side: the card turns */
  useLayoutEffect(() => {
    const was = laid.current;
    laid.current = { ...was, side };
    const m = ref.current && motionOf(ref.current);
    if (m && was.side !== side) turned(m, side, frame().still);
  }, [ref, side]);
  /* another size (a card picked up from the table): the pose is laid again */
  useLayoutEffect(() => {
    const was = laid.current;
    laid.current = { ...was, size };
    const m = ref.current && motionOf(ref.current);
    if (m && was.size !== size) resized(m, size);
  }, [ref, size]);
  return flags;
}

/* a live card answers the pointer, and tells `onPart` the part under it */
export function useAnswer(ref: Button, live: boolean, onPart: PartListener | undefined): void {
  const tell = useEffectEvent((part: string | null, side: Side) => onPart?.(part, side));
  useLayoutEffect(() => {
    const m = ref.current && motionOf(ref.current);
    if (!m || !live) return;
    m.tell = (part, side) => tell(part, side);
    const stop = listen(m);
    return () => {
      stop();
      m.tell = null;
    };
  }, [ref, live]);
}
