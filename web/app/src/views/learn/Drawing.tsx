/* The drawing of one request (js/learn.js buildDraw, light, applyDraw), as React draws it: each part lit or unlit for
   the step, the brackets under what a figure measures, the times under their parts, what a check alters and what the
   verifier answers. Where each stands, and how large, is the style sheet's (css/learn.css, "the drawing's
   arithmetic"): the markup holds what the drawing shows and the values the style sheet cannot know (draw.ts), never a
   size, so the page drawn on the server is the page at every size and hydration moves nothing.

   The elements stay from step to step, so a part that lights or a bracket that moves does so through the style sheet's
   transitions; an entrance plays through the classes `play` gives. A text is a grid of its measure's columns (the
   rulers give each column its width, the tokens take their places in reading order), so its lines break where
   learn.js broke them at every height. */
import { type Ref, useId, useRef } from 'react';
import { vars } from '../../lib/vars';
import { breaks, drawing, modelName, type Place, placeWidth, rng, type Text } from './draw';
import { ALLP, type Ctx, type It, type Span, type Step } from './steps';

const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');
const TSPATH = 'M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z';

/* the entrance of a step: the lines of a text arrive in reading order, the parts born on this step drop in, the
   verifier reads once */
export type Play = { prompt?: [string, string]; reply?: [string, string]; born: readonly It[]; scan: boolean };
/* what a check alters, and what the verifier answers (CHECK_DRAW, the check's state, the leading tokens) */
export type Check = {
  alt: 'model' | 'prompt' | 'reply' | null;
  strike: boolean;
  verdict: string | null;
  /* the line of the fidelity check: its leading tokens */
  lead: string | null;
};

type Props = {
  c: Ctx;
  /* the step, or null on the hub (every part lit, no figure under it) */
  st: Step | null;
  places: readonly Place[] | null;
  ptag: string;
  check: Check | null;
  fid: boolean;
  leading: boolean;
  still: boolean;
  play: Play | null;
  hidden: boolean;
  NP: number;
  NR: number;
  ref?: Ref<HTMLDivElement>;
};

/* the token a check alters in the prompt, and the three it alters in turn in the reply (learn.js applyDraw) */
const MARK_SEED = { prompt: 7, reply: 5 } as const;
const altered = (NP: number, NR: number): { prompt: number; reply: number[] } => ({
  prompt: Math.floor(NP * (0.3 + rng(MARK_SEED.prompt)() * 0.3)),
  reply: [0, Math.floor(NR * (0.35 + rng(MARK_SEED.reply)() * 0.3)), NR - 1],
});
/* the lines of a text arrive in reading order: a token's delay is its share of the text, in 40 steps */
const DELAYS = 40;

export function Drawing({ c, st, places, ptag, check, fid, leading, still, play, hidden, NP, NR, ref }: Props) {
  const uid = `lh${useId().replace(/[^a-z0-9]/gi, '')}`;
  const D = drawing(NP, NR);
  const hub = st == null;
  const lit: readonly It[] = st ? st.lit : ALLP;
  const on = (id: It): boolean => lit.includes(id);
  const off = !!st && st.labels === false;
  const dim = (id: It): string | false => !on(id) && 'is-dim';
  const born = (id: It): string | false => !!play?.born.includes(id) && 'is-born';
  /* fidelity: the reply positions where the proved copy picks another token (an even spread: the record keeps the share) */
  const f = c.s.fidelity.percent;
  const miss = new Set<number>();
  if (f != null) {
    const m = NR - Math.round((NR * f) / 100);
    for (let i = 0; i < NR; i++) if (Math.floor(((i + 1) * m) / NR) > Math.floor((i * m) / NR)) miss.add(i);
  }
  const lead = c.s.fidelity.matched_leading_tokens != null ? Math.round(c.s.fidelity.matched_leading_tokens) : 0;
  const alt = altered(NP, NR);
  const itCls = (id: It): string =>
    cx(
      'learn-it',
      dim(id),
      id === 'prompt' && play?.prompt && cx('is-play', vars({ '--pb': play.prompt[0], '--pd': play.prompt[1] })),
      id === 'reply' && play?.reply && cx('is-play', vars({ '--pb': play.reply[0], '--pd': play.reply[1] })),
      born(id),
      id === 'verifier' && play?.scan && 'is-scan',
    );
  const text = (t: Text) => (
    <div key={t.id} className={cx(itCls(t.id), 'learn-txt')} data-it={t.id}>
      <div className={`learn-on learn-tg learn-tg-${t.id}`}>
        {Array.from({ length: D.rulers }, (_, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a ruler is its column
          <i key={`r${k}`} className={cx('learn-tr', vars({ '--k': k }))} />
        ))}
        {t.lens.map((len, i) => {
          const mark = check?.alt === t.id && (t.id === 'prompt' ? (i === alt.prompt ? 0 : -1) : alt.reply.indexOf(i));
          return (
            <i
              // biome-ignore lint/suspicious/noArrayIndexKey: a token keeps its place in the text
              key={i}
              className={cx(
                'learn-tok',
                vars({ '--d': Math.floor((i * DELAYS) / t.lens.length) / DELAYS }),
                t.id === 'reply' && miss.has(i) && 'is-miss',
                t.id === 'reply' && i < lead && 'is-lead',
                typeof mark === 'number' && mark >= 0 && 'has-alt',
              )}
              data-l={len}
              data-br={breaks(i) ? '' : undefined}
            >
              {typeof mark === 'number' && mark >= 0 ? (
                <i className={cx('learn-alt', t.id === 'reply' && 'is-cyc', vars({ '--n': mark }))}>
                  <u />
                </i>
              ) : null}
            </i>
          );
        })}
      </div>
    </div>
  );
  /* unlit text: an outlined sheet with five 1 px lines */
  const sheet = () => (
    <>
      <rect className="learn-ol learn-sho" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} className={`learn-shl learn-shl${i}`} />
      ))}
    </>
  );
  /* the corners around a part (learn.js tick): at 9 px, or 5 on a narrow drawing */
  const ticks = (k: 'm' | 'v', cls: string) => (
    <g className="learn-tks" data-k={k}>
      {[9, 5].map((l) => (
        <g key={l} className={`learn-tl${l}`}>
          <path className={cx(cls, 'learn-c1')} d={`M0 ${l}V0H${l}`} />
          <path className={cx(cls, 'learn-c2')} d={`M-${l} 0H0V${l}`} />
          <path className={cx(cls, 'learn-c3')} d={`M0 -${l}V0H-${l}`} />
          <path className={cx(cls, 'learn-c4')} d={`M${l} 0H0V-${l}`} />
        </g>
      ))}
    </g>
  );
  /* an arrow fills the room between two parts, whatever that room is */
  const arrow = (a: It, b: It) => (
    <g className={cx('learn-arw', !(on(a) && on(b)) && 'is-dim')} data-a={a} data-b={b}>
      <rect className="learn-ars" />
      <path className="learn-ar learn-ah5" d="M-5 -5L0 0L-5 5" />
      <path className="learn-ar learn-ah2" d="M-2 -2L0 0L-2 2" />
    </g>
  );
  /* the verifier: the bar and three squares of the lockup, between brackets */
  const vmark = (cls: string) => (
    <g className="learn-vg" shapeRendering="geometricPrecision">
      <path className={cls} d={TSPATH} />
      {cls === 'learn-vm'
        ? [7, 15, 23].map((sx, n) => (
            <rect key={sx} className={cx('learn-vs', vars({ '--n': n }))} x={sx} y="6.4" width="6" height="7.2" />
          ))
        : null}
    </g>
  );
  const lab = (id: It, t: React.ReactNode, sub: string) => (
    <div className={cx('learn-lab', dim(id), off && 'is-off')} data-it={id}>
      {t}
      {sub ? <small>{sub}</small> : null}
    </div>
  );
  /* the brackets keep where they were when they go off: they fade there */
  const brkWas = useRef<(Span | null)[]>([null, null]);
  const brk = [0, 1].map((n) => {
    const b = st?.brk[n] ?? null;
    if (b) brkWas.current[n] = b;
    return { on: !!b, at: b ?? brkWas.current[n] };
  });
  const place = (pl: Place) => (
    <>
      <LFig t={pl.fig} />
      <span>
        {pl.lab}
        {pl.lab2 ? <small>{pl.lab2}</small> : null}
      </span>
    </>
  );
  /* what the style sheet reads of this step: the widths of its times, the lengths of its captions */
  const pv: Record<`--${string}`, string | number> = {};
  (places ?? []).forEach((p, n) => {
    pv[`--tw${n + 1}`] = `${placeWidth(p, false)}px`;
    pv[`--tw${n + 1}-ph`] = `${placeWidth(p, true)}px`;
  });
  const caption =
    check?.alt === 'prompt'
      ? '1 token altered'
      : check?.alt === 'reply'
        ? '1 token altered, in turn'
        : check?.alt === 'model'
          ? '1 weight altered'
          : check?.strike
            ? 'Taken away'
            : null;
  if (ptag) pv['--nc-pt'] = ptag.length;
  if (caption) pv['--nc-lb'] = caption.length;
  if (check?.verdict) pv['--nc-vd'] = check.verdict.length;
  const leadLine = check?.lead ? `${check.lead} leading tokens match, on average` : null;
  if (leadLine) pv['--nc-fd'] = leadLine.length;
  const fxs = [
    ptag && 'pt',
    caption && 'lb',
    check?.alt && `alt-${check.alt}`,
    check?.strike && 'strike',
    leadLine && 'fd',
    check?.verdict && 'vd',
  ].filter(Boolean);
  const M = c.model;
  return (
    <div
      ref={ref}
      className={cx(
        'learn-draw',
        D.cls,
        modelName(M),
        vars(pv),
        fid && 'is-fid',
        leading && 'is-leading',
        still && 'is-still',
      )}
      data-lit={lit.join(' ')}
      data-subs={hub || st?.subs ? '' : undefined}
      data-labels={off ? 'off' : undefined}
      data-brk={st?.brk.length ? '' : undefined}
      data-np={places?.length || undefined}
      data-p1={places?.[0]?.at}
      data-p2={places?.[1]?.at}
      data-fx={fxs.length ? fxs.join(' ') : undefined}
      hidden={hidden}
    >
      <svg aria-hidden="true" shapeRendering="crispEdges">
        <defs>
          <pattern id={uid} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1" height="6" fill="#fff" />
          </pattern>
        </defs>
        <g className={itCls('once')} data-it="once">
          <g className="learn-on">
            <rect className="learn-ob" fill={`url(#${uid})`} stroke="#fff" strokeDasharray="4 4" />
          </g>
          <g className="learn-off">
            <rect className="learn-ol learn-ob" strokeDasharray="4 4" />
          </g>
        </g>
        <g className={itCls('prompt')} data-it="prompt">
          <g className="learn-off">{sheet()}</g>
        </g>
        {arrow('prompt', 'model')}
        <g className={itCls('model')} data-it="model">
          <g className="learn-on">
            <rect className="learn-mbox learn-mb" />
            {ticks('m', 'learn-tw')}
          </g>
          <g className="learn-off">
            <rect className="learn-ol learn-mo" />
          </g>
        </g>
        {arrow('model', 'reply')}
        <g className={itCls('reply')} data-it="reply">
          <g className="learn-off">{sheet()}</g>
        </g>
        {arrow('reply', 'proof')}
        <g className={itCls('proof')} data-it="proof">
          <g className="learn-on">
            <rect className="learn-mbox learn-fb" />
            <g fill="#0a0b0f">
              {[0, 1, 2, 3].map((i) => (
                <rect key={i} className={`learn-pdh learn-pdh${i}`} />
              ))}
            </g>
          </g>
          <g className="learn-off">
            <rect className="learn-ol learn-fo" />
          </g>
        </g>
        {arrow('proof', 'verifier')}
        <g className={itCls('verifier')} data-it="verifier">
          <g className="learn-on">
            {ticks('v', 'learn-tw')}
            {vmark('learn-vm')}
          </g>
          <g className="learn-off">
            {ticks('v', 'learn-ol')}
            {vmark('learn-ol')}
          </g>
        </g>
      </svg>
      {D.texts.map(text)}
      <div className={cx('learn-mname', dim('model'), born('model'))} data-it="model">
        <b>{M}</b>
      </div>
      {lab(
        'once',
        <span>
          One-time
          <br />
          work
        </span>,
        '',
      )}
      {lab('prompt', <span>Prompt</span>, `${NP} tokens`)}
      {lab(
        'model',
        on('model') ? (
          <span>Model</span>
        ) : (
          <>
            <span className="learn-labm">Model</span>
            <span className="learn-labn">{M}</span>
          </>
        ),
        '',
      )}
      {lab('reply', <span>Reply</span>, `${NR} tokens`)}
      {lab('proof', <span>Proof</span>, '')}
      {lab('verifier', <span>Verifier</span>, '')}
      {brk.map(({ on: o, at }, n) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: the two brackets keep their places
          key={n}
          className={cx('learn-brk', !o && 'is-off')}
          data-a={at?.[0]}
          data-b={at?.[1]}
        >
          <i className="l" />
          <i className="a" />
          <i className="b" />
        </div>
      ))}
      <div className="learn-fx">
        {places?.length ? (
          <>
            {places.map((pl, n) => (
              <div key={pl.at} className="learn-pf" data-s={n + 1}>
                {place(pl)}
              </div>
            ))}
            <div className="learn-pfl">
              {places.map((pl) => (
                <p key={pl.at}>{place(pl)}</p>
              ))}
            </div>
          </>
        ) : null}
        {ptag ? <div className="learn-altlab is-pt">{ptag}</div> : null}
        {check?.alt === 'model' ? (
          <i className="learn-alt is-m">
            <u />
          </i>
        ) : null}
        {check?.strike ? (
          // biome-ignore lint/a11y/noSvgWithoutTitle: learn.js drew the cross so (the old markup; the drawing's parts are aria-hidden on its svg)
          <svg className="learn-strike" viewBox="0 0 1 1" preserveAspectRatio="none">
            <path d="M0 0L1 1M1 0L0 1" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
        {caption ? <div className="learn-altlab is-lb">{caption}</div> : null}
        {check?.alt === 'model' || check?.alt === 'prompt' ? <i className="learn-altln" /> : null}
        {leadLine ? <div className="learn-altlab is-fd">{leadLine}</div> : null}
        {check?.verdict ? <div className="learn-verdict">{check.verdict}</div> : null}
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
