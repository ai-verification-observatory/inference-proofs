/* The figures an article draws from the board: the provers of each model with their two multiples, and each model's
   serving baseline. */
import { A } from '../../frame/link';
import { Fig, Standing } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import type { BoardFigVM, BoardRow, ServingFigVM } from './figs';
import { inked } from './Stand';

const Nil = () => <span className="rules-nil">not measured</span>;

function Multiple({ text, label }: { text: string | null; label: string }) {
  return (
    <td className="n" data-l={label}>
      {text ? <Fig text={text} /> : <Nil />}
    </td>
  );
}

function Cells({ row, heads }: { row: BoardRow; heads: BoardFigVM['heads'] }) {
  switch (row.t) {
    case 'prover':
      return (
        <>
          <td data-l="Prover">
            <A className="rules-bn d" href={row.href}>
              {row.name}
            </A>
            <Standing passed={row.passed} standing={row.standing} />
          </td>
          <Multiple text={row.total} label={heads[0]?.name ?? ''} />
          <Multiple text={row.proving} label={heads[1]?.name ?? ''} />
        </>
      );
    case 'none':
      return (
        <td colSpan={3}>
          <span className="rules-nil">No prover run yet</span>
        </td>
      );
    case 'more':
      return (
        <td colSpan={3}>
          <A className="lnk rules-morep" href="/">
            and {row.n} more
          </A>
        </td>
      );
    default:
      return assertNever(row);
  }
}
const rowKey = (row: BoardRow): string => (row.t === 'prover' ? row.id : row.t);

export function BoardFig({ vm }: { vm: BoardFigVM }) {
  return (
    <>
      <p className="label">From the board, release {vm.release}</p>
      <table className="ledger rules-bt">
        <thead>
          <tr>
            <th>Model</th>
            <th>Prover</th>
            {vm.heads.map((h) => (
              <th key={h.href} className="n">
                <A className="term rules-bh" href={h.href}>
                  {h.name}
                </A>
              </th>
            ))}
          </tr>
        </thead>
        {vm.rungs.map((r) => (
          <tbody key={r.id}>
            {r.rows.map((row, i) => (
              <tr key={rowKey(row)}>
                {i === 0 ? (
                  <th scope="rowgroup" rowSpan={r.rows.length}>
                    <A className={`rules-tag ${inked(r.ink)}`} href={r.href}>
                      {r.model}
                    </A>
                  </th>
                ) : null}
                <Cells row={row} heads={vm.heads} />
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </>
  );
}

export function ServingFig({ vm }: { vm: ServingFigVM }) {
  return (
    <>
      <p className="label">From the board, release {vm.release}</p>
      <dl className="ledger rules-serv">
        {vm.rungs.map((r) => (
          <div key={r.id}>
            <dt>
              <A className={`rules-tag ${inked(r.ink)}`} href={r.href}>
                {r.model}
              </A>
              <span className="rules-serv-w">{r.what}</span>
            </dt>
            <dd>{r.fig ? <Fig text={r.fig} /> : <Nil />}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
