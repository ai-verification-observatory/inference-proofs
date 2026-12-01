/* The lines the layout changes at (base.css has the same queries), read when asked: they follow the window.
   On the server every line answers false. */
export type Line = 'phone' | 'compact' | 'short' | 'hover' | 'reduced';
const LINES: Readonly<Record<Line, string>> = {
  phone: '(max-width:760px)',
  compact: '(max-width:1099px)',
  short: '(max-height:560px)',
  hover: '(hover:hover)',
  reduced: '(prefers-reduced-motion: reduce)',
};

export const is = (name: Line): boolean => typeof matchMedia !== 'undefined' && matchMedia(LINES[name]).matches;

/* motion stays quiet */
export const reduced = (): boolean => is('reduced');
