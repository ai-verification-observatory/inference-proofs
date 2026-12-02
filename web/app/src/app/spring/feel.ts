/* The feels of the app's springs, and the time a spring takes to come to rest (app/spring.ts states the engine's
   contract). */
/* the numbers a move drives, by name: spring(el, 'fade', {from: {o: 1}, to: {o: 0}, write: (v) => v.o ...}) */
export type Vals<K extends string = string> = { readonly [P in K]?: number | undefined };
/* a spring's feel: its period in seconds, were it not damped, and its damping ratio (1: it comes to rest without
   passing its mark; under 1 it passes it a little and comes back) */
export type Feel = { readonly frequency: number; readonly damping: number };

/* a card or a piece that travels across the page: half way in 60 ms, 90 % in 140 ms, at rest within 450 ms however far */
export const MOVE: Feel = { frequency: 0.22, damping: 1 };
/* a card of a hand dealt or laid again: stiffer, so that the last card of a staggered hand is down within 500 ms */
export const DEAL: Feel = { frequency: 0.18, damping: 1 };
/* what arrives where it stands: its opacity, a rise of a few px, a band printed again */
export const FADE: Feel = { frequency: 0.2, damping: 1 };
/* a change-over at one place (a card for its small form), in 100 ms */
export const SWAP: Feel = { frequency: 0.08, damping: 1 };
/* the turn of a card: it passes its side by 3 % and settles back, within 400 ms */
export const TURN: Feel = { frequency: 0.3, damping: 0.75 };
/* a column of a numeral rolling to its new figure */
export const ROLL: Feel = { frequency: 0.25, damping: 0.85 };
/* a card answering the pointer: it follows the pointer closely, and when it comes up or settles it passes its mark by
   a few percent and comes back, the give of a sheet of stock */
export const POINT: Feel = { frequency: 0.13, damping: 0.72 };

/* the time a spring takes to come to rest from `distance` away, in ms: react-spring's own integration (1 ms steps),
   so a caller that waits for a move (a scroll) knows how long it is */
export function settles(feel: Feel, distance: number, precision: number, velocity = 0): number {
  const tension = ((2 * Math.PI) / feel.frequency) ** 2;
  const friction = (4 * Math.PI * feel.damping) / feel.frequency;
  const rest = precision / 10;
  let x = distance;
  let v = velocity;
  let t = 0;
  while (t < 5000 && !(Math.abs(v) <= rest && Math.abs(x) <= precision)) {
    v += -tension * 1e-6 * x - friction * 1e-3 * v;
    x += v;
    t++;
  }
  return t;
}
