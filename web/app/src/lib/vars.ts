/* Continuous values without a style attribute (the Content-Security-Policy of /app/ allows none).

   vars({'--ns': 0.83, '--m': '#9a7bff'}) returns a class name, the same on the server and in the browser for the same
   values, whose rule sets those custom properties. On the server the rules are gathered and written once to vars.css
   (build/prerender.ts), which every page links; in the browser a rule not yet known is inserted, through the CSSOM,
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

function body(v: Vars): string {
  return Object.entries(v)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, x]) => {
      const t = typeof x === 'number' ? (Number.isFinite(x) ? String(+x.toFixed(4)) : '0') : String(x);
      if (!/^--[a-z][\w-]*$/i.test(k) || !SAFE.test(t)) throw new Error(`not a value for a custom property: ${k}`);
      return `${k}:${t}`;
    })
    .join(';');
}

function insert(cls: string, css: string): void {
  if (typeof document === 'undefined') return;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.insertRule(`.${cls}{${css}}`, sheet.cssRules.length);
}

export function vars(v: Vars): string {
  const css = body(v);
  if (!css) return '';
  const cls = `v${hash(css)}`;
  if (!rules.has(cls)) {
    rules.set(cls, css);
    insert(cls, css);
  }
  return cls;
}

/* every rule gathered so far, as a stylesheet (the server writes it to vars.css) */
export function varsCss(): string {
  return [...rules.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([cls, css]) => `.${cls}{${css}}`)
    .join('\n')
    .concat('\n');
}
