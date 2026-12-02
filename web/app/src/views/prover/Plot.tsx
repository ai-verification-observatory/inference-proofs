/* The pieces of the page's drawings (scale.ts gives the places): a grid, an axis, a square mark. A drawing is named as
   a whole (Svg, role="img"); its pieces are hidden from the reader's tools. */
import { Fragment } from 'react';
import { Svg, T } from './bits';
import { pc, type Tick } from './scale';

export function Grid({ ticks, h }: { ticks: readonly Tick[]; h: number }) {
  return ticks.map((t) => <line key={t.key} className="prover-grid-l" x1={pc(t.at)} x2={pc(t.at)} y1="0" y2={h} />);
}
export function Axis({ ticks, words }: { ticks: readonly Tick[]; words: string }) {
  return (
    <Svg h={26} label={words} cls="is-axis">
      {ticks.map((t) => (
        <Fragment key={t.key}>
          {t.words == null ? null : (
            <text className="prover-tick" x={pc(t.at)} y="12" textAnchor={t.anchor}>
              {T(t.words)}
            </text>
          )}
          <line className="prover-tick-l" x1={pc(t.at)} x2={pc(t.at)} y1="19" y2="26" />
        </Fragment>
      ))}
    </Svg>
  );
}
/* a square mark at x, hollow or solid: a nested svg places it in percent and sizes it in px */
export function MarkSq({ x, y, solid, size = 11 }: { x: number; y: number; solid: boolean; size?: number }) {
  return (
    <svg x={pc(x)} y={y - size / 2} width="1" height="1" overflow="visible" aria-hidden="true">
      <rect className={solid ? 'prover-mark is-solid' : 'prover-mark'} x={-size / 2} y="0" width={size} height={size} />
    </svg>
  );
}
