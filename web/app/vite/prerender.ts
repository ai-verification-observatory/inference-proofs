/* Every address of the app written as real HTML at build time, so a page reads without JavaScript, has its own title
   and description, and works on any static host: <out>/<address>/index.html, and <out>/404.html for an address
   nothing answers. The client hydrates a page when the address shown is the one it was written for (entry-client.tsx);
   the continuous values of the pages (a fitted size, a place on a chart, a model's ink) are rules of one stylesheet,
   <out>/vars.css, so no element carries a style attribute. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export type Page = { html: string; title: string; description: string };
export interface ServerEntry {
  loadData(dir: string): unknown;
  addresses(data: unknown): Promise<string[]>;
  render(address: string, data: unknown): Promise<Page>;
  varsCss(): string;
  unstable(data: unknown): Promise<string[]>;
  LOST: string;
}

const esc = (t: string): string =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/* the page: the template Vite wrote, with the address's markup, title and description */
export function page(template: string, p: Page, base: string, lost = false): string {
  const head = `<title>${esc(p.title)}</title>\n<meta name="description" content="${esc(p.description)}">\n<link rel="stylesheet" href="${base}vars.css">`;
  const out = template
    .replace(/<title>[^<]*<\/title>/, () => head)
    .replace('<div id="root"></div>', () => `<div id="root">${p.html}</div>`)
    /* the lost page is not the page of the address it is served at: drawn fresh, unseen until drawn (app/fresh.ts) */
    .replace(/<html\b/, (m) => (lost ? `${m} data-fresh=""` : m));
  if (out === template || !out.includes(p.html) || (lost && !out.includes('<html data-fresh=""')))
    throw new Error('the template has no <html>, no <title> or no <div id="root"></div>');
  return out;
}

/* the file an address is written to: '/' -> index.html, '/p/flashprove' -> p/flashprove/index.html */
export function fileOf(address: string): string {
  const parts = address.split('/').filter(Boolean);
  for (const p of parts) if (p === '.' || p === '..' || p.includes('\\')) throw new Error(`not an address: ${address}`);
  return path.join(...parts, 'index.html');
}

export async function prerender(entry: ServerEntry, o: { data: string; out: string; base: string }): Promise<number> {
  const template = readFileSync(path.join(o.out, 'index.html'), 'utf8');
  const data = entry.loadData(o.data);
  const list = await entry.addresses(data);
  if (new Set(list).size !== list.length) throw new Error('an address is listed twice');
  for (const address of list) {
    const p = await entry.render(address, data);
    const file = path.join(o.out, fileOf(address));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, page(template, p, o.base));
  }
  /* an address nothing answers: the page of the lost view, drawn again by the client at the address typed */
  writeFileSync(path.join(o.out, '404.html'), page(template, await entry.render(entry.LOST, data), o.base, true));
  writeFileSync(path.join(o.out, 'vars.css'), entry.varsCss());
  /* a choice of words or of a line break is one for every engine (lib/measure.ts); checked once vars.css is written, as
     the check draws every card a second time */
  const flips = await entry.unstable(data);
  if (flips.length)
    throw new Error(`these cards would choose other words or line breaks in a wider canvas:\n${flips.join('\n')}`);
  return list.length + 1;
}
