/* Every address of the app written as real HTML at build time, so a page reads without JavaScript, has its own title
   and description, and works on any static host: <out>/<address>/index.html, and <out>/404.html for an address
   nothing answers. The continuous values of the pages (a fitted size, a place on a chart, a model's ink) are rules of one
   stylesheet, <out>/vars.css, so no element carries a style attribute.

   An address with a query that is drawn otherwise than its path (/learn/proving?prover=sash) is written beside the
   page of its path (learn/proving/@prover=sash.html), which lists it (<meta name="variants">); a query drawn as its
   path is drawn (a term with no link on the page) has no page of its own. Every page names the address it was written
   for (<meta name="at">) and starts with hop.js, which sends the browser from the page of a path to the page of the
   query asked for before anything is painted. The client hydrates a page when the address shown is the one it was
   written for, or a query of its path that has no page of its own (entry-client.tsx). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type Page = { html: string; title: string; description: string };
export interface ServerEntry {
  loadData(dir: string): unknown;
  addresses(data: unknown): Promise<string[]>;
  queryAddresses(data: unknown): Promise<string[]>;
  render(address: string, data: unknown): Promise<Page>;
  varsCss(): string;
  LOST: string;
}

const HOP = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hop.js');

const esc = (t: string): string =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/* what the page says of itself: the address it was written for, the queries of its path that have a page of their own */
export type Head = { at: string | null; variants?: readonly string[] };

/* the page: the template Vite wrote, with the address's markup, title and description */
export function page(template: string, p: Page, base: string, head: Head, lost = false): string {
  const at = head.at === null ? '' : `\n<meta name="at" content="${esc(head.at)}">`;
  const variants = head.variants?.length ? `\n<meta name="variants" content="${esc(head.variants.join(' '))}">` : '';
  const hop = head.at === null ? '' : `\n<script src="${base}hop.js"></script>`;
  const top = `<title>${esc(p.title)}</title>\n<meta name="description" content="${esc(p.description)}">${at}${variants}${hop}\n<link rel="stylesheet" href="${base}vars.css">`;
  const out = template
    .replace(/<title>[^<]*<\/title>/, () => top)
    .replace('<div id="root"></div>', () => `<div id="root"${lost ? ' data-fresh=""' : ''}>${p.html}</div>`);
  if (out === template || !out.includes(p.html))
    throw new Error('the template has no <title> or no <div id="root"></div>');
  return out;
}

/* an address taken apart: its path, its query ('' when it has none) */
export function split(address: string): { path: string; query: string } {
  const i = address.indexOf('?');
  return i < 0 ? { path: address, query: '' } : { path: address.slice(0, i), query: address.slice(i + 1) };
}

/* the file an address is written to: '/' -> index.html, '/p/flashprove' -> p/flashprove/index.html,
   '/learn/proving?prover=sash' -> learn/proving/@prover=sash.html (hop.js writes the same name) */
export function fileOf(address: string): string {
  const { path: p, query } = split(address);
  const parts = p.split('/').filter(Boolean);
  for (const x of parts) if (x === '.' || x === '..' || x.includes('\\')) throw new Error(`not an address: ${address}`);
  if (query && !/^[A-Za-z0-9._-]+=[A-Za-z0-9._-]*(&[A-Za-z0-9._-]+=[A-Za-z0-9._-]*)*$/.test(query))
    throw new Error(`a query that names no file: ${address}`);
  return path.join(...parts, query ? `@${query}.html` : 'index.html');
}

const same = (a: Page, b: Page): boolean => a.html === b.html && a.title === b.title && a.description === b.description;

export async function prerender(entry: ServerEntry, o: { data: string; out: string; base: string }): Promise<number> {
  const template = readFileSync(path.join(o.out, 'index.html'), 'utf8');
  const data = entry.loadData(o.data);
  const list = await entry.addresses(data);
  if (new Set(list).size !== list.length) throw new Error('an address is listed twice');
  const write = (address: string, html: string): void => {
    const file = path.join(o.out, fileOf(address));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, html);
  };
  const pages = new Map<string, Page>();
  for (const address of list) pages.set(address, await entry.render(address, data));
  /* the addresses with a query: each drawn otherwise than its path is a page of its own */
  const variants = new Map<string, string[]>();
  let n = 0;
  for (const address of new Set(await entry.queryAddresses(data))) {
    const { path: p, query } = split(address);
    const plain = pages.get(p);
    if (!query || !plain) throw new Error(`${address}: a query address of no address of the app`);
    const v = await entry.render(address, data);
    if (same(v, plain)) continue;
    write(address, page(template, v, o.base, { at: address }));
    variants.set(p, [...(variants.get(p) ?? []), query]);
    n++;
  }
  for (const [address, p] of pages)
    write(address, page(template, p, o.base, { at: address, variants: variants.get(address) ?? [] }));
  /* an address nothing answers: the page of the lost view, drawn again by the client at the address typed */
  writeFileSync(
    path.join(o.out, '404.html'),
    page(template, await entry.render(entry.LOST, data), o.base, { at: null }, true),
  );
  writeFileSync(path.join(o.out, 'vars.css'), entry.varsCss());
  writeFileSync(path.join(o.out, 'hop.js'), readFileSync(HOP));
  return list.length + n + 1;
}
