/* A row of a rule's body: a keyed row of text (its grade or key, its sources, its text and list), the checks' table,
   a paragraph, a list, a note, a step of a method, a figure drawn from the board. */

import { Html } from '../../frame/Html';
import { A } from '../../frame/link';
import { Mark } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import { BoardFig, ServingFig } from './FigView';
import { GRADE_INK } from './markup';
import { Def, Rich, RichList, useDefAt } from './Opened';
import type { Para, Row, RowHead } from './rows';
import { gridRow, inked } from './Stand';

function Head({ head }: { head: RowHead }) {
  if (head.t === 'sys') return <span className="rules-sys d">{head.name}</span>;
  const l = head.label;
  return (
    <span className="rules-kl">
      {l?.t === 'grade' ? <Mark word={l.name} ink={GRADE_INK[l.name] ?? 'is-hollow'} /> : null}
      {l?.t === 'k' ? (
        <span className="rules-k label">
          {l.link ? (
            <A
              className={l.link.t === 'term' ? 'term' : 'lnk'}
              data-term={l.link.t === 'term' ? l.link.id : undefined}
              href={l.link.href}
            >
              {l.text}
            </A>
          ) : (
            l.text
          )}
        </span>
      ) : null}
      {head.src.map((s) => (
        <a key={s.href} className="rules-src" href={s.href} target="_blank" rel="noopener noreferrer">
          {s.label}
        </a>
      ))}
    </span>
  );
}

function Items({ items }: { items: Para[] }) {
  return items.map((p) => <Html key={p.slot} as="li" html={p.html} />);
}

/* a cell of the checks' table: a definition opens at its foot */
function Cell({ p }: { p: Para }) {
  const o = useDefAt(p.slot);
  return (
    <td data-slot={p.slot}>
      <Html as="span" html={p.html} />
      {o ? <Def o={o} /> : null}
    </td>
  );
}

export function RowView({ row, gr }: { row: Row; gr: number }) {
  const at = gridRow(gr);
  switch (row.t) {
    case 'text': {
      const cls = `rules-r${row.grade ? ' is-grade' : ''}${row.ticks.length ? ' is-at-grade' : ''}${row.sys ? ' is-sys' : ''}`;
      const isLog =
        row.head?.t === 'kl' &&
        row.head.label?.t === 'k' &&
        row.head.label.text.toLowerCase() === 'corrections' &&
        (row.list?.items.length ?? 0) > 3;
      const listNode = row.list ? (
        <RichList slot={row.list.slot} className={row.list.names ? 'rules-ul is-names' : 'rules-ul'}>
          <Items items={row.list.items} />
        </RichList>
      ) : null;
      return (
        <div className={`${cls} ${at}`}>
          {row.ticks.length ? (
            <span className="rules-ticks" aria-hidden="true">
              {row.ticks.map((t) => (
                <i key={t.id} className={`rules-tick ${inked(t.ink)}`} />
              ))}
            </span>
          ) : null}
          {row.head ? <Head head={row.head} /> : null}
          <div className="rules-v">
            {row.p ? <Rich p={row.p} /> : null}
            {isLog && row.list ? (
              <details className="disclosure rules-log">
                <summary>
                  <span>{`Change log (${row.list.items.length} entries)`}</span>
                </summary>
                {listNode}
              </details>
            ) : (
              listNode
            )}
          </div>
        </div>
      );
    }
    case 'table':
      return (
        <div className={`rules-r is-wide ${at}`}>
          <table className="ledger rules-tb">
            <thead>
              <tr>
                {row.head.map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row.rows.map((tr) => (
                <tr key={tr.key}>
                  {tr.cells.map((p) => (
                    <Cell key={p.slot} p={p} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'p':
      return (
        <div className={`rules-r ${at}`}>
          <div className="rules-v">
            <Rich p={row.p} />
          </div>
        </div>
      );
    case 'ul':
      return (
        <div className={`rules-r ${at}`}>
          <div className="rules-v">
            <RichList slot={row.slot} className="rules-ul">
              <Items items={row.items} />
            </RichList>
          </div>
        </div>
      );
    case 'note':
      return (
        <div className={`rules-r ${at}`}>
          <aside className="rules-note">
            <span className="label">{row.title}</span>
            {row.ps.map((p) => (
              <Rich key={p.slot} p={p} />
            ))}
          </aside>
        </div>
      );
    case 'step':
      return (
        <div className={`rules-r is-step ${at}`}>
          <span className="rules-kl">
            <span className="rules-n">{row.n}</span>
            <span className="d">{row.name}</span>
          </span>
          <div className="rules-v">
            <Rich p={row.p} />
          </div>
        </div>
      );
    case 'board':
      return (
        <div className={`rules-r is-wide ${at}`}>
          <BoardFig vm={row.vm} />
        </div>
      );
    case 'serving':
      return (
        <div className={`rules-r ${at}`}>
          <ServingFig vm={row.vm} />
        </div>
      );
    default:
      return assertNever(row);
  }
}
