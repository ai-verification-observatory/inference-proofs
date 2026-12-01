/* Owned time: every delay of the app has one owner that cancels it. A Timer runs one callback at a time: start() cancels
   the one asked before, cancel() stops it, and an owner that goes away cancels it (useTimeout and useNextFrame do so on
   unmount). No component calls setTimeout, setInterval or requestAnimationFrame itself.

     const later = useTimeout();
     later.start(() => setMark(id), 110);   // a second start within 110 ms runs only the second callback

   Import from 'lib/time': the path is stable. */
import { useEffect, useState } from 'react';

export type Timer = {
  /* runs fn once after ms (a timeout) or at the next frame (a frame timer), in place of the one asked before */
  start(fn: () => void, ms?: number): void;
  /* stops the callback asked for, if it has not run */
  cancel(): void;
  /* true while a callback is asked for and has not run */
  readonly pending: boolean;
};

type Clock = { set(fn: () => void, ms: number): number; clear(id: number): void };

const TIMEOUT: Clock = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (id) => window.clearTimeout(id),
};
const FRAME: Clock = {
  set: (fn) => requestAnimationFrame(fn),
  clear: (id) => cancelAnimationFrame(id),
};

function timer(clock: Clock): Timer {
  let id: number | null = null;
  return {
    start(fn, ms = 0) {
      if (id !== null) clock.clear(id);
      id = clock.set(() => {
        id = null;
        fn();
      }, ms);
    },
    cancel() {
      if (id !== null) clock.clear(id);
      id = null;
    },
    get pending() {
      return id !== null;
    },
  };
}

/* a timeout for an owner outside React (the frame's navigation): it cancels it when it goes away */
export const timeout = (): Timer => timer(TIMEOUT);
/* a frame timer for an owner outside React */
export const nextFrame = (): Timer => timer(FRAME);

function useTimer(make: () => Timer): Timer {
  const [t] = useState(make);
  useEffect(() => () => t.cancel(), [t]);
  return t;
}

/* a timeout owned by the component: cancelled on unmount and by the next start() */
export const useTimeout = (): Timer => useTimer(timeout);
/* a callback at the next frame, owned by the component: cancelled on unmount and by the next start() */
export const useNextFrame = (): Timer => useTimer(nextFrame);
