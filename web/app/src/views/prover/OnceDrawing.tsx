/* GPU time to scale (drawings.ts onceView): the one-time work, then one tick a reply up to the reply after which it is
   a set share of the total; under it one reply enlarged, in its parts, each led to its figure's column. */
import type { ReactNode } from 'react';
import { Svg, T } from './bits';
import type { Ctx } from './ctx';
import { type Lead, type OnceScale, type OnceWords, onceView } from './drawings';
import { pc } from './scale';

const H = 40;
const Z = 28;

function Scale({ t }: { t: OnceScale }) {
  return (
    <>
      <p className="prover-cap">
        <span className="label">GPU time, to scale</span>
      </p>
      <p className="prover-bar-n">
        <span className="label">
          <b>Once</b>
          {T(` ${t.once} `)}
          <span className="u">GPU-h</span>
        </span>
        <span className="label">
          {'then one tick a reply, '}
          <b>{t.per}</b>
          {' '}
          <span className="u">GPU-s</span>
          {' each'}
        </span>
      </p>
      <Svg h={H + Z + 22} label={t.label} cls="is-once">
        <rect
          className={t.ticks ? 'prover-strip' : 'prover-strip is-many'}
          x={pc(t.w0)}
          y="0.5"
          width={pc(1 - t.w0)}
          height={H - 1}
        />
        <g className="prover-ticks">
          {t.ticks?.map((n) => {
            const x = pc(t.w0 + n * t.wr);
            return <line key={n} className="prover-reply" x1={x} x2={x} y1="0" y2={H} />;
          })}
        </g>
        <rect className="prover-reply-1" x={pc(t.w0)} y="0" width={pc(t.wr)} height={H} />
        <rect className="prover-once" x="0.5" y="0.5" width={pc(t.w0)} height={H - 1} fill="url(#prover-h-once)" />
        <line className="prover-zoom" x1={pc(t.w0)} y1={H} x2="0" y2={H + Z} />
        <line className="prover-zoom" x1={pc(t.w0 + t.wr)} y1={H} x2="100%" y2={H + Z} />
        <text className="prover-zoom-t" x="0" y={H + Z + 15}>
          One reply, enlarged
        </text>
      </Svg>
    </>
  );
}
function Reply1({ t }: { t: OnceWords }) {
  return (
    <p className="prover-cap">
      <span className="label">One reply, GPU time to scale</span>
      <span className="label">
        {'nil' in t.once ? (
          T(`one-time work: ${t.once.nil}`)
        ) : (
          <>
            {T(`one-time work: ${t.once.n} `)}
            <span className="u">GPU-h</span>
          </>
        )}
      </span>
    </p>
  );
}

/* a third of the width, where a figure's column starts: a nested svg places it in percent, a gutter's share in px */
function Third({ col, children }: { col: 1 | 2; children: ReactNode }) {
  return (
    <svg className="prover-lead-l" x={pc(col / 3)} y="0" width="1" height="1" overflow="visible" aria-hidden="true">
      <g transform={`translate(${((col * 16) / 3).toFixed(2)},0)`}>{children}</g>
    </svg>
  );
}
function Leader({ l }: { l: Lead }) {
  if (!l.elbow)
    return (
      <Third col={l.col}>
        <line x1="0.5" x2="0.5" y1="34" y2="60" />
      </Third>
    );
  const { mid, y, lo, hi } = l.elbow;
  return (
    <>
      <line x1={pc(mid)} x2={pc(mid)} y1="34" y2={y} />
      <line x1={pc(lo)} x2={pc(hi)} y1={y} y2={y} />
      <Third col={l.col}>
        <line x1={((-l.col * 16) / 3).toFixed(2)} x2="0.5" y1={y} y2={y} />
        <line x1="0.5" x2="0.5" y1={y} y2="60" />
      </Third>
    </>
  );
}

export function OnceDrawing({ c }: { c: Ctx }) {
  const v = onceView(c);
  if (!v) return null;
  const { reply } = v;
  return (
    <>
      {v.top.kind === 'scale' ? <Scale t={v.top} /> : <Reply1 t={v.top} />}
      <Svg h={60} label={reply.label} cls="is-parts">
        {reply.prov != null ? (
          <rect className="prover-part is-ink" x="0" y="6" width={pc(reply.prov)} height="28" />
        ) : null}
        {reply.gen ? (
          <rect
            className="prover-part is-gen"
            x={pc(reply.gen.x)}
            y="6.5"
            width={pc(reply.gen.w)}
            height="27"
            fill="url(#prover-h-gen)"
          />
        ) : null}
        {reply.served ? <rect className="prover-part is-served" x="0" y="0" width="2" height="40" /> : null}
        <g className="prover-leaders">
          {reply.served ? <line x1="1" x2="1" y1="40" y2="60" /> : null}
          {reply.leads.map((l) => (
            <Leader key={l.col} l={l} />
          ))}
        </g>
      </Svg>
    </>
  );
}
