/* Cost, one fold down, the first list (records.ts conditions): how the figures were taken (the serving run, the proving
   sessions, the split, writing, the verifier, the files of a proof, where it ran, the GPU's price), or for a prover the
   view holds no row for, what the card's record says of its runs; and with either, from which reply the one-time work
   is a set share of the total and why the two sides have no figure. */
import type { ReactNode } from 'react';
import { Html } from '../../frame/Html';
import { html, Kv, Out, Rec, T, Term } from './bits';
import { bareView, foldLines } from './costing';
import type { Ctx } from './ctx';
import { commitWords, conditions } from './records';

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

export function Conditions({ c }: { c: Ctx }) {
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
export function Bare({ c }: { c: Ctx }) {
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
