/* The site's inline marks as typed nodes: [[term]] and [[term|label]] open a term's entry, [label](link) is a link of
   the site's pages (an address of the app) or one that leaves it, **strong**, *em*, `code`, and 2^-128 a power.

   The marks are read in this order, each over the whole text with the marks read before it standing as single opaque
   characters, so a later mark may hold an earlier one (**[[term]]**) and never reads inside it. Nothing of the text
   is markup: React escapes what it prints. */
import { assertNever } from '../../lib/assert';

export type Inline =
  | { readonly k: 'text'; readonly key: string; readonly t: string }
  | { readonly k: 'term' | 'defined'; readonly key: string; readonly name: string; readonly kids: Rich }
  | { readonly k: 'link'; readonly key: string; readonly to: string; readonly kids: Rich }
  | { readonly k: 'out'; readonly key: string; readonly to: string; readonly kids: Rich }
  | { readonly k: 'b' | 'em' | 'code' | 'sup'; readonly key: string; readonly kids: Rich };
export type Rich = readonly Inline[];

type Head =
  | { readonly k: 'term'; readonly name: string }
  | { readonly k: 'link' | 'out'; readonly to: string }
  | { readonly k: 'b' | 'em' | 'code' | 'sup' };

/* an opened mark is the character BASE + 2n, its end BASE + 2n + 1 (the private use area: no text of the data holds
   one) */
const BASE = 0xe000;
const LAST = 0xf8ff;
const isMark = (c: number): boolean => c >= BASE && c <= LAST;

/* a link of the site's pages as an address of the app, or null when it leads nowhere the app knows */
export type Route = (link: string) => string | null;

export function rich(text: string, route: Route): Rich {
  /* a mark read stands in the text as two characters; its head is kept apart */
  const heads: Head[] = [];
  const wrap = (head: Head, inner: string): string => {
    const n = heads.length;
    if (BASE + 2 * n + 1 > LAST) throw new Error('too many marks in one text');
    heads.push(head);
    return String.fromCharCode(BASE + 2 * n) + inner + String.fromCharCode(BASE + 2 * n + 1);
  };
  const s = text
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_x, a: string, l: string) => wrap({ k: 'term', name: a }, l))
    .replace(/\[\[([^\]]+)\]\]/g, (_x, a: string) => wrap({ k: 'term', name: a }, a))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_x, label: string, to: string) => {
      if (/^https?:/.test(to)) return wrap({ k: 'out', to }, label);
      const r = route(to);
      return r ? wrap({ k: 'link', to: r }, label) : label;
    })
    .replace(/\*\*([^*]+)\*\*/g, (_x, a: string) => wrap({ k: 'b' }, a))
    .replace(/(^|[^*\w])\*([^*]+)\*(?=[^*\w]|$)/g, (_x, p: string, a: string) => p + wrap({ k: 'em' }, a))
    .replace(/`([^`]+)`/g, (_x, a: string) => wrap({ k: 'code' }, a));
  /* a power (2^-128, 10^39): its exponent raised, after a word or a bracket; code is read as written */
  const raised = outsideCode(s, heads, (t) =>
    t.replace(/(?<=[\w)}])\^(-?\w+)/g, (_x, e: string) => wrap({ k: 'sup' }, e.replace('-', '−'))),
  );
  return tree(raised, heads);
}

/* the text with `f` applied outside the code marks read so far, a code mark's text left as written */
function outsideCode(s: string, heads: readonly Head[], f: (t: string) => string): string {
  const opens = new Set(heads.flatMap((h, n) => (h.k === 'code' ? [BASE + 2 * n] : [])));
  let out = '';
  let plain = '';
  let end: number | null = null;
  for (const c of s) {
    const code = c.charCodeAt(0);
    if (end != null) {
      out += c;
      if (code === end) end = null;
    } else if (opens.has(code)) {
      out += f(plain) + c;
      plain = '';
      end = code + 1;
    } else plain += c;
  }
  return out + f(plain);
}

/* the characters back to nodes; a mark ends where its end stands, and one left open ends with the text */
function tree(s: string, heads: readonly Head[]): Rich {
  type Open = { head: Head | null; n: number; kids: Inline[]; text: string };
  let id = 0;
  const key = (): string => `r${id++}`;
  const stack: Open[] = [{ head: null, n: -1, kids: [], text: '' }];
  const top = (): Open => stack[stack.length - 1] ?? { head: null, n: -1, kids: [], text: '' };
  const flush = (o: Open): void => {
    if (o.text) o.kids.push({ k: 'text', key: key(), t: o.text });
    o.text = '';
  };
  const close = (): void => {
    const o = stack.pop();
    if (!o?.head) return;
    flush(o);
    const parent = top();
    flush(parent);
    parent.kids.push(node(o.head, key(), o.kids));
  };
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (!isMark(c)) {
      top().text += ch;
      continue;
    }
    const n = (c - BASE) >> 1;
    if ((c - BASE) % 2 === 0) {
      const head = heads[n];
      if (head) stack.push({ head, n, kids: [], text: '' });
    } else if (stack.some((o) => o.n === n)) {
      while (stack.length > 1 && top().n !== n) close();
      close();
    }
  }
  while (stack.length > 1) close();
  const root = top();
  flush(root);
  return root.kids;
}

function node(h: Head, key: string, kids: Rich): Inline {
  switch (h.k) {
    case 'term':
      return { k: 'term', key, name: h.name, kids };
    case 'link':
    case 'out':
      return { k: h.k, key, to: h.to, kids };
    case 'b':
    case 'em':
    case 'code':
    case 'sup':
      return { k: h.k, key, kids };
    default:
      return assertNever(h);
  }
}

/* the text a reader sees of nodes */
export function plain(r: Rich): string {
  return r.map((n) => (n.k === 'text' ? n.t : plain(n.kids))).join('');
}

/* plain text as nodes */
export const textOf = (t: string, key = 't'): Rich => (t ? [{ k: 'text', key, t }] : []);

/* nodes without their links, for a text printed inside a link: a link's words stay */
export function unlinked(r: Rich): Rich {
  return r.flatMap((n): Inline[] => {
    switch (n.k) {
      case 'text':
        return [n];
      case 'term':
      case 'defined':
      case 'link':
      case 'out':
        return [...unlinked(n.kids)];
      case 'b':
      case 'em':
      case 'code':
      case 'sup':
        return [{ ...n, kids: unlinked(n.kids) }];
      default:
        return assertNever(n);
    }
  });
}
