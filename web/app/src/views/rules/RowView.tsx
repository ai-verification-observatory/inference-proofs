/* A row of a part's body: a keyed row of text (its key, its sources, its text and list), a paragraph, a list, a
   step. */

import { Html } from '../../frame/Html';
import { assertNever } from '../../lib/assert';
import { gridRow } from './grid';
import { Rich, RichList } from './Opened';
import { PartnerGrid } from './Partners';
import type { Para, Row, RowHead } from './rows';

function Head({ head }: { head: RowHead }) {
  return (
    <span className="rules-kl">
      {head.label ? <span className="rules-k label">{head.label}</span> : null}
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
/* a row's list: the partners' marks (their names while none has one), else its items */
function List({ list }: { list: NonNullable<Extract<Row, { t: 'text' }>['list']> }) {
  if (list.names) return <PartnerGrid fallback={<Names slot={list.slot} items={list.items} />} />;
  return (
    <RichList slot={list.slot} className="rules-ul">
      <Items items={list.items} />
    </RichList>
  );
}
/* the partners' names, where none has a mark */
function Names({ slot, items }: { slot: string; items: Para[] }) {
  return (
    <RichList slot={slot} className="rules-ul is-names">
      <Items items={items} />
    </RichList>
  );
}

export function RowView({ row, gr }: { row: Row; gr: number }) {
  const at = gridRow(gr);
  switch (row.t) {
    case 'text': {
      const isLog = row.log && (row.list?.items.length ?? 0) > 3;
      const listNode = row.list ? <List list={row.list} /> : null;
      return (
        <div className={`rules-r ${at}`}>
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
    default:
      return assertNever(row);
  }
}
