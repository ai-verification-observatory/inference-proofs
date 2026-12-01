/* Cost's two log-scale drawings (drawings.ts): proving vs serving, reading the prompt and writing the reply; and tokens
   per second, proved and served, the two figures on one decimal point. */

import { cx } from '../../lib/cx';
import { FigOf, Rule, Svg, T } from './bits';
import type { Ctx } from './ctx';
import { type RateRow, type SideRow, sidesView, tokensView } from './drawings';
import { Axis, Grid, MarkSq } from './Plot';
import { useLit } from './Sec';
import { pc, type Tick } from './scale';

function Side({ x, ticks }: { x: SideRow; ticks: readonly Tick[] }) {
  const lit = useLit();
  const part = x.key === 'all' ? 'proving' : undefined;
  return (
    <div className={cx('prover-side', `is-${x.key}`, lit(part) && 'is-lit')} data-part={part}>
      <p className="prover-side-n">
        <span className="d">{x.name}</span>
        {x.gloss ? <span className="prover-sub">{T(x.gloss)}</span> : null}
      </p>
      <p className="prover-side-x">
        <FigOf o={x.x} kind="x" cls="is-m" />
        <span className="prover-sub">{T(x.span)}</span>
      </p>
      <dl className="prover-side-k">
        <div>
          <dt>
            <i className="prover-key" />
            served
          </dt>
          <dd className="data">{x.served}</dd>
        </div>
        <div>
          <dt>
            <i className="prover-key is-solid" />
            proving
          </dt>
          <dd className="data">{x.proving}</dd>
        </div>
      </dl>
      <Svg h={44} label={x.label}>
        <Grid ticks={ticks} h={44} />
        <line className="prover-span prover-grow" x1={pc(x.a)} x2={pc(x.b)} y1="22" y2="22" />
        <MarkSq x={x.a} y={22} solid={false} />
        <MarkSq x={x.b} y={22} solid />
      </Svg>
    </div>
  );
}

export function SidesBlock({ c }: { c: Ctx }) {
  const v = sidesView(c);
  if (!v) return null;
  return (
    <div className="prover-block prover-sides">
      <p className="prover-cap">
        <span className="label">
          <Rule section="figures" item="proving">
            Proving vs serving
          </Rule>
          {', reading and writing'}
        </span>
        <span className="label">log scale</span>
      </p>
      <div className="prover-side is-axis">
        <span />
        <span />
        <span className="label prover-side-u">
          <span className="u">GPU-s</span>
        </span>
        <Axis ticks={v.ticks} words="GPU-seconds per reply, log scale" />
      </div>
      {v.rows.map((x) => (
        <Side key={x.key} x={x} ticks={v.ticks} />
      ))}
      <p className="prover-sub prover-foot-note">{T(v.foot)}</p>
    </div>
  );
}

function Rate({ x, unit, ticks }: { x: RateRow; unit: string; ticks: readonly Tick[] | null }) {
  return (
    <div className={x.solid ? 'prover-rate is-me' : 'prover-rate'}>
      <p className="d">{x.key}</p>
      <p className="prover-rate-f">
        {x.fig ? (
          <span className="fig is-m">
            <b className="prover-whole">
              {x.fig.room.map((r) => (
                <span key={r.key} aria-hidden="true">
                  {r.w}
                </span>
              ))}
              <span>{x.fig.whole}</span>
            </b>
            {x.fig.frac ? <b>{x.fig.frac}</b> : null}
            <i>{unit}</i>
          </span>
        ) : (
          <span className="fig is-nil">
            <b>not measured</b>
          </span>
        )}
      </p>
      {x.plot && ticks ? (
        <Svg h={52} label={x.plot.label}>
          <rect
            className="prover-gap"
            x={pc(x.plot.gap[0])}
            y="0"
            width={pc(x.plot.gap[1] - x.plot.gap[0])}
            height="52"
          />
          <Grid ticks={ticks} h={52} />
          <MarkSq x={x.plot.at} y={26} solid={x.solid} />
        </Svg>
      ) : (
        <span />
      )}
    </div>
  );
}

export function TokensBlock({ c }: { c: Ctx }) {
  const v = tokensView(c);
  const ticks = v.scale?.ticks ?? null;
  return (
    <div className="prover-block prover-rates">
      <p className="prover-cap">
        <span className="label">
          <Rule section="figures" item="rate">
            Tokens per second
          </Rule>
        </span>
        {ticks ? (
          <span className="label">
            <span className="u">tokens/s</span>
            {T(` per ${c.gpu}, log scale`)}
          </span>
        ) : null}
      </p>
      {ticks ? (
        <div className="prover-rate is-axis">
          <span />
          <span />
          <Axis ticks={ticks} words={`tokens per second per ${c.gpu}, log scale`} />
        </div>
      ) : null}
      {v.rows.map((x) => (
        <Rate key={x.key} x={x} unit={v.unit} ticks={ticks} />
      ))}
      {v.foot ? <p className="prover-sub prover-foot-note">{T(v.foot)}</p> : null}
    </div>
  );
}
