/* The engine that lays out the page, as far as setting type is concerned. The old card fitted its words with the
   canvas of the browser it ran in, and the three engines measure the same face apart (lib/measure.ts says how):
   a fitted size can differ by a hundredth from one engine to the next. A page carries the size of each engine
   (lib/vars.ts) and the engine picks its own by the attribute this sets on <html> before the first paint
   (vite/plugin.ts writes it as a script of its own in the head of every page).

   The engine is read from the user agent's product tokens, which every engine keeps for the web's sake: Gecko writes
   "Gecko/<date>" (every other engine writes "like Gecko"), Blink writes "Chrome/" (Chrome, Edge, Opera, Samsung
   Internet, Android's web view), and an engine that writes "AppleWebKit/" without it is WebKit (Safari, every browser on
   iOS). Anything else is set as Blink is, the table's own engine. */
export type Engine = 'blink' | 'webkit' | 'gecko';
export const ENGINES = ['blink', 'webkit', 'gecko'] as const satisfies readonly Engine[];
/* the attribute on <html> that names an engine other than Blink */
export const ENGINE_ATTR = 'data-engine';

/* a value worked out for each engine */
export type PerEngine<T> = Readonly<Record<Engine, T>>;
export const mapEngines = <T, U>(v: PerEngine<T>, f: (x: T) => U): PerEngine<U> => ({
  blink: f(v.blink),
  webkit: f(v.webkit),
  gecko: f(v.gecko),
});
export function isPerEngine(x: unknown): x is PerEngine<unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x) && ENGINES.every((e) => Object.hasOwn(x, e));
}

export function engineOf(ua: string): Engine {
  if (/\bGecko\/\d/.test(ua)) return 'gecko';
  if (/\bAppleWebKit\//.test(ua) && !/\b(?:Chrome|Chromium|HeadlessChrome)\/\d/.test(ua)) return 'webkit';
  return 'blink';
}

/* names the engine on <html>; run before the body is drawn */
export function markEngine(doc: Document, ua: string): void {
  const e = engineOf(ua);
  if (e !== 'blink') doc.documentElement.setAttribute(ENGINE_ATTR, e);
}
