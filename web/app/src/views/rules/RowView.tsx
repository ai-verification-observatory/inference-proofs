/* A row of a part's body: a keyed row of text (its grade or key, its sources, its text and list), a paragraph, a list,
   a note, a step. */

import { Html } from '../../frame/Html';
import { A } from '../../frame/link';
import { Mark } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import { gridRow } from './grid';
import { GRADE_INK } from './markup';
import { Rich, RichList } from './Opened';
import { PartnerGrid } from './Partners';
import type { Para, Row, RowHead } from './rows';

function Head({ head }: { head: RowHead }) {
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
      const cls = `rules-r${row.grade ? ' is-grade' : ''}`;
      const isLog =
        row.head?.label?.t === 'k' &&
        row.head.label.text.toLowerCase() === 'corrections' &&
        (row.list?.items.length ?? 0) > 3;
      const listNode = row.list ? <List list={row.list} /> : null;
      return (
        <div className={`${cls} ${at}`}>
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
    default:
      return assertNever(row);
  }
}
