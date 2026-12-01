/* The drawing of one request (js/learn.js buildDraw, light, applyDraw), as React draws it: the parts laid out by
   draw.ts, each lit or unlit for the step, the brackets under what a figure measures, the times under their parts, what
   a check alters and what the verifier answers. The elements stay from step to step, so a part that lights or a bracket
   that moves does so through the style sheet's transitions; an entrance plays through the classes `play` gives. */
import { type Ref, useId, useRef } from 'react';
import { vars } from '../../lib/vars';
import { type Fx, type Geo, type Light, type Place, rng as rngOf } from './draw';
import type { Ctx, It } from './steps';

const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
const px = (n: number): string => `${n}px`;
const TSPATH = 'M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z';

/* the entrance of a step: the lines of a text arrive in reading order, the parts born on this step drop in, the
   verifier reads once */
export type Play = { prompt?: [string, string]; reply?: [string, string]; born: readonly It[]; scan: boolean };

type Props = {
  g: Geo;
  c: Ctx;
  light: Light;
  fx: Fx | null;
  hubH: number | null;
  fid: boolean;
  leading: boolean;
  still: boolean;
  play: Play | null;
  hidden: boolean;
  NP: number;
  NR: number;
  ref?: Ref<HTMLDivElement>;
};

export function Drawing({ g, c, light, fx, hubH, fid, leading, still, play, hidden, NP, NR, ref }: Props) {
  const uid = `lh${useId().replace(/[^a-z0-9]/gi, '')}`;
  const { it, small } = g;
  const W = g.W;
  const bh = g.bh;
  const lit = (id: It): boolean => light.lit.includes(id);
  const dim = (id: It): string | false => !lit(id) && 'is-dim';
  const born = (id: It): string | false => !!play?.born.includes(id) && 'is-born';
  const mid = Math.round(bh / 2) + 0.5;
  /* fidelity: the reply positions where the proved copy picks another token (an even spread: the record keeps the share) */
  const f = c.s.fidelity.percent;
  const miss = new Set<number>();
  if (f != null) {
    const m = NR - Math.round((NR * f) / 100);
    for (let i = 0; i < NR; i++) if (Math.floor(((i + 1) * m) / NR) > Math.floor((i * m) / NR)) miss.add(i);
  }
  const lead = c.s.fidelity.matched_leading_tokens != null ? Math.round(c.s.fidelity.matched_leading_tokens) : 0;
  const bars = (id: 'prompt' | 'reply') => {
    const ls = g.lines[id];
    let n = 0;
    return ls.map((line, k) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: a line of the text keeps its place
      <g key={k} className={cx('learn-tl', vars({ '--d': (k / ls.length).toFixed(3) }))}>
        {line.map((q) => {
          const i = n++;
          return (
            <rect
              key={i}
              x={q.x}
              y={q.y}
              width={q.w}
              height={q.h}
              className={id === 'reply' ? `${miss.has(i) ? 'is-miss' : ''}${i < lead ? ' is-lead' : ''}` : undefined}
            />
          );
        })}
      </g>
    ));
  };
  /* unlit text: an outlined sheet with five 1 px lines */
  const sheet = (b: { x: number; y: number; w: number; h: number }, seed: number) => {
    const r = rngOf(seed);
    const pad = Math.max(5, Math.round(b.w * 0.09));
    let d = '';
    for (let i = 0; i < 5; i++) {
      const y = b.y + Math.round((b.h * (i + 1)) / 6) + 0.5;
      d += `M${b.x + pad} ${y}H${b.x + pad + Math.round((b.w - 2 * pad) * (i === 4 ? 0.46 : 0.7 + r() * 0.3))}`;
    }
    return (
      <>
        <rect className="learn-ol" x={b.x + 0.5} y={b.y + 0.5} width={b.w - 1} height={b.h - 1} />
        <path className="learn-ol" d={d} />
      </>
    );
  };
  const tickD = (b: { x: number; y: number; w: number; h: number }, d = 5, l = small ? 5 : 9): string => {
    const a = b.x - d;
    const t = b.y - d;
    const e = b.x + b.w + d;
    const h = b.y + b.h + d;
    return `M${a} ${t + l}V${t}H${a + l}M${e - l} ${t}H${e}V${t + l}M${e} ${h - l}V${h}H${e - l}M${a + l} ${h}H${a}V${h - l}`;
  };
  /* an arrow fills the room between two parts, whatever that room is */
  const arrow = (a: It, b: It) => {
    const room = it[b].x - it[a].x - it[a].w;
    const m = room < 22 ? 2 : 8;
    const x0 = it[a].x + it[a].w + m;
    const x1 = it[b].x - m;
    const ah = room < 22 ? 2 : 5;
    return (
      <path
        className={cx('learn-ar', !(lit(a) && lit(b)) && 'is-dim')}
        data-a={a}
        data-b={b}
        d={`M${x0} ${mid}H${x1}M${x1 - ah} ${mid - ah}L${x1} ${mid}L${x1 - ah} ${mid + ah}`}
      />
    );
  };
  const O = it.once;
  const M = it.model;
  const PF = it.proof;
  const VF = it.verifier;
  const vt = small ? 3 : 5;
  /* the proof: the model's ink, a few black dashes (far fewer than the reply's) */
  const pd = Math.max(4, Math.round(PF.w * 0.16));
  const prand = rngOf(41);
  const pdash = [0, 1, 2, 3].map((i) => {
    const y = PF.y + PF.h - pd - 2 - i * (small ? 5 : 7);
    return (
      <rect
        key={i}
        x={PF.x + pd}
        y={y}
        width={Math.round((PF.w - 2 * pd) * (i === 0 ? 0.5 : 0.62 + prand() * 0.38))}
        height="2"
      />
    );
  });
  /* the verifier: the bar and three squares of the lockup, between brackets */
  const vin = { x: VF.x + vt, y: VF.y + vt, w: VF.w - 2 * vt, h: VF.h - 2 * vt };
  const ms = +((vin.w * 0.8) / 30).toFixed(3);
  const mx = +(vin.x + (vin.w - 30 * ms) / 2).toFixed(1);
  const my = +(vin.y + (vin.h - 20 * ms) / 2).toFixed(1);
  const vmark = (cls: string) => (
    <g transform={`translate(${mx} ${my}) scale(${ms})`} shapeRendering="geometricPrecision">
      <path className={cls} d={TSPATH} />
      {cls === 'learn-vm'
        ? [7, 15, 23].map((sx, n) => (
            <rect key={sx} className={cx('learn-vs', vars({ '--n': n }))} x={sx} y="6.4" width="6" height="7.2" />
          ))
        : null}
    </g>
  );
  const itCls = (id: It): string =>
    cx(
      'learn-it',
      dim(id),
      id === 'prompt' && play?.prompt && cx('is-play', vars({ '--pb': play.prompt[0], '--pd': play.prompt[1] })),
      id === 'reply' && play?.reply && cx('is-play', vars({ '--pb': play.reply[0], '--pd': play.reply[1] })),
      born(id),
      id === 'verifier' && play?.scan && 'is-scan',
    );
  const top = g.bh + (small ? 10 : 16);
  const low = (id: It): boolean => g.rows === 2 && (id === 'once' || id === 'model' || id === 'proof');
  const lab = (id: It, t: React.ReactNode, sub: string, right = false) => (
    <div
      className={cx(
        'learn-lab',
        low(id) && 'is-low',
        dim(id),
        light.off && 'is-off',
        right
          ? vars({ '--r': px(W - it[id].x - it[id].w), '--y': px(top) })
          : vars({ '--x': px(it[id].x), '--y': px(top) }),
      )}
      data-it={id}
    >
      <span>{t}</span>
      {sub ? <small>{sub}</small> : null}
    </div>
  );
  /* the brackets keep where they were when they go off: they fade there */
  const brkWas = useRef<({ top: number; x0: number; x1: number } | null)[]>([null, null]);
  const brk = [0, 1].map((n) => {
    const b = fx?.brk[n] ?? null;
    if (b) brkWas.current[n] = b;
    return { on: !!b, at: b ?? brkWas.current[n] };
  });
  const height = fx ? fx.height : hubH;
  const place = (pl: Place) => (
    <>
      <LFig t={pl.fig} />
      <span>
        {pl.lab}
        {pl.lab2 ? <small>{pl.lab2}</small> : null}
      </span>
    </>
  );
  return (
    <div
      ref={ref}
      className={cx(
        'learn-draw',
        light.subs && 'has-subs',
        fid && 'is-fid',
        leading && 'is-leading',
        g.under && 'is-under',
        still && 'is-still',
        height != null && vars({ '--dh': px(height) }),
        fx?.marginTop != null && vars({ '--dmt': px(fx.marginTop) }),
      )}
      hidden={hidden}
    >
      <svg width={W} height={bh} viewBox={`0 0 ${W} ${bh}`} shapeRendering="crispEdges" aria-hidden="true">
        <defs>
          <pattern id={uid} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1" height="6" fill="#fff" />
          </pattern>
        </defs>
        <g className={itCls('once')} data-it="once">
          <g className="learn-on">
            <rect
              x={O.x + 0.5}
              y={O.y + 0.5}
              width={O.w - 1}
              height={O.h - 1}
              fill={`url(#${uid})`}
              stroke="#fff"
              strokeDasharray="4 4"
            />
          </g>
          <g className="learn-off">
            <rect
              className="learn-ol"
              x={O.x + 0.5}
              y={O.y + 0.5}
              width={O.w - 1}
              height={O.h - 1}
              strokeDasharray="4 4"
            />
          </g>
        </g>
        <g className={itCls('prompt')} data-it="prompt">
          <g className="learn-on" fill="#fff">
            {bars('prompt')}
          </g>
          <g className="learn-off">{sheet(it.prompt, 3)}</g>
        </g>
        {arrow('prompt', 'model')}
        <g className={itCls('model')} data-it="model">
          <g className="learn-on">
            <rect className="learn-mbox" x={M.x} y={M.y} width={M.w} height={M.h} />
            <path className="learn-tw" d={tickD(M)} />
          </g>
          <g className="learn-off">
            <rect className="learn-ol" x={M.x + 0.5} y={M.y + 0.5} width={M.w - 1} height={M.h - 1} />
          </g>
        </g>
        {arrow('model', 'reply')}
        <g className={itCls('reply')} data-it="reply">
          <g className="learn-on" fill="#fff">
            {bars('reply')}
          </g>
          <g className="learn-off">{sheet(it.reply, 8)}</g>
        </g>
        {arrow('reply', 'proof')}
        <g className={itCls('proof')} data-it="proof">
          <g className="learn-on">
            <rect className="learn-mbox" x={PF.x} y={PF.y} width={PF.w} height={PF.h} />
            <g fill="#0a0b0f">{pdash}</g>
          </g>
          <g className="learn-off">
            <rect className="learn-ol" x={PF.x + 0.5} y={PF.y + 0.5} width={PF.w - 1} height={PF.h - 1} />
          </g>
        </g>
        {arrow('proof', 'verifier')}
        <g className={itCls('verifier')} data-it="verifier">
          <g className="learn-on">
            <path className="learn-tw" d={tickD(vin, vt)} />
            {vmark('learn-vm')}
          </g>
          <g className="learn-off">
            <path className="learn-ol" d={tickD(vin, vt, small ? 5 : 9)} />
            {vmark('learn-ol')}
          </g>
        </g>
      </svg>
      <div
        className={cx(
          'learn-mname',
          M.w < 110 && 'is-tight',
          g.nameFs == null && 'is-none',
          dim('model'),
          born('model'),
          vars({
            '--x': px(M.x),
            '--y': px(M.y),
            '--w': px(M.w),
            '--h': px(M.h),
            ...(g.nameFs != null ? { '--fs': px(g.nameFs) } : {}),
          }),
        )}
        data-it="model"
      >
        <b>{c.model}</b>
      </div>
      {lab(
        'once',
        <>
          One-time
          <br />
          work
        </>,
        '',
      )}
      {lab('prompt', 'Prompt', `${NP} tokens`)}
      {lab('model', lit('model') || !g.named ? 'Model' : c.model, '')}
      {lab('reply', 'Reply', `${NR} tokens`)}
      {lab('proof', 'Proof', '')}
      {lab('verifier', 'Verifier', '', true)}
      {brk.map(({ on, at }, n) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: the two brackets keep their places
          key={n}
          className={cx('learn-brk', !on && 'is-off', at && vars({ '--t': px(at.top) }))}
        >
          <i className={cx('l', at && vars({ '--x': px(at.x0), '--sx': (at.x1 - at.x0) / 100 }))} />
          <i className={cx('a', at && vars({ '--x': px(at.x0) }))} />
          <i className={cx('b', at && vars({ '--x': px(at.x1 - 2) }))} />
        </div>
      ))}
      <div className="learn-fx">
        {fx?.list ? (
          <div className={cx('learn-pfl', vars({ '--y': px(fx.list.top) }))}>
            {fx.list.places.map((pl) => (
              <p key={pl.at}>{place(pl)}</p>
            ))}
          </div>
        ) : null}
        {(fx?.cols ?? []).map((cl) => (
          <div
            key={cl.place.at}
            className={cx(
              'learn-pf',
              cl.right && 'is-r',
              vars(cl.right ? { '--r': px(cl.x), '--y': px(cl.top) } : { '--x': px(cl.x), '--y': px(cl.top) }),
            )}
          >
            {place(cl.place)}
          </div>
        ))}
        {(fx?.items ?? []).map((m, k) => {
          switch (m.t) {
            case 'lab':
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: the captions keep their order
                  key={k}
                  className={cx(
                    'learn-altlab',
                    m.wrap != null && 'is-wrap',
                    vars(
                      m.wrap != null
                        ? { '--x': '0px', '--w': px(m.wrap), '--y': px(m.y) }
                        : m.right
                          ? { '--r': '0px', '--y': px(m.y) }
                          : { '--x': px(m.x), '--y': px(m.y) },
                    ),
                  )}
                >
                  {m.text}
                </div>
              );
            case 'alt':
              return (
                <i
                  // biome-ignore lint/suspicious/noArrayIndexKey: the marks keep their order
                  key={k}
                  className={cx(
                    'learn-alt',
                    m.cyc && 'is-cyc',
                    vars({ '--x': px(m.x), '--y': px(m.y), '--w': px(m.w), '--h': px(m.h), '--n': m.n }),
                  )}
                >
                  <u className={vars({ '--w': px(m.uw), '--h': px(m.uh) })} />
                </i>
              );
            case 'line':
              return (
                <i
                  // biome-ignore lint/suspicious/noArrayIndexKey: the lines keep their order
                  key={k}
                  className={cx('learn-altln', vars({ '--x': px(m.x), '--y': px(m.y), '--h': px(m.h) }))}
                />
              );
            case 'strike':
              return (
                // biome-ignore lint/a11y/noSvgWithoutTitle: learn.js drew the cross so (the drawing is aria-hidden as a whole on its svg; this one is the old markup)
                <svg
                  // biome-ignore lint/suspicious/noArrayIndexKey: the cross keeps its order
                  key={k}
                  className={cx('learn-strike', vars({ '--x': px(m.x), '--y': px(m.y) }))}
                  width={m.w}
                  height={m.h}
                >
                  <path d={`M0 0L${m.w} ${m.h}M${m.w} 0L0 ${m.h}`} stroke="#fff" strokeWidth="2" />
                </svg>
              );
            default:
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: the answer keeps its order
                  key={k}
                  className={cx('learn-verdict', vars({ '--y': px(m.y) }))}
                >
                  {m.text}
                </div>
              );
          }
        })}
      </div>
    </div>
  );
}

/* a figure with its unit, as learn.js's figHTML printed it */
export function LFig({ t }: { t: string }) {
  const m = /^(.*?)(×| (?:ms|s|MB|GPU-h|GPU-s|%))$/.exec(String(t));
  return m ? (
    <span className="fig">
      <b>{m[1]}</b>
      {m[2] === '×' ? <i className="x">×</i> : <i>{(m[2] ?? '').trim()}</i>}
    </span>
  ) : (
    <span className="fig">
      <b>{t}</b>
    </span>
  );
}
