/* What About, the glossary and Autoresearch draw, read from the view: About (view.learn.about: its parts, each a list
   of keyed rows), the glossary (view.learn.glossary: ### a term, then its definition) and Autoresearch
   (view.learn.autoresearch: its article, ## a part, and its mock-up). Their words are the Learn pages' Markdown, read
   by Learn's marks (learn/marks.ts) and written here as the markup markup.ts draws: a link with data-t (where it
   leads) and data-to (what it names there). Two rows of About come from the data, not from its words: the partners
   (view.credit) and the models (the board's rungs). Pure; one source a view and a board. */
import { slug } from '../../app/addr';
import type { Board } from '../../app/board';
import type { View } from '../../data/view';
import { assertNever } from '../../lib/assert';
import { params } from '../../lib/format';
import { type Rich, rich } from '../learn/marks';
import { esc } from './text';

/* a row of a part of About: its key, its anchor, the sources it cites, its text and its list, in the markup */
export type AboutRow = {
  k: string;
  id: string | null;
  src: ReadonlyArray<{ label: string; href: string }>;
  h: string | null;
  list: readonly string[] | null;
};
export type AboutPart = { id: string; title: string; rows: readonly AboutRow[] };

/* a term of the glossary: its anchor, its name and its definition in the markup */
export type Term = { id: string; name: string; h: string };

/* a block of a part of Autoresearch: a paragraph, a list, or the numbered cells :::cells holds (### a cell's name) */
export type Cell = { n: string; id: string; name: string; h: string };
export type Block =
  | { t: 'p'; h: string }
  | { t: 'ul'; items: readonly string[] }
  | { t: 'cells'; items: readonly Cell[] };
export type Part = { id: string; name: string; blocks: readonly Block[] };

type MockWords = View['learn']['autoresearch']['mock'];
/* the mock-up, its two lines of Markdown (the task's path and statement) in the markup */
export type Mock = Omit<MockWords, 'path' | 'statement'> & { path: string; statement: string };

export type Source = {
  about: { title: string; belief: string; parts: readonly AboutPart[] };
  glossary: { title: string; summary: string; terms: readonly Term[] };
  autoresearch: { title: string; soon: string; summary: string; mock: Mock; parts: readonly Part[] };
};

/* where a link of the site's words leads, as `<data-t>:<data-to>`, or null where it leads nowhere these places draw
   (the checks page's rules are not drawn: their words stay, unlinked) */
function routeOf(V: View): (to: string) => string | null {
  const articles = new Set(V.learn.tracks.flatMap((t) => t.pages.map((p) => p.slug)));
  return (to) => {
    const repo = /^repo:(.+)$/.exec(to);
    if (repo?.[1]) return `ext:${V.repository}/blob/${V.link_ref}/${repo[1]}`;
    const m = /^\/([a-z0-9-]*)(?:\/([a-z0-9.-]+))?(?:#(.+))?$/.exec(to);
    if (!m) return null;
    const [, page = '', id, at] = m;
    if (page === '') return 'home:';
    if (page === 'mandate' || page === 'about') return `about:${at ?? id ?? ''}`;
    if (page === 'glossary') return `term:${at ?? id ?? ''}`;
    if (page === 'm' && id) return `model:${id}`;
    if (page === 'p' && id) return `prover:${id}`;
    if (page === 'autoresearch') return 'auto:';
    if (page === 'learn') return 'learn:';
    if (articles.has(page)) return `read:${page}${at ? `#${at}` : ''}`;
    return null;
  };
}

/* the marks read, written as the markup: a link of the site's text, a term, strong, em, code, a power */
function markupOf(r: Rich): string {
  return r
    .map((n): string => {
      switch (n.k) {
        case 'text':
          return esc(n.t);
        case 'term':
        case 'defined':
          return `<a data-t="term" data-to="${esc(slug(n.name))}">${markupOf(n.kids)}</a>`;
        case 'out':
          return `<a data-t="ext" href="${esc(n.to)}">${markupOf(n.kids)}</a>`;
        case 'link': {
          const i = n.to.indexOf(':');
          const t = n.to.slice(0, i);
          const to = n.to.slice(i + 1);
          const open = t === 'ext' ? `<a data-t="ext" href="${esc(to)}">` : `<a data-t="${t}" data-to="${esc(to)}">`;
          return `${open}${markupOf(n.kids)}</a>`;
        }
        case 'b':
          return `<b>${markupOf(n.kids)}</b>`;
        case 'em':
          return `<i>${markupOf(n.kids)}</i>`;
        case 'code':
          return `<code>${markupOf(n.kids)}</code>`;
        case 'sup':
          return `<sup>${markupOf(n.kids)}</sup>`;
        default:
          return assertNever(n);
      }
    })
    .join('');
}

/* a model's architecture, from its parameters: a mixture of experts holds fewer active than total */
function architecture(total: number, active: number | null): string {
  return active != null && active < total
    ? `Mixture of experts, ${params(total)} total, ${params(active)} active`
    : `Dense, ${params(total)}`;
}

/* the parts of an article: ## a part, its paragraphs and lists, and :::cells (### a cell's name, then its text) */
function partsOf(text: string, md: (t: string) => string): Part[] {
  const parts: Array<{ id: string; name: string; blocks: Block[] }> = [];
  let para: string[] = [];
  let list: string[] | null = null;
  let cells: Cell[] | null = null;
  const into = (b: Block): void => {
    parts[parts.length - 1]?.blocks.push(b);
  };
  const flush = (): void => {
    const cell = cells?.[cells.length - 1];
    if (para.length && cell) cell.h = md(para.join(' '));
    else if (para.length) into({ t: 'p', h: md(para.join(' ')) });
    para = [];
    if (list) into({ t: 'ul', items: list.map(md) });
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const head = /^## (.+)$/.exec(line);
    const cellHead = /^### (.+)$/.exec(line);
    const item = /^- (.+)$/.exec(line);
    if (head?.[1]) {
      flush();
      parts.push({ id: slug(head[1]), name: head[1], blocks: [] });
    } else if (line === ':::cells') {
      flush();
      cells = [];
    } else if (line === ':::' && cells) {
      flush();
      into({ t: 'cells', items: cells });
      cells = null;
    } else if (cellHead?.[1] && cells) {
      flush();
      cells.push({ n: String(cells.length + 1).padStart(2, '0'), id: slug(cellHead[1]), name: cellHead[1], h: '' });
    } else if (item?.[1]) {
      if (para.length) flush();
      list = [...(list ?? []), item[1]];
    } else if (line === '') flush();
    else para.push(line);
  }
  flush();
  return parts;
}

/* straight double quotes curly, as the site prints them: opening at the start or after a space or a bracket, closing
   elsewhere; `code` is left as it is */
const curly = (t: string): string =>
  t
    .split(/(`[^`]*`)/)
    .map((p, i) => (i % 2 ? p : p.replace(/(?<=^|[\s([{])"/g, '“').replace(/"/g, '”')))
    .join('');

const made = new WeakMap<View, Source>();

export function source(V: View, B: Board): Source {
  const was = made.get(V);
  if (was) return was;
  const route = routeOf(V);
  const md = (t: string): string => markupOf(rich(curly(t), route));
  const L = V.learn;
  const partners = V.credit.members.map((m) => `<a data-t="ext" href="${esc(m.url)}">${esc(m.name)}</a>`);
  const models = B.ip.rungs.map(
    (r) =>
      `<a data-t="model" data-to="${esc(r.id)}">${esc(r.model)}</a> · ${esc(r.publisher)} · ` +
      esc(architecture(r.parameters_total, r.parameters_active)),
  );
  /* a row the data writes: its list */
  const drawn: Readonly<Record<string, readonly string[]>> = { partners, models };
  const terms = [...String(L.glossary.text).matchAll(/^### (.+)\n+((?:.+\n?)+)/gm)].map(([, name = '', body = '']) => ({
    id: slug(name),
    name,
    h: md(body.replace(/\s+/g, ' ').trim()),
  }));
  const A = L.autoresearch;
  const out: Source = {
    about: {
      title: L.about.title,
      belief: L.about.belief,
      parts: L.about.parts.map((p) => ({
        id: p.id,
        title: p.title,
        rows: p.rows.map((r) => ({
          k: r.k,
          id: r.id,
          src: r.src.map((s) => ({ label: s.label, href: route(s.href)?.replace(/^ext:/, '') ?? s.href })),
          h: r.text == null ? null : md(r.text),
          list: (r.id ? drawn[r.id] : undefined) ?? r.list?.map(md) ?? null,
        })),
      })),
    },
    glossary: { title: L.glossary.title, summary: L.glossary.summary, terms },
    autoresearch: {
      title: A.title,
      soon: A.soon,
      summary: A.summary,
      mock: { ...A.mock, path: md(A.mock.path), statement: md(A.mock.statement) },
      parts: partsOf(A.text, md),
    },
  };
  made.set(V, out);
  return out;
}
