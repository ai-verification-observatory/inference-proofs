/* On two axes (js/provers.js `axes`): one column a model, a prover a mark at its value with its small card; the
   measure going up and the one going across are chosen in the title (/axes/<x>/<y>); across "model size" the marks of
   a model stand on one line, across another measure each column is a panel with its own scale. Pointing at a mark on
   two measures draws a line to each axis and its two values.

   Layout: the plots' boxes are the CSS's (provers.css: their height from the window, one under the other when a column
   would be narrow), right in the first frame. What stands on a plot (its scale, its lines, its marks and their names)
   is placed from what is measured on the page (the plane's width, the window's height, the labels of the scale, each
   name's size), as the old view did, in a layout effect; on the page's first load it is shown once placed (is-laid),
   and with scripts off as the prerender placed it for a window of 1440 by 900 px. */
import { getRouteApi } from '@tanstack/react-router';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prover } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { useKeys } from '../../app/keys';
import { useLayout } from '../../app/layout';
import { reveal } from '../../app/motion';
import { back, go } from '../../app/nav';
import { arrive, FADE } from '../../app/spring';
import { frame as frameNow, prerendered } from '../../app/store';
import { Card, ink, useCardWorld, type World } from '../../card';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Fig } from '../../frame/pieces';
import { params, splitFig } from '../../lib/format';
import { width } from '../../lib/measure';
import { is, reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { type AxesParams, axesCanon, MEASURE_NAME, type Measure, XS, YS } from './def';
import { clamp, MEAS, SITE, short } from './model';
import { Chev, fam, inked, ModelBand, type Option, rememberAxes, Top, usePicker } from './parts';
import {
  type Column,
  column,
  type Frame,
  frameOf,
  type Guide,
  type Mark,
  nameOf,
  type Placed,
  place,
  scales,
  yAt,
} from './plots';

const route = getRouteApi('/axes/{-$x}/{-$y}');
const rootApi = getRouteApi('__root__');
type Sizes = Record<string, { w: number; h: number }>;
const px = (n: string | number): string => `${n}px`;

/* the first drawing: a window of 1440 by 900 px; the labels of the scale and the names as lib/measure.ts sets them */
const PLATE = { w: 124, h: 63 };
/* a figure as base.css sets it (.fig b, .fig i, .fig i.x) at a size, in px */
function figWidth(text: string, size: number): number {
  const f = splitFig(text);
  const num = width(f.num, 800, size) - 0.004 * size * [...f.num].length;
  if (f.times) return num + 0.06 * size * 0.6 + width('×', 900, size * 0.6);
  if (!f.unit) return num;
  const u = Math.max(12, size * 0.5);
  return num + 0.24 * u + width(f.unit, 700, u) + 0.03 * u * [...f.unit].length;
}
function firstFrame(b: ReturnType<typeof rootApi.useLoaderData>['board'], p: AxesParams): Frame {
  const sc = scales(b, p.x, p.y);
  const label = Math.max(0, ...sc.sy.ticks.map((t) => Math.round(width(t.t, 500, 12, 'mono'))));
  const n = b.rungs.length;
  const W = (1344 - (n - 1) * 24) / n;
  return frameOf({
    b,
    x: p.x,
    y: p.y,
    phone: false,
    plane: 1344,
    innerHeight: 900,
    label,
    W: b.rungs.map(() => W),
    rem: 1,
  });
}
function firstSizes(cols: Column[], facet: boolean, tv: number): Sizes {
  const out: Sizes = {};
  for (const c of cols)
    for (const m of c.marks) {
      if (m.one)
        out[m.key] = facet ? PLATE : { w: Math.round(PLATE.w + 10 + figWidth(m.text[0] ?? '', tv)), h: PLATE.h };
      else out[m.key] = { w: Math.round(width(`${m.group?.length ?? 0} provers`, 700, 17) * 1.15), h: 29 };
    }
  return out;
}

export function Axes() {
  const { p } = route.useLoaderData();
  const { board: B } = rootApi.useLoaderData();
  const w = useCardWorld();
  const [from] = useState(() => frameNow().from);
  const [f, setF] = useState<Frame>(() => firstFrame(B, p));
  const sc = scales(B, p.x, p.y);
  const cols = B.rungs.map((r, i) => column(B, w, r, i, f, sc));
  const tvSmall = (f.W[f.W.length - 1] ?? 0) / 2 < 226;
  const [sizes, setSizes] = useState<Sizes>(() => firstSizes(cols, sc.facet, tvSmall ? 17 : 22));
  const placed: Placed[] = cols.map((c) => place(c, f, sc.facet, sizes));
  const [guide, setGuide] = useState<{ i: number; g: Guide; W: number } | null>(null);
  /* the plots are drawn afresh (js/provers.js draw(): plane.replaceChildren()) when the window changes size, and once
     when the prerender's plots are laid out again for this window: a card Chrome has painted and then moved is
     rasterized a pixel apart from one first painted in its place */
  const [gen, setGen] = useState(0);
  /* what stands on the plots is shown once it is placed for this window (provers.css) */
  const [laid, setLaid] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const { mY, mX, facet, sy } = sc;
  const xName = MEASURE_NAME[p.x];

  /* ---------- a change of measure: where each mark was, read before it is drawn again ---------- */
  const shown = useRef(p);
  const move = useRef<Map<string, DOMRect> | null>(null);
  if (shown.current !== p && typeof document !== 'undefined') {
    shown.current = p;
    if (!frameNow().still) {
      const out = new Map<string, DOMRect>();
      for (const mk of plane.current?.querySelectorAll<HTMLElement>('.provers-mk') ?? []) {
        const d = mk.querySelector('.provers-dot');
        if (!d) continue;
        const b = d.getBoundingClientRect();
        for (const id of (mk.dataset.ids || mk.dataset.id || '').split(' ')) out.set(id, b);
      }
      move.current = out;
    }
    if (guide) setGuide(null);
  }

  /* ---------- measured: the plane, the window, the labels of the scale, the plots; then each name ---------- */
  useLayoutEffect(() => {
    const pl = plane.current;
    if (!pl) return;
    const rem = (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
    const label = Math.max(0, ...[...pl.querySelectorAll<HTMLElement>('.provers-yax span')].map((x) => x.offsetWidth));
    const W = [...pl.querySelectorAll<HTMLElement>('.provers-plot')].map((x) => x.clientWidth);
    const nf = frameOf({
      b: B,
      x: p.x,
      y: p.y,
      phone: is('phone'),
      plane: pl.clientWidth,
      innerHeight,
      label,
      W,
      rem,
    });
    const afresh = (): void => {
      if (prerendered && frameNow().how.kind === 'first') setGen((g) => g + 1);
    };
    if (JSON.stringify(nf) !== JSON.stringify(f)) {
      setF(nf);
      afresh();
      return;
    }
    const ns: Sizes = {};
    for (const mk of pl.querySelectorAll<HTMLElement>('.provers-mk')) {
      const tag = mk.querySelector<HTMLElement>(':scope > .provers-tag');
      if (tag) ns[mk.dataset.id ?? ''] = { w: tag.offsetWidth, h: tag.offsetHeight };
    }
    if (JSON.stringify(ns) !== JSON.stringify(sizes)) {
      setSizes(ns);
      afresh();
      return;
    }
    /* settled: shown, then the journey, each mark from where it was */
    if (!laid) setLaid(true);
    const prev = move.current;
    move.current = null;
    if (!prev || reduced()) return;
    [...pl.querySelectorAll<HTMLElement>('.provers-mk')].forEach((mk, i) => {
      const a = prev.get(mk.dataset.id ?? '');
      if (!a) {
        arrive(mk, { o: 0 }, { feel: FADE });
        return;
      }
      /* each mark from where its dot was drawn last (a mark in its journey is taken where it is) */
      arrive(
        mk,
        (n) => {
          const d = n.querySelector('.provers-dot');
          if (!d) return null;
          const b = d.getBoundingClientRect();
          const dx = a.left + a.width / 2 - b.left - b.width / 2;
          const dy = a.top + a.height / 2 - b.top - b.height / 2;
          return Math.abs(dx) < 1 && Math.abs(dy) < 1 ? null : { x: dx, y: dy };
        },
        { delay: Math.min(i, 10) * 12 },
      );
    });
  });
  /* the window changed size, or the faces landed: the plots are drawn again in the same frame, and nothing plays */
  useLayout(() => {
    setGuide(null);
    setGen((g) => g + 1);
  });
  /* the axes last shown: the switch of the three layouts leads back to them */
  useEffect(() => rememberAxes(axesCanon(p)), [p]);

  /* ---------- the first drawing: revealed ---------- */
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the view is mounted
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    const fm = fam(from);
    if (fm == null || fm === 'axes')
      reveal(
        [...r.querySelectorAll('.provers-ttl > *, .provers-cap, .provers-ch'), ...r.querySelectorAll('.provers-mk')],
        {
          stagger: 16,
          y: 6,
        },
      );
    else if (!reduced() && !frameNow().still)
      for (const n of r.querySelectorAll(
        '.provers-dot, .provers-tv, .provers-lines, .provers-gl, .provers-yax, .provers-xt',
      ))
        if (n instanceof HTMLElement || n instanceof SVGElement) arrive(n, { o: 0 }, { feel: FADE, delay: 160 });
  }, []);

  useKeys({
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    Escape: () => {
      back();
      return undefined;
    },
  });

  /* ---------- the two measures, chosen in the title ---------- */
  const to = (x: Measure, y: (typeof YS)[number]): void =>
    go(axesCanon({ x: x === y ? 'size' : x, y }), { replace: false });
  const pickY = usePicker({
    options: () => YS.map((k): Option => ({ id: k, label: MEAS[k].name, sub: MEAS[k].cap, on: k === p.y })),
    onPick: (k) => {
      const y = YS.find((x) => x === k);
      if (y) to(p.x === y ? 'size' : p.x, y);
    },
    label: 'The measure going up',
  });
  const pickX = usePicker({
    options: () =>
      XS.filter((k) => k !== p.y).map(
        (k): Option => ({
          id: k,
          label: nameOf(k),
          sub: k === 'size' ? 'One column a model, largest first' : MEAS[k].cap,
          on: k === p.x,
        }),
      ),
    onPick: (k) => {
      const x = XS.find((m) => m === k);
      if (x) to(x, p.y);
    },
    label: 'The measure going across',
  });

  /* the height of a plot when the plots stand one under the other: the board's (plots.ts frameOf) */
  const hStack = frameOf({ b: B, x: p.x, y: p.y, phone: true, plane: 0, innerHeight: 0, label: 0, W: [], rem: 1 }).Hh;
  const planeCls = vars({
    '--n': B.rungs.length,
    '--provers-hstack': px(hStack),
    '--g': px(f.G),
    '--tv': tvSmall ? 'var(--text-d-xs)' : 'var(--text-d-s)',
  });
  return (
    <div className="page provers provers-axes" ref={root}>
      <Top
        at="axes"
        from={from}
        title={(h1) => (
          <h1 {...h1} className="h1 provers-h1" aria-label={`${mY.name} by ${xName.toLowerCase()}`}>
            <span className="provers-pick">
              <button type="button" className="provers-pb" data-pick="y" {...pickY.button}>
                {mY.name}
                <Chev />
              </button>
              {pickY.list}
            </span>{' '}
            {/* "by" never hangs at the end of a line: it stays with the measure it introduces */}
            <span className="provers-nw">
              <span className="provers-by">by</span>{' '}
              <span className="provers-pick">
                <button type="button" className="provers-pb" data-pick="x" {...pickX.button}>
                  {xName}
                  <Chev />
                </button>
                {pickX.list}
              </span>
            </span>
          </h1>
        )}
      />
      {/* the caption: what each axis measures, the site's sentence on models, and what a full and a hollow mark say */}
      <div className="provers-cap">
        <span className="provers-capl">
          <span className="label">
            <i className="provers-arr is-up" aria-hidden="true" />
            {`${mY.cap}${mY.lin ? '' : ', log scale'}`}
          </span>
          {facet && mX ? (
            <span className="label">
              <i className="provers-arr" aria-hidden="true" />
              {`${mX.cap}${mX.lin ? '' : ', log scale'}`}
            </span>
          ) : null}{' '}
          <A className="lnk provers-never" href="/rules/order">
            {SITE.models}
          </A>
        </span>{' '}
        <span className="provers-key label">
          <span>
            <i className="provers-sq is-passed" aria-hidden="true" />
            Passed
          </span>
          <span>
            <i className="provers-sq" aria-hidden="true" />
            Not passed yet
          </span>
        </span>
      </div>
      <div className={`provers-plane${facet ? ' is-facet' : ''}${laid ? ' is-laid' : ''} ${planeCls}`} ref={plane}>
        {cols.map((c, i) => (
          <Fragment key={`${c.r.id}:${gen}`}>
            <header className={`provers-ch ${vars({ '--i': i })} ${inked(ink(w, c.r))}`}>
              <ModelBand id={c.r.id} model={c.r.model} keyed />
              <span className="label">{`${params(c.r.parameters_total)} parameters`}</span>
            </header>
            <Plot
              c={c}
              i={i}
              f={f}
              pl={placed[i]}
              ticks={sy.ticks}
              facet={facet}
              w={w}
              guide={guide && guide.i === i ? guide.g : null}
              setGuide={(g) => setGuide(g ? { i, g, W: c.W } : null)}
            />
            <footer className={`provers-off ${vars({ '--i': i })}`}>
              {c.out.map((o) => (
                <div key={o.k} className="provers-offr">
                  <span className="label">{`${o.k} not measured`}</span>
                  <span className="provers-offc">
                    {o.list.map((s) => (
                      <ProverCard key={s.id} system={s} size="plate" />
                    ))}
                  </span>
                </div>
              ))}
            </footer>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/* ---------- a model's plot: its scale, its lines, its marks ---------- */
function Plot({
  c,
  i,
  f,
  pl,
  ticks,
  facet,
  w,
  guide,
  setGuide,
}: {
  c: Column;
  i: number;
  f: Frame;
  pl: Placed | undefined;
  ticks: { at: number; t: string }[];
  facet: boolean;
  w: World;
  guide: Guide | null;
  setGuide: (g: Guide | null) => void;
}) {
  const flagY = useRef<HTMLSpanElement>(null);
  /* a long value: the flag starts at the page margin */
  useLayoutEffect(() => {
    const fy = flagY.current;
    if (fy && fy.offsetWidth + 4 > f.G) fy.style.left = `${fy.offsetWidth + 4}px`;
  });
  const Hh = f.Hh;
  const W = c.W;
  const cls = `provers-plot${c.void ? ' is-void' : ''}${c.none ? ' is-none' : ''} ${vars({ '--i': i })} ${inked(ink(w, c.r))}`;
  const on = (m: Mark) =>
    facet
      ? {
          onPointerEnter: () => setGuide(m.guide),
          onPointerLeave: () => setGuide(null),
          onFocus: () => setGuide(m.guide),
          onBlur: () => setGuide(null),
        }
      : {};
  const lines = pl?.lines ?? [];
  return (
    <div className={cls} role="group" aria-label={short(c.r.model)}>
      <div className="provers-yax" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t.t} className={vars({ '--provers-y': px(yAt(f, t.at).toFixed(1)) })}>
            {t.t}
          </span>
        ))}
      </div>
      {ticks.map((t) => (
        <i
          key={t.t}
          className={`provers-gl${t.at === 0 ? ' is-foot' : ''} ${vars({ '--provers-y': px(yAt(f, t.at).toFixed(1)) })}`}
        />
      ))}
      <svg className="provers-lines" aria-hidden="true" viewBox={`0 0 ${W} ${Hh}`} width={W} height={Hh}>
        {lines.map((l, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the lines of a plot keep the order they are drawn in
          <line key={k} className={l.cls} x1={l.x1} x2={l.x2} y1={l.y1} y2={l.y2} />
        ))}
        {c.none ? null : (
          <g className="provers-guide">
            {guide ? (
              <>
                <line x1={f.G} x2={guide.px.toFixed(1)} y1={guide.py.toFixed(1)} y2={guide.py.toFixed(1)} />
                <line x1={guide.px.toFixed(1)} x2={guide.px.toFixed(1)} y1={guide.py.toFixed(1)} y2={Hh} />
              </>
            ) : null}
          </g>
        )}
      </svg>
      {c.xts.map((x) => (
        <span
          key={x.t}
          className={`provers-xt${x.cls ? ` ${x.cls}` : ''} ${vars({ '--provers-x': px(x.x) })}`}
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
        const at = pl?.marks[m.key];
        const pos = vars({
          '--provers-x': px(at?.left ?? m.px.toFixed(1)),
          '--provers-y': px(at?.top ?? m.py.toFixed(1)),
        });
        const tagPos = vars({ '--provers-tx': px(at?.tx ?? 0), '--provers-ty': px(at?.ty ?? 0) });
        return m.one ? (
          <OneMark key={m.key} m={m} s={m.one.s} pos={pos} tagPos={tagPos} at={at} facet={facet} on={on(m)} />
        ) : (
          <GroupMark
            key={m.key}
            m={m}
            pos={pos}
            tagPos={tagPos}
            at={at}
            facet={facet}
            on={on(m)}
            model={c.r.model}
            Hh={Hh}
          />
        );
      })}
      {guide ? (
        <>
          <span
            className={`provers-flag ${vars({ '--provers-x': px(clamp(f.G + 34, guide.px, W - 34).toFixed(1)) })}`}
            aria-hidden="true"
          >
            {guide.xt}
          </span>
          <span
            ref={flagY}
            className={`provers-flag is-y ${vars({ '--provers-y': px(guide.py.toFixed(1)) })}`}
            aria-hidden="true"
          >
            {guide.yt}
          </span>
        </>
      ) : null}
    </div>
  );
}

type Handlers = {
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
};
type At = Placed['marks'][string] | undefined;

function OneMark({
  m,
  s,
  pos,
  tagPos,
  at,
  facet,
  on,
}: {
  m: Mark;
  s: BoardSystem;
  pos: string;
  tagPos: string;
  at: At;
  facet: boolean;
  on: Handlers;
}) {
  const plate = useRef<HTMLElement | null>(null);
  const open = (): void => go(prover(s.id), { from: plate.current });
  return (
    <div
      className={`provers-mk${s.passed ? ' is-passed' : ''}${at?.bare ? ' is-bare' : ''} ${pos}`}
      data-id={s.id}
      {...on}
    >
      <button type="button" className="provers-dot" data-dot={s.id} aria-label={m.label} onClick={open} />
      <div className={`provers-tag${at?.left2 ? ' is-left' : ''} ${tagPos}`}>
        <ProverCard
          system={s}
          size="plate"
          live={false}
          aria-hidden="true"
          ref={(h) => {
            plate.current = h?.el ?? null;
          }}
        />
        {/* on two measures the values come with the pointer, on the axes */}
        {facet ? null : (
          <span className="provers-tv">
            <Fig text={m.text[0] ?? ''} />
          </span>
        )}
      </div>
    </div>
  );
}

function GroupMark({
  m,
  pos,
  tagPos,
  at,
  facet,
  on,
  model,
  Hh,
}: {
  m: Mark;
  pos: string;
  tagPos: string;
  at: At;
  facet: boolean;
  on: Handlers;
  model: string;
  Hh: number;
}) {
  const btn = useRef<HTMLButtonElement | null>(null);
  const list = m.group ?? [];
  const k = list.length;
  const said = `${k} provers`;
  const pk = usePicker({
    options: () =>
      list.map((x): Option => ({ id: x.s.id, node: <Card kind="prover" data={x.s} size="mini" live={false} /> })),
    onPick: (id) => go(prover(id), { from: btn.current }),
    cards: true,
    up: () => {
      const plot = btn.current?.closest('.provers-plot');
      return !!plot && plot.getBoundingClientRect().top + m.py > innerHeight * 0.56;
    },
    label: `${said} on ${short(model)}`,
  });
  void Hh;
  return (
    <div
      className={`provers-mk is-group${m.passed === 'all' ? ' is-passed' : m.passed === 'some' ? ' is-mixed' : ''}${at?.bare ? ' is-bare' : ''} ${pos}`}
      data-id={m.key}
      data-ids={list.map((x) => x.s.id).join(' ')}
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
      <div
        className={`provers-tag is-line${at?.left2 ? ' is-left' : ''} ${tagPos}`}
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
