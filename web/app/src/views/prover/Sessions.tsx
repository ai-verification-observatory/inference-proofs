/* Sessions (runs.ts): one row a counted session, why a figure is missing said once under the table, and the runs
   not counted. */
import { Fragment } from 'react';
import { NoRecord, Rec, T, Term } from './bits';
import type { Ctx } from './ctx';
import { type SessionRow, sessionsView } from './runs';
import { Sec } from './Sec';
import { SecHead } from './SecHead';

function Run({ x }: { x: SessionRow }) {
  if (!x.files) return T(x.run);
  return (
    <>
      <Rec path={x.files.record} label={`record of run ${x.run}`}>
        {x.run}
      </Rec>
      <Rec path={x.files.manifest} label={`manifest of run ${x.run}`}>
        manifest
      </Rec>
      <Rec path={x.files.log} label={`log of run ${x.run}`}>
        log
      </Rec>
    </>
  );
}

export function Sessions({ c }: { c: Ctx }) {
  const { s } = c;
  const v = sessionsView(c);
  if (v.kind === 'none')
    return (
      <Sec k="sessions">
        <SecHead id={s.id} k="sessions" name="Sessions" />
        <NoRecord what="session" />
      </Sec>
    );
  return (
    <Sec k="sessions">
      <SecHead
        id={s.id}
        k="sessions"
        name="Sessions"
        meta={
          <p className="prover-line">
            {T(v.counted)}
            {v.setups ? (
              <>
                {T(v.setups.words)}
                {v.setups.list.map((u, i) => (
                  <Fragment key={u.key}>
                    {i ? ', ' : null}
                    <Rec path={u.record}>
                      <b className="data">{u.h}</b> GPU-h
                    </Rec>
                  </Fragment>
                ))}
              </>
            ) : null}
          </p>
        }
      />
      <div className="prover-scroll scroll">
        <table className="prover-table prover-ses prover-stack" aria-label="Sessions, one row a session">
          <colgroup>
            <col className="prover-c-slot" />
            <col />
            <col className="prover-c-n" />
            {v.cols.map((x) => (
              <col key={x.name} className="prover-c-n" />
            ))}
          </colgroup>
          <thead>
            <tr className="prover-ses-g">
              <th colSpan={2} />
              <th className="label n">GPU-h</th>
              <th className="label n" colSpan={v.cols.length}>
                <span>GPU-s/reply</span>
              </th>
            </tr>
            <tr>
              <th className="label">Slot</th>
              <th className="label">Run</th>
              <th className="label n">
                <Term word="one-time work" label="One-time work, in the glossary">
                  One-time work
                </Term>
              </th>
              {v.cols.map((x) => (
                <th key={x.name} className="label n">
                  <Term word={x.term}>{x.name}</Term>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.rows.map((x) => (
              <tr key={x.key}>
                <td className="data" data-l="Slot">
                  {x.slot}
                </td>
                <td className="prover-run" data-l="Run">
                  <Run x={x} />
                </td>
                <td className="n data" data-l="One-time work" data-u="GPU-h">
                  {x.once}
                </td>
                {x.cells.map((cell) => (
                  <td
                    key={cell.col}
                    className="n data"
                    data-l={cell.col}
                    data-u={cell.n == null ? undefined : 'GPU-s/reply'}
                  >
                    {cell.n == null ? <span className="muted">none</span> : cell.n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.groups ? <p className="prover-sub prover-foot-note">{T(v.groups)}</p> : null}
      {v.why ? <p className="prover-sub prover-foot-note">{T(v.why)}</p> : null}
      {v.kept ? (
        <>
          <p className="prover-sub prover-foot-note">{T(v.kept.words)}</p>
          {v.kept.runs.length ? (
            <ul className="prover-kept">
              {v.kept.runs.map((x) => (
                <li key={x.key}>
                  <span className="label">{x.what}</span>
                  {T(x.run)}
                  <span className="prover-sub">{T(x.cause)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </Sec>
  );
}
