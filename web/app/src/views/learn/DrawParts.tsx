/* The pieces of the drawing's svg: an unlit text's sheet, the corners around a part, an arrow between two parts, the
   verifier's mark. Where each stands is the style sheet's (learn.css, the drawing's arithmetic). */
import { vars } from '../../lib/vars';

/* unlit text: an outlined sheet with five 1 px lines */
const LINES = ['l0', 'l1', 'l2', 'l3', 'l4'] as const;
export function Sheet() {
  return (
    <>
      <rect className="learn-ol learn-sho" />
      {LINES.map((l, i) => (
        <rect key={l} className={`learn-shl learn-shl${i}`} />
      ))}
    </>
  );
}

/* the corners around a part: at 9 px, or 5 on a narrow drawing */
export function Ticks({ k, cls }: { k: 'm' | 'v'; cls: string }) {
  return (
    <g className="learn-tks" data-k={k}>
      {[9, 5].map((l) => (
        <g key={l} className={`learn-tl${l}`}>
          <path className={`${cls} learn-c1`} d={`M0 ${l}V0H${l}`} />
          <path className={`${cls} learn-c2`} d={`M-${l} 0H0V${l}`} />
          <path className={`${cls} learn-c3`} d={`M0 -${l}V0H-${l}`} />
          <path className={`${cls} learn-c4`} d={`M${l} 0H0V-${l}`} />
        </g>
      ))}
    </g>
  );
}

/* an arrow fills the room between two parts, whatever that room is */
export function Arrow({ a, b, dim }: { a: string; b: string; dim: boolean }) {
  return (
    <g className={dim ? 'learn-arw is-dim' : 'learn-arw'} data-a={a} data-b={b}>
      <rect className="learn-ars" />
      <path className="learn-ar learn-ah5" d="M-5 -5L0 0L-5 5" />
      <path className="learn-ar learn-ah2" d="M-2 -2L0 0L-2 2" />
    </g>
  );
}

/* the verifier: the bar and three squares of the lockup, between brackets; the squares read in turn when lit */
const TSPATH = 'M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z';
export function VMark({ lit }: { lit: boolean }) {
  return (
    <g className="learn-vg" shapeRendering="geometricPrecision">
      <path className={lit ? 'learn-vm' : 'learn-ol'} d={TSPATH} />
      {lit
        ? [7, 15, 23].map((sx, n) => (
            <rect key={sx} className={`learn-vs ${vars({ '--n': n })}`} x={sx} y="6.4" width="6" height="7.2" />
          ))
        : null}
    </g>
  );
}

/* the proof's dashes */
const DASHES = ['d0', 'd1', 'd2', 'd3'] as const;
export function Dashes() {
  return (
    <g fill="#0a0b0f">
      {DASHES.map((d, i) => (
        <rect key={d} className={`learn-pdh learn-pdh${i}`} />
      ))}
    </g>
  );
}
