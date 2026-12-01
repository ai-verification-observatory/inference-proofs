/* Stand-ins for three shared pieces of the core that this branch is not based on yet: frame/Html.tsx (<Html>, the one
   element written with raw markup), lib/safe-html.ts (SafeHtml) and lib/time.ts (useTimeout, useNextFrame). Same
   names, same API. Once they are merged, this file goes: import Html from '../../frame/Html', SafeHtml from
   '../../lib/safe-html', useTimeout and useNextFrame from '../../lib/time' instead, and bits.tsx takes retireHtml's
   SafeHtml as it is (no `safe`). */
import { type ComponentPropsWithRef, createElement, useEffect, useState } from 'react';

/* ---------------- lib/safe-html.ts ---------------- */
declare const brand: unique symbol;
export type SafeHtml = string & { readonly [brand]: 'SafeHtml' };
/* the one place a string becomes SafeHtml in this stand-in: markup retireHtml (app/words.ts) has retired */
const retired = (h: string): h is SafeHtml => typeof h === 'string';
export function safe(h: string): SafeHtml {
  if (retired(h)) return h;
  throw new Error('markup that is not a string');
}

/* ---------------- frame/Html.tsx ---------------- */
type Tag = 'article' | 'dd' | 'div' | 'figure' | 'li' | 'p' | 'span' | 'td';
export type HtmlProps<T extends Tag> = Omit<ComponentPropsWithRef<T>, 'children' | 'dangerouslySetInnerHTML'> & {
  as: T;
  html: SafeHtml;
};
export function Html<T extends Tag>({ as, html, ...rest }: HtmlProps<T>) {
  return createElement(as, { ...rest, dangerouslySetInnerHTML: { __html: html } });
}

/* ---------------- lib/time.ts ---------------- */
export type Timer = {
  /* runs fn once after ms, in place of the one asked before */
  start(fn: () => void, ms?: number): void;
  /* stops the callback asked for, if it has not run */
  cancel(): void;
  readonly pending: boolean;
};
type Clock = { set(fn: () => void, ms: number): number; clear(id: number): void };
const TIMEOUT: Clock = { set: (fn, ms) => window.setTimeout(fn, ms), clear: (id) => window.clearTimeout(id) };
const FRAME: Clock = { set: (fn) => requestAnimationFrame(fn), clear: (id) => cancelAnimationFrame(id) };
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
function useTimer(clock: Clock): Timer {
  const [t] = useState(() => timer(clock));
  useEffect(() => () => t.cancel(), [t]);
  return t;
}
/* a timeout owned by the component: cancelled on unmount and by the next start() */
export const useTimeout = (): Timer => useTimer(TIMEOUT);
/* a callback at the next frame, owned by the component: cancelled on unmount and by the next start() */
export const useNextFrame = (): Timer => useTimer(FRAME);
