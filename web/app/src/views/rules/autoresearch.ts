/* Autoresearch, a page beside the board: its head, the mock-up of a task and its automated loop as the site draws it,
   and the parts of its article. */
import type { RulesWords } from '../../data/rules';
import type { SafeHtml } from '../../lib/safe-html';
import { type ItemDeps, lay, type Piece } from './item';
import { ctxOf } from './markup';
import { type Para, rowsOf } from './rows';
import { esc } from './text';

/* a square of the strip of tries, by its state; the last squares carry the numbers of the table's rows */
const CELL: Readonly<Record<string, string>> = { ca: 'is-yes', cr: 'is-no', ck: 'is-kept', crun: 'is-run' };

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

export function autoresearchVM(d: ItemDeps, R: RulesWords): AutoVM {
  const A = R.autoresearch;
  const M = A.mock;
  /* square i is try i + 1 */
  const nOf = (i: number): string | null => M.rows.find((r) => Number(r.n) === i + 1)?.n || null;
  const last = M.head.length - 1;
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
      code: M.code,
      facts: M.facts,
      cells: M.cells.map((c, i) => ({ key: `try${i + 1}`, cls: CELL[c] ?? '', n: nOf(i) })),
      head: M.head.map((x, i) => ({ text: x, hidden: i === 0 || i === last })),
      rows: M.rows.map((r) => ({
        n: r.n,
        state: r.state,
        variant: r.variant,
        verdict: r.verdict,
        nil: r.nil.map((x, i) => ({ key: `v${i}`, words: x ? r.nil_words : null })),
        kept: r.kept || null,
      })),
    },
    parts: A.parts.map((p) => ({
      id: p.id,
      name: p.name,
      rest: lay(
        rowsOf(
          {
            id: p.id,
            rows: [],
            blocks: p.blocks,
            table: null,
            ruled: { t: 'none' },
            also: [],
            bare: false,
            where: 'autoresearch',
            stand: false,
          },
          ctxOf(),
          new Set(),
          d,
        ),
        1,
      ),
    })),
  };
}
