/* Continuous values without a style attribute (the Content-Security-Policy of /app/ allows none).

   vars({'--ns': 0.83, '--m': '#9a7bff'}) returns a class name, the same on the server and in the browser for the same
   values, whose rule sets those custom properties. On the server the rules are gathered and written once to vars.css
   (build/prerender.ts), which every page links; in the browser a rule not yet known is inserted, through the CSSOM,
   into one constructed stylesheet. A view's CSS reads the property (`font-size:calc(var(--ns) * 1px)`).

   A value fitted to the width of type can differ by engine (lib/measure.ts): it is given for each engine
   ({blink, webkit, gecko}), and the class has a rule for each engine whose value is not Blink's, under the attribute
   that names the engine on <html> (lib/engine.ts). The first paint has the engine's own value: nothing moves after.

   Only custom properties: a value is a number (written as it is) or a string that is a colour, a length or a list of
   such tokens. Nothing a reader types reaches it. */
import { ENGINE_ATTR, ENGINES, type Engine, isPerEngine, type PerEngine } from './engine';

type Value = string | number;
export type Vars = Readonly<Record<`--${string}`, Value | PerEngine<Value>>>;

const SAFE = /^[-#.,%() \w]*$/;
const rules = new Map<string, string[]>();
let sheet: CSSStyleSheet | null = null;

function hash(text: string): string {
  /* FNV-1a, 32 bits, in base 36: short and stable */
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function decl(k: string, x: Value): string {
  const t = typeof x === 'number' ? (Number.isFinite(x) ? String(+x.toFixed(4)) : '0') : String(x);
  if (!/^--[a-z][\w-]*$/i.test(k) || !SAFE.test(t)) throw new Error(`not a value for a custom property: ${k}`);
  return `${k}:${t}`;
}

/* the declarations of each engine: Blink's all, another engine's only where they are not Blink's */
function bodies(v: Vars): Record<Engine, string> {
  const out: Record<Engine, string[]> = { blink: [], webkit: [], gecko: [] };
  for (const [k, x] of Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const base = decl(k, isPerEngine(x) ? x.blink : x);
    out.blink.push(base);
    if (!isPerEngine(x)) continue;
    for (const e of ENGINES) {
      const d = decl(k, x[e]);
      if (e !== 'blink' && d !== base) out[e].push(d);
    }
  }
  return { blink: out.blink.join(';'), webkit: out.webkit.join(';'), gecko: out.gecko.join(';') };
}

function insert(css: string[]): void {
  if (typeof document === 'undefined') return;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  for (const r of css) sheet.insertRule(r, sheet.cssRules.length);
}

export function vars(v: Vars): string {
  const b = bodies(v);
  if (!b.blink) return '';
  const own = ENGINES.filter((e) => e !== 'blink' && b[e]);
  const key = [b.blink, ...own.map((e) => `${e}{${b[e]}}`)].join('|');
  const cls = `v${hash(own.length ? key : b.blink)}`;
  if (!rules.has(cls)) {
    const css = [`.${cls}{${b.blink}}`, ...own.map((e) => `:root[${ENGINE_ATTR}="${e}"] .${cls}{${b[e]}}`)];
    rules.set(cls, css);
    insert(css);
  }
  return cls;
}

/* Custom properties that hold under a container query, for the elements of one class of a view's own CSS:
   varsWhen('.learn-on', 'ltk (height >= 64px) and (height < 66px)', {'--cap': 76}). What a value is that the drawing
   of a size reads, where the size is the box's and not the window's (a step function of a box's height, read from the
   data). The query and the class are the code's, never a reader's; the rules that hold together never overlap, so
   their order in the sheet does not matter. */
const CLASS = /^\.[a-z][\w-]*$/i;
const TERM = String.raw`(?:\((?:width|height) (?:<|>|<=|>=) \d+(?:\.\d+)?px\)|style\(--[a-z][\w-]*: -?\d+(?:\.\d+)?\))`;
const QUERY = new RegExp(String.raw`^(?:[a-z][\w-]* )?${TERM}(?: and ${TERM})*$`, 'i');
export function varsWhen(cls: string, query: string, v: Readonly<Record<`--${string}`, Value>>): void {
  const css = bodies(v).blink;
  if (!css) return;
  if (!CLASS.test(cls) || !QUERY.test(query)) throw new Error(`not a rule of the code: ${cls} ${query}`);
  const rule = `@container ${query}{${cls}{${css}}}`;
  const key = `w${hash(rule)}`;
  if (!rules.has(key)) {
    rules.set(key, [rule]);
    insert([rule]);
  }
}

/* every rule gathered so far, as a stylesheet (the server writes it to vars.css) */
export function varsCss(): string {
  return [...rules.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .flatMap(([, css]) => css)
    .join('\n')
    .concat('\n');
}
