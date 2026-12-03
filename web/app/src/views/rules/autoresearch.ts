/* Autoresearch, a page beside the board: its head, the mock-up of a task and its automated loop as the site draws it,
   and the parts of its article. */
import type { SafeHtml } from '../../lib/safe-html';
import { type ItemDeps, lay, type Piece } from './item';
import { ctxOf } from './markup';
import { type Para, rowsOf } from './rows';
import type { Source } from './source';
import { esc } from './text';

/* a square of the strip of tries, by its verdict; the squares of the table's rows carry their numbers */
const CELL: Readonly<Record<string, string>> = { a: 'is-yes', r: 'is-no', k: 'is-kept', run: 'is-run' };

export type MockVM = {
  app: string;
  path: SafeHtml;
  note: string;
  heads: string[];
  statement: SafeHtml;
  code: string;
  facts: Array<{ k: string; v: string }>;
  cells: Array<{ key: string; cls: string; n: string | null }>;
  head: Array<{ text: string; hidden: boolean }>;
  rows: Array<{
    n: string;
    state: string;
    variant: string;
    verdict: string;
    nil: Array<{ key: string; words: string | null }>;
    kept: string | null;
  }>;
};
export type AutoVM = {
  title: string;
  soon: string;
  lead: Para;
  label: string;
  mock: MockVM;
  parts: Array<{ id: string; name: string; rest: Piece[] }>;
};

/* the figures of a row: the columns between its verdict and whether it was kept */
const FIGURES = 3;
/* a row's square in the strip: kept, else by its verdict */
const square = ([, verdict, kept]: readonly [string, string, string?]): string => {
  if (kept) return 'k';
  return verdict === 'accepted' ? 'a' : 'r';
};

export function autoresearchVM(d: ItemDeps, S: Source): AutoVM {
  const A = S.autoresearch;
  const M = A.mock;
  const L = M.loop;
  /* a try's number, as the table prints it: the tries before the table's rows come first */
  const nOf = (i: number): string => String(L.earlier.length + i + 1).padStart(2, '0');
  const rows: MockVM['rows'] = L.rows.map(([variant, verdict, kept], i) => ({
    n: nOf(i),
    state: verdict === 'rejected' ? 'refused' : verdict,
    variant,
    verdict,
    nil: Array.from({ length: FIGURES }, (_, j) => ({ key: `v${j}`, words: verdict === 'accepted' ? L.nil : null })),
    kept: kept ?? null,
  }));
  const [variant, verdict] = L.running;
  rows.push({
    n: nOf(L.rows.length),
    state: verdict,
    variant,
    verdict,
    nil: Array.from({ length: FIGURES }, (_, j) => ({ key: `v${j}`, words: null })),
    kept: null,
  });
  /* the strip: the tries before, the table's rows (a kept one apart), the try running */
  const tries = [...L.earlier, ...L.rows.map(square), 'run'];
  const last = L.head.length - 1;
  return {
    title: A.title,
    soon: A.soon,
    lead: { ...d.M.rich(esc(A.summary), ctxOf()), slot: 'lead' },
    label: M.label,
    mock: {
      app: M.app,
      path: d.M.markup(M.path),
      note: M.note,
      heads: M.heads,
      statement: d.M.markup(M.statement),
      code: M.theorem,
      facts: M.facts.map(([k, v]) => ({ k, v })),
      cells: tries.map((c, i) => ({
        key: `try${i + 1}`,
        cls: CELL[c] ?? '',
        n: i < L.earlier.length ? null : nOf(i - L.earlier.length),
      })),
      head: L.head.map((x, i) => ({ text: x, hidden: i === 0 || i === last })),
      rows,
    },
    parts: A.parts.map((p) => ({
      id: p.id,
      name: p.name,
      rest: lay(
        rowsOf({ id: p.id, rows: [], blocks: p.blocks, bare: false, where: 'autoresearch' }, ctxOf(), new Set(), d),
        1,
      ),
    })),
  };
}
