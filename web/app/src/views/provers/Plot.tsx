/* On two axes, a model's plot: its scale, its lines, its marks and their names, placed by ./place.ts; on two measures,
   the guide of the mark pointed at and its two values on the axes. */
import { Fragment, useRef } from 'react';
import { prover } from '../../app/addr';
import { go } from '../../app/nav';
import { Card, ink, useCardWorld } from '../../card';
import { shortModel } from '../../card/model';
import { ProverCard } from '../../frame/ProverCard';
import { Fig } from '../../frame/pieces';
import { vars } from '../../lib/vars';
import { smallValues } from './first';
import { lowInWindow } from './measure';
import type { Tick } from './measures';
import { clamp } from './model';
import { type Option, usePicker } from './Picker';
import { inked } from './parts';
import { place, type Sizes, type Spot } from './place';
import { type Column, type Frame, type Guide, type Mark, yAt } from './plots';

const px = (n: number): string => `${n}px`;
type Handlers = {
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
};

export function Plot({
  c,
  i,
  f,
  sizes,
  ticks,
  facet,
  guide,
  setGuide,
}: {
  c: Column;
  i: number;
  f: Frame;
  sizes: Sizes;
  ticks: Tick[];
  facet: boolean;
  guide: Guide | null;
  setGuide: (g: Guide | null) => void;
}) {
  const w = useCardWorld();
  const { Hh } = f;
  const { W } = c;
  const placed = place(c, f, sizes, facet);
  /* on two measures, the values come with the pointer (or the focus), on the axes */
  const on = (m: Mark): Handlers =>
    facet
      ? {
          onPointerEnter: () => setGuide(m.guide),
          onPointerLeave: () => setGuide(null),
          onFocus: () => setGuide(m.guide),
          onBlur: () => setGuide(null),
        }
      : {};
  const tv = smallValues(W) ? 'var(--text-d-xs)' : 'var(--text-d-s)';
  const cls = `provers-plot${c.void ? ' is-void' : ''}${c.none ? ' is-none' : ''} ${vars({ '--i': i, '--tv': tv })} ${inked(ink(w, c.r))}`;
  return (
    <figure className={cls} aria-label={shortModel(c.r.model)}>
      <div className="provers-yax" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t.t} className={vars({ '--provers-y': px(yAt(f, t.at)) })}>
            {t.t}
          </span>
        ))}
      </div>
      {ticks.map((t) => (
        <i
          key={t.t}
          className={`provers-gl${t.at === 0 ? ' is-foot' : ''} ${vars({ '--provers-y': px(yAt(f, t.at)) })}`}
        />
      ))}
      <svg className="provers-lines" aria-hidden="true" viewBox={`0 0 ${W} ${Hh}`} width={W} height={Hh}>
        {placed.lines.map((l) => (
          <line key={l.key} className={l.cls} x1={l.x1} x2={l.x2} y1={l.y1} y2={l.y2} />
        ))}
        {c.none ? null : (
          <g className="provers-guide">
            {guide ? (
              <>
                <line x1={f.G} x2={guide.px} y1={guide.py} y2={guide.py} />
                <line x1={guide.px} x2={guide.px} y1={guide.py} y2={Hh} />
              </>
            ) : null}
          </g>
        )}
      </svg>
      {c.xts.map((x) => (
        <span
          key={x.t}
          className={`provers-xt${x.at === 'mid' ? '' : ` is-${x.at}`} ${vars({ '--provers-x': px(x.x) })}`}
          aria-hidden="true"
        >
          {x.t}
        </span>
      ))}
      {c.none ? (
        <div className="provers-void">
          <span className="d">No prover run yet</span>
        </div>
      ) : null}
      {c.marks.map((m) => {
        const spot = placed.marks[m.key] ?? { left: m.px, top: m.py, tx: 0, ty: 0, left2: false, bare: false };
        return m.kind === 'one' ? (
          <OneMark key={m.key} m={m} spot={spot} facet={facet} on={on(m)} />
        ) : (
          <GroupMark key={m.key} m={m} spot={spot} facet={facet} on={on(m)} model={c.r.model} />
        );
      })}
      {guide ? (
        <>
          <span
            className={`provers-flag ${vars({ '--provers-x': px(clamp(f.G + 34, guide.px, W - 34)) })}`}
            aria-hidden="true"
          >
            {guide.xt}
          </span>
          {/* the value going up ends at the scale's labels, and starts at the page margin when it is longer */}
          <span className={`provers-flagy ${vars({ '--provers-y': px(guide.py) })}`} aria-hidden="true">
            <span className="provers-flag is-y">{guide.yt}</span>
          </span>
        </>
      ) : null}
    </figure>
  );
}

/* where a mark stands, and its name off it */
const spotCls = (s: Spot): { pos: string; tag: string } => ({
  pos: vars({ '--provers-x': px(s.left), '--provers-y': px(s.top) }),
  tag: vars({ '--provers-tx': px(s.tx), '--provers-ty': px(s.ty) }),
});

/* one prover: its dot (a button that opens its page) and its small card, with its value by model */
function OneMark({
  m,
  spot,
  facet,
  on,
}: {
  m: Extract<Mark, { kind: 'one' }>;
  spot: Spot;
  facet: boolean;
  on: Handlers;
}) {
  const plate = useRef<HTMLElement | null>(null);
  const s = m.on.s;
  const k = spotCls(spot);
  return (
    <div
      className={`provers-mk${s.passed ? ' is-passed' : ''}${spot.bare ? ' is-bare' : ''} ${k.pos}`}
      data-id={s.id}
      {...on}
    >
      <button
        type="button"
        className="provers-dot"
        data-dot={s.id}
        aria-label={m.label}
        onClick={() => go(prover(s.id), { from: plate.current })}
      />
      <div className={`provers-tag${spot.left2 ? ' is-left' : ''} ${k.tag}`}>
        <ProverCard
          system={s}
          size="plate"
          live={false}
          aria-hidden="true"
          ref={(h) => {
            plate.current = h?.el ?? null;
          }}
        />
        {facet ? null : (
          <span className="provers-tv">
            <Fig text={m.text[0] ?? ''} />
          </span>
        )}
      </div>
    </div>
  );
}

const GROUP_PASSED = { all: ' is-passed', some: ' is-mixed', none: '' } as const;

/* several provers at one place: a square with their number, one line in place of their names, their small cards in a
   list one gesture down */
function GroupMark({
  m,
  spot,
  facet,
  on,
  model,
}: {
  m: Extract<Mark, { kind: 'group' }>;
  spot: Spot;
  facet: boolean;
  on: Handlers;
  model: string;
}) {
  const btn = useRef<HTMLButtonElement | null>(null);
  const k = m.list.length;
  const said = `${k} provers`;
  const pk = usePicker({
    options: () =>
      m.list.map(
        (x): Option => ({
          kind: 'item',
          id: x.s.id,
          on: false,
          node: <Card kind="prover" data={x.s} size="mini" live={false} />,
        }),
      ),
    onPick: (id) => go(prover(id), { from: btn.current }),
    cards: true,
    up: () => lowInWindow(btn.current, m.py),
    label: `${said} on ${shortModel(model)}`,
  });
  const c = spotCls(spot);
  return (
    <div
      className={`provers-mk is-group${GROUP_PASSED[m.passed]}${spot.bare ? ' is-bare' : ''} ${c.pos}`}
      data-id={m.key}
      data-ids={m.list.map((x) => x.s.id).join(' ')}
      {...on}
    >
      <button
        type="button"
        className="provers-dot provers-gdot"
        aria-label={m.label}
        {...pk.button}
        ref={(n) => {
          btn.current = n;
          pk.button.ref(n);
        }}
      >
        {k}
      </button>
      {/* the line is the square's to the eye: a click on it is one on the square (it is hidden from the reader) */}
      <div
        className={`provers-tag is-line${spot.left2 ? ' is-left' : ''} ${c.tag}`}
        aria-hidden="true"
        onClick={() => {
          btn.current?.focus({ preventScroll: true });
          pk.toggle();
        }}
      >
        <span className="provers-gn">{said}</span>
        {facet ? null : (
          <span className="provers-tv">
            {m.text.map((t, j) => (
              <Fragment key={t}>
                {j ? <span className="label">to</span> : null}
                <Fig text={t} />
              </Fragment>
            ))}
          </span>
        )}
      </div>
      {pk.list}
    </div>
  );
}
