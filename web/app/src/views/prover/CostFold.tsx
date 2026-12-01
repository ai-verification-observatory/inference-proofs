/* Cost, one fold down (records.ts): how the figures were taken, the two sides as a table, the replies served at once,
   and each figure's record. */
import type { ReactNode } from 'react';
import { cx, html, Kv, Out, Rec, Svg, T, Term } from './bits';
import { bareView, foldLines } from './costing';
import type { Ctx } from './ctx';
import { commitWords, conditions, ladder, records, sidesTable } from './records';
import { pc } from './scale';
import { Html } from './shared';

/* the lines of the fold that need no row of the view: the one-time work's share, why the sides have no figure */
function Lines({ c }: { c: Ctx }) {
  const v = foldLines(c);
  return (
    <>
      {v.plateau ? (
        <div>
          <dt className="label">One-time work</dt>
          <dd>
            {T(v.plateau.share)}
            <b className="data">{v.plateau.marks}</b>
            {T(` replies on${v.plateau.record ? ' (' : ''}`)}
            {v.plateau.record ? (
              <>
                <Rec path={v.plateau.record} label="record of the reply after which one-time work is a set share" />
                {')'}
              </>
            ) : null}
          </dd>
        </div>
      ) : null}
      <Kv k="Reading the prompt, writing the reply">{v.sidesWhy ? T(v.sidesWhy) : null}</Kv>
    </>
  );
}

function Commit({ c, x, name }: { c: Ctx; x: string | null; name: string }): ReactNode {
  if (!x) return null;
  return (
    <>
      {`, ${name} `}
      <Out href={`${c.view.repository}/commit/${x}`}>
        <code>{commitWords(x)}</code>
      </Out>
    </>
  );
}

function Conditions({ c }: { c: Ctx }) {
  const v = conditions(c);
  const w = v.writing;
  return (
    <dl className="prover-said is-flat">
      <Kv k="Serving">
        {v.serving ? (
          <>
            {T(v.serving.words)}
            {v.serving.run ? (
              <>
                <Rec path={v.serving.run.path}>{v.serving.run.name}</Rec>
                {')'}
              </>
            ) : null}
          </>
        ) : null}
      </Kv>
      <Kv k="Proving">
        {v.proving ? (
          <>
            {T(v.proving.before)}
            <Term word="whole session">whole sessions</Term>
            {T(v.proving.after)}
          </>
        ) : null}
      </Kv>
      <Kv k="Split">{v.split ? T(v.split) : null}</Kv>
      {w ? (
        <div>
          <dt className="label">Writing</dt>
          <dd>
            {w.html ? <Html as="span" html={html(w.html, c.s.id)} /> : null}
            {w.html && w.fig ? ' · ' : null}
            {w.fig ? (
              <>
                <b className="data">{w.fig.n}</b> <span className="muted">{T(w.fig.tail)}</span>
              </>
            ) : null}
          </dd>
        </div>
      ) : null}
      <Lines c={c} />
      <Kv k="Verifying">
        {v.verifying ? (
          <>
            <code>{v.verifying.program}</code>
            {T(v.verifying.words)}
          </>
        ) : null}
      </Kv>
      <Kv k="Proof size">
        {v.size ? (
          <>
            {T(v.size.words)}
            <code>{v.size.files}</code>
          </>
        ) : null}
      </Kv>
      <Kv k="Ran on">
        {v.ran ? (
          <>
            {T(v.ran.providers)}
            {v.ran.image ? (
              <>
                {', image '}
                <code>{v.ran.image}</code>
              </>
            ) : null}
            <Commit c={c} x={v.ran.harness} name="harness" />
            <Commit c={c} x={v.ran.adapter} name="adapter" />
          </>
        ) : null}
      </Kv>
      <Kv k={T(`${c.gpu} price`)}>
        {v.price ? (
          <>
            <b className="data">{v.price.n}</b> <span className="muted">{T(v.price.words)}</span>
          </>
        ) : null}
      </Kv>
    </dl>
  );
}

/* a prover the view holds no row for: what the card's record says of its runs */
function Bare({ c }: { c: Ctx }) {
  const v = bareView(c);
  return (
    <dl className="prover-said is-flat">
      <Lines c={c} />
      <Kv k="Prove GPU utilisation">
        {v.util == null ? null : (
          <>
            <b className="data">{v.util}</b> <span className="muted">{T(v.utilWords)}</span>
          </>
        )}
      </Kv>
      <Kv k="Prove peak GPU memory">
        {v.mem == null ? null : (
          <>
            <b className="data">{v.mem}</b> <span className="muted">{T(v.memWords)}</span>
          </>
        )}
      </Kv>
      <Kv k="Ran on">{T(v.ran)}</Kv>
    </dl>
  );
}

function SidesTable({ c }: { c: Ctx }) {
  const v = sidesTable(c);
  if (!v) return null;
  return (
    <>
      <h3 className="d prover-h4">{T(v.head)}</h3>
      <div className="prover-scroll scroll">
        <table
          className="prover-table prover-sdt prover-stack"
          aria-label="Reading the prompt and writing the reply, one row each"
        >
          <thead>
            <tr>
              <th className="label">
                <span className="sr">Part of the reply</span>
              </th>
              {v.cols.map((x) => (
                <th key={x.name} className="label n">
                  {x.name}
                  <span>{x.unit}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                {r.cells.map((x) =>
                  x.n == null ? (
                    <td key={x.l} className="n" data-l={x.l}>
                      <span className="muted">none</span>
                    </td>
                  ) : (
                    <td key={x.l} className="n data" data-l={x.l} data-u={x.u}>
                      {x.n}
                      {x.range ? <span className="prover-sub">{T(x.range)}</span> : null}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.cause ? <p className="prover-sub prover-foot-note">{T(v.cause)}</p> : null}
    </>
  );
}

function Ladder({ c }: { c: Ctx }) {
  const v = ladder(c);
  if (!v) return null;
  return (
    <>
      <h3 className="d prover-h4">{T(v.head)}</h3>
      <table className="prover-table prover-ladder" aria-label="Replies served at once, one row a load">
        <thead>
          <tr>
            <th className="label n">Concurrent requests</th>
            <th className="label n">
              Rate<span>replies/GPU-s</span>
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {v.loads.map((l) => (
            <tr key={l.key} className={l.full ? 'is-full' : undefined}>
              <td className="n data">
                {T(l.n)}
                {l.full ? <span className="prover-sub">full load</span> : null}
              </td>
              <td className="n data">{l.rate}</td>
              <td>
                <Svg h={14} label={`${l.rate} replies per GPU-second`}>
                  <rect className={cx('prover-grow', l.full && 'is-white')} x="0" y="2" width={pc(l.w)} height="10" />
                </Svg>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Records({ c }: { c: Ctx }) {
  const list = records(c);
  if (!list) return null;
  return (
    <>
      <h3 className="d prover-h4">Each figure’s record</h3>
      <div className="prover-scroll scroll">
        <table className="prover-table prover-rec prover-stack" aria-label="Each figure’s record, one row a figure">
          <thead>
            <tr>
              <th className="label">Figure</th>
              <th className="label n">Value</th>
              <th className="label">Unit</th>
              <th className="label">Range</th>
              <th className="label n">n</th>
              <th className="label">Scope</th>
              <th className="label">Grade</th>
              <th className="label">Tier</th>
              <th className="label">Record</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.key}>
                <th scope="row">{T(r.name)}</th>
                <td className="n data" data-l="Value">
                  {r.n ?? <span className="muted">{T(r.nil)}</span>}
                </td>
                <td className="muted" data-l="Unit">
                  {r.unit}
                </td>
                <td className="muted data" data-l="Range">
                  {r.range ? T(r.range) : ''}
                </td>
                <td className="n data" data-l="n">
                  {r.count}
                </td>
                <td className="muted" data-l="Scope">
                  {T(r.scope)}
                </td>
                <td className="muted" data-l="Grade">
                  {T(r.grade)}
                </td>
                <td className="muted" data-l="Tier">
                  {T(r.tier)}
                </td>
                <td data-l="Record">{r.source ? <Rec path={r.source} label={`record of ${r.name}`} /> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function CostFold({ c }: { c: Ctx }) {
  return (
    <>
      {c.row && c.vr ? <Conditions c={c} /> : <Bare c={c} />}
      <SidesTable c={c} />
      <Ladder c={c} />
      <Records c={c} />
    </>
  );
}
