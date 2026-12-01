/* Continuous values without a style attribute (the Content-Security-Policy of /app/ allows none).

   vars({'--ns': 0.83, '--m': '#9a7bff'}) returns a class name, the same on the server and in the browser for the same
   values, whose rule sets those custom properties. On the server the rules are gathered and written once to vars.css
   (vite/prerender.ts), which every page links; in the browser a rule not yet known is inserted, through the CSSOM,
   into one constructed stylesheet. A view's CSS reads the property (`font-size:calc(var(--ns) * 1px)`).

   Only custom properties: a value is a number (written as it is) or a string that is a colour, a length or a list of
   such tokens. Nothing a reader types reaches it. */

export type Vars = Readonly<Record<`--${string}`, string | number>>;

const SAFE = /^[-#.,%() \w]*$/;
const rules = new Map<string, string>();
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

/* the order of names by their UTF-16 code units: the same in every engine and on the server */
function byName(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/* a number written with at most four decimals (0 for one that is not finite), a string as it is */
function written(x: string | number): string {
  if (typeof x === 'string') return x;
  return Number.isFinite(x) ? String(+x.toFixed(4)) : '0';
}

function body(v: Vars): string {
  return Object.entries(v)
    .sort(([a], [b]) => byName(a, b))
    .map(([k, x]) => {
      const t = written(x);
      if (!/^--[a-z][\w-]*$/i.test(k) || !SAFE.test(t)) throw new Error(`not a value for a custom property: ${k}`);
      return `${k}:${t}`;
    })
    .join(';');
}

function insert(rule: string): void {
  if (typeof document === 'undefined') return;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.insertRule(rule, sheet.cssRules.length);
}

export function vars(v: Vars): string {
  const css = body(v);
  if (!css) return '';
  const cls = `v${hash(css)}`;
  if (!rules.has(cls)) {
    const rule = `.${cls}{${css}}`;
    rules.set(cls, rule);
    insert(rule);
  }
  return cls;
}

/* Custom properties that hold under a container query, for the elements of one class of a view's own CSS:
   varsWhen('.learn-on', 'ltk (height >= 64px) and (height < 66px)', {'--cap': 76}). What a value is that the drawing
   of a size reads, where the size is the box's and not the window's (a step function of a box's height, read from the
   data). The query and the class are the code's, never a reader's; the rules that hold together never overlap, so
   their order in the sheet does not matter. */
const CLASS = /^\.[a-z][\w-]*$/i;
const TERM = String.raw`\((?:width|height) (?:<|>|<=|>=) \d+(?:\.\d+)?px\)`;
const QUERY = new RegExp(String.raw`^(?:[a-z][\w-]* )?${TERM}(?: and ${TERM})*$`, 'i');
export function varsWhen(cls: string, query: string, v: Vars): void {
  const css = body(v);
  if (!css) return;
  if (!CLASS.test(cls) || !QUERY.test(query)) throw new Error(`not a rule of the code: ${cls} ${query}`);
  const rule = `@container ${query}{${cls}{${css}}}`;
  const key = `w${hash(rule)}`;
  if (!rules.has(key)) {
    rules.set(key, rule);
    insert(rule);
  }
}

/* every rule gathered so far, as a stylesheet (the server writes it to vars.css) */
export function varsCss(): string {
  return [...rules.entries()]
    .sort(([a], [b]) => byName(a, b))
    .map(([, rule]) => rule)
    .join('\n')
    .concat('\n');
}
