/* The way a reader moves, as views call it: go(address), up(address), back(), here(), prev(), and the finder's open
   and close. Each asks the frame's Navigator (app/navigator.ts, which states the history rules); before the frame is
   mounted, and on the server, there is none and a move does nothing.

   Addresses are paths under the base with their query ('/p/flashprove/cost'); url(address) is the href of a link. */
import type { CloseOptions, GoOptions } from './navigator';
import { frame } from './store';

export { addressOf, url } from './base';
export { prev } from './entry';
export type { GoOptions };

export const go = (address: string, o: GoOptions = {}): void => frame().nav?.go(address, o);
export const up = (address: string): void => frame().nav?.up(address);
export const back = (): void => frame().nav?.back();
/* the address shown, as the frame writes it */
export const here = (): string => frame().nav?.here() ?? '/';
/* the element the reader acted on in the last 1.2 s, or null: a move leaves from it */
export const actedOn = (): Element | null => frame().nav?.actedOn() ?? null;
export const openFinder = (text?: string): void => frame().nav?.openFinder(text);
export const closeFinder = (o?: CloseOptions): void => frame().nav?.closeFinder(o);
