/* An article of Learn as a view model: its body read from the site's markup (paragraphs, lists, tables, quoted
   passages and the boxes :::kind opens), cut into the part before the first heading and one section a heading, and
   the step, or run of steps, that shows what a section is about. Pure. */

import { cap } from '../../lib/text';
import { retire } from './def';
import type { Rich } from './marks';
import type { Steps } from './steps';
import { sid, type Texts } from './text';

export type Block =
  | { k: 'p'; key: string; r: Rich }
  | { k: 'ul'; key: string; items: readonly { key: string; r: Rich }[] }
  | { k: 'table'; key: string; head: readonly { key: string; r: Rich }[]; rows: readonly Row[] }
  | { k: 'quote'; key: string; blocks: readonly Block[]; cite: Cite }
  | { k: 'box'; key: string; kind: string; label: string; blocks: readonly Block[] };
export type Row = { key: string; cells: readonly { key: string; r: Rich }[] };
export type Cite = { k: 'link'; to: string; label: string } | { k: 'text'; text: string };
/* a section: its id, its heading as written (to find its step) and as printed */
export type Section = { id: string; head: string; title: string; blocks: readonly Block[] };
export type Article = { intro: readonly Block[]; sections: readonly Section[] };

/* a box's label by its kind; a stage names its own, a note may */
const BOX: Readonly<Record<string, string>> = {
  figure: '',
  measured: 'Measured',
  note: 'Note',
  reading: 'Reading',
  explore: '',
  stage: '',
  quote: '',
};

type Open = { kind: string; arg: string; rest: string; blocks: Block[] };

export function article(T: Texts, text: string): Article {
  const cell = (t: string, key: string) => ({ key, r: T.inline(retire(t)) });
  let n = 0;
  const key = (): string => `b${n++}`;
  const parts: { head: string | null; blocks: Block[] }[] = [{ head: null, blocks: [] }];
  let para: string[] = [];
  let list: string[] | null = null;
  let table: string[] | null = null;
  let box: Open | null = null;
  const into = (): Block[] => box?.blocks ?? parts[parts.length - 1]?.blocks ?? [];
  const flush = (): void => {
    if (para.length) {
      into().push({ k: 'p', key: key(), r: T.inline(retire(para.join(' '))) });
      para = [];
    }
    if (list) {
      into().push({ k: 'ul', key: key(), items: list.map((x, i) => cell(x, `i${i}`)) });
      list = null;
    }
    if (table) {
      const rows = table
        .filter((r) => !/^\|[\s:|-]+\|$/.test(r))
        .map((r) => splitRow(r).map((x, i) => cell(x, `c${i}`)));
      into().push({
        k: 'table',
        key: key(),
        head: rows[0] ?? [],
        rows: rows.slice(1).map((cells, i) => ({ key: `r${i}`, cells })),
      });
      table = null;
    }
  };
  const end = (b: Open): void => {
    if (b.kind === 'quote') {
      const cite: Cite = /^https?:/.test(b.arg)
        ? { k: 'link', to: b.arg, label: b.rest || 'source' }
        : { k: 'text', text: `${b.arg} ${b.rest}`.trim() };
      into().push({ k: 'quote', key: key(), blocks: b.blocks, cite });
      return;
    }
    if (!b.blocks.length) return;
    const label = labelOf(b);
    into().push({ k: 'box', key: key(), kind: b.kind, label, blocks: b.blocks });
  };
  for (const raw of text.split('\n')) {
    const ln = raw.trim();
    if (/^## /.test(ln)) {
      flush();
      parts.push({ head: ln.slice(3).trim(), blocks: [] });
    } else if (/^:::\w/.test(ln)) {
      flush();
      const m = /^:::(\w+)\s*(\S*)\s*(.*)$/.exec(ln);
      box = { kind: m?.[1] ?? '', arg: m?.[2] ?? '', rest: m?.[3] ?? '', blocks: [] };
    } else if (ln === ':::') {
      flush();
      const b = box;
      box = null;
      if (b) end(b);
    } else if (/^- /.test(ln)) {
      if (para.length || table) flush();
      list = list ?? [];
      list.push(ln.slice(2));
    } else if (/^\|/.test(ln)) {
      if (para.length || list) flush();
      table = table ?? [];
      table.push(ln);
    } else if (!ln) flush();
    else if (list && !/^[-|#:]/.test(ln)) {
      const i = list.length - 1;
      list[i] = `${list[i] ?? ''} ${ln}`;
    } else para.push(ln);
  }
  flush();
  const [intro, ...rest] = parts;
  return {
    intro: intro?.blocks ?? [],
    sections: rest.map((p) => ({
      id: sid(p.head ?? ''),
      head: p.head ?? '',
      title: retire(p.head ?? ''),
      blocks: p.blocks,
    })),
  };
}

function labelOf(b: Open): string {
  if (b.kind === 'stage') return cap(b.arg);
  if (b.kind === 'note') return retire(`${b.arg} ${b.rest}`.trim());
  return BOX[b.kind] ?? '';
}

/* a table's row as its cells, without the row's own bars at either end: the | that ends a term's name ([[a|b]]) is
   held apart while the row is split */
const HOLD = '';
const splitRow = (r: string): string[] =>
  r
    .replace(/\[\[([^\]|]+)\|/g, `[[$1${HOLD}`)
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((x) => x.replaceAll(HOLD, '|').trim());

/* a section of an article and the step, or the run of steps, that shows the same thing */
const HEAD_STEP: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  'how-a-check-works': {
    'The request': ['request'],
    'Commit, prove, verify': ['statement'],
    'Six checks': ['run-check', 'standing'],
    'The figure': ['proving'],
  },
  'proof-of-inference': { Passed: ['standing'] },
  method: { 'The checks': ['run-check', 'standing'], 'The figure': ['proving'] },
};

/* the step a section leads to, and its label: one step, or the first and last of a run */
export function sectionStep(S: Steps, slug: string, head: string): { first: string; label: string } | null {
  const ids = HEAD_STEP[slug]?.[head];
  if (!ids) return null;
  const a = S.list.findIndex((s) => s.id === ids[0]);
  const b = ids[1] == null ? -1 : S.list.findIndex((s) => s.id === ids[1]);
  return {
    first: S.list[a]?.id ?? 'request',
    label: b < 0 || b === a ? `Step ${a + 1}` : `Steps ${a + 1} to ${b + 1}`,
  };
}
