/* The lines the layout changes at (base.css has the same queries), read when asked: they follow the window.
   is('phone') replaces every innerWidth <= 760 test. On the server every line answers false. */
const LINES = {
  phone: '(max-width:760px)',
  compact: '(max-width:1099px)',
  short: '(max-height:560px)',
  hover: '(hover:hover)',
  reduced: '(prefers-reduced-motion: reduce)',
} as const;
export type Line = keyof typeof LINES;

const lists = new Map<Line, MediaQueryList>();
export function is(name: Line): boolean {
  if (typeof matchMedia === 'undefined') return false;
  let l = lists.get(name);
  if (!l) {
    l = matchMedia(LINES[name]);
    lists.set(name, l);
  }
  return l.matches;
}

/* motion stays quiet */
export const reduced = (): boolean => is('reduced');
