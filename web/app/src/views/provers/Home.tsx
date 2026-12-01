/* The home: the provers by model (js/provers.js `home`). Each model a band with its two figures and its hand of cards;
   a hand that would be a wall is stacked under a pile of "more provers" and filed when opened (?open=<model>); the
   hands follow one order (?order=size|verify); the systems not run are a pile, in the last row when there is room, else
   one band under the table.

   Layout: from the markup and provers.css alone, right in the first frame at every width. The width of a card and the
   cards a row holds are the table's (--provers-cw, --provers-per); a hand is drawn in every form it takes at each count
   a row can hold (the cards shown, its pile, its strips, its columns) and the browser shows the one of the row; the pile
   of systems not run is a band when it has a row to itself (--provers-alone). What the view does differently by the
   count (the strip the pointer draws out, the card that takes the focus, the moves) reads it back from the table. */
import { getRouteApi } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { useKeys } from '../../app/keys';
import { useLayout } from '../../app/layout';
import { reveal } from '../../app/motion';
import { back, go, prev, up, url } from '../../app/nav';
import { frame } from '../../app/store';
import { Card, type CardHandle, flight, ink, useCardWorld } from '../../card';
import { ProverCard } from '../../frame/ProverCard';
import { Fig } from '../../frame/pieces';
import { fmt, params } from '../../lib/format';
import { reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { homeHref, ORDERS, type Order } from './def';
import { clamp, hand, leadOf, ORDER, peekOf, perRow, SITE, sorted, val } from './model';
import { fam, inked, ModelBand, NilFig, Top } from './parts';

const route = getRouteApi('/');
const rootApi = getRouteApi('__root__');
const GAP = 16;
/* the counts of cards a row of the table can hold: 256 px cards on the widest page column (1536 px) are five */
const PERS = [1, 2, 3, 4, 5] as const;

/* what the table's CSS laid out: the width of the table and of a card, the cards a row holds */
type Measured = { W: number; cw: number; per: number };
/* until it is read: a window of 1440 px (the page column 1344 px, a card 296 px) */
const FIRST: Measured = { W: 1344, cw: 296, per: perRow(1344, 296) };

export function Home() {
  const { p } = route.useLoaderData();
  const { board: B, view } = rootApi.useLoaderData();
  const w = useCardWorld();
  const [from] = useState(() => frame().from);
  const [m, setM] = useState<Measured>(FIRST);
  const [raised, setRaised] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const aside = useRef<HTMLElement>(null);
  const handles = useRef(new Map<HTMLElement, CardHandle>());
  /* each model's hand, by the model's id */
  const rows = useRef(new Map<string, HTMLDivElement>());
  const many = B.rungs.some((r) => r.systems.length > 1);
  const hands = B.rungs.map((r) => ({ r, h: hand(r, p.order, p.open, m.per) }));
  const fromM = fam(from) === 'm';

  /* ---------- the hands as they were, read before a change of order or of the hand open is drawn ---------- */
  const shown = useRef(p);
  const before = useRef<{
    was: typeof p;
    rects: Map<string, DOMRect>;
    piles: Map<string, DOMRect>;
    /* the model whose hand held the focus */
    focus: string | null;
  } | null>(null);
  if (shown.current !== p && typeof document !== 'undefined') {
    const rects = new Map<string, DOMRect>();
    const piles = new Map<string, DOMRect>();
    let focus: string | null = null;
    for (const [id, row] of rows.current) {
      if (row.contains(document.activeElement)) focus = id;
      for (const c of row.querySelectorAll<HTMLElement>(':scope > .ipc')) {
        if (c.dataset.kind === 'pile') piles.set(id, c.getBoundingClientRect());
        else if (c.dataset.id) rects.set(c.dataset.id, c.getBoundingClientRect());
      }
    }
    before.current = { was: shown.current, rects, piles, focus };
    shown.current = p;
  }

  /* ---------- measured: the table, a card, the pile ---------- */
  /* what the table's CSS laid out (provers.css): the width of a card and the cards a row holds, read for what the view
     does (the strips the pointer draws out, the card that takes the focus, the moves); the markup holds every form */
  const measure = (): void => {
    const t = table.current;
    if (!t) return;
    const css = getComputedStyle(t);
    const W = t.clientWidth;
    const cw = Number.parseFloat(css.getPropertyValue('--provers-cw')) || FIRST.cw;
    const per = Number.parseFloat(css.getPropertyValue('--provers-per')) || perRow(W, cw);
    setM((o) => (o.W === W && o.cw === cw && o.per === per ? o : { W, cw, per }));
  };
  /* the pile of systems not run is in the last row or a band under the table, as the browser lays it (provers.css
     --provers-alone): when the window changes it over, the focus goes to the form shown */
  const pileFocus = (): void => {
    const a = aside.current;
    const f = document.activeElement;
    if (!a || !(f instanceof HTMLElement) || !a.contains(f) || f.getClientRects().length) return;
    [...a.querySelectorAll<HTMLElement>('.provers-pilei > .ipc')]
      .find((c) => c.getClientRects().length > 0)
      ?.focus({ preventScroll: true });
  };

  /* ---------- the first drawing: measured, then dealt out of the bands ---------- */
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the view is mounted
  useLayoutEffect(() => {
    measure();
    const r = root.current;
    if (!r) return;
    const dealt = fam(from) == null;
    /* the cards are dealt out of bands that are printed already (the heads of the models are in the first frame), each
       hand within half a second: the last card has landed 480 ms after the first one left */
    if (dealt && !reduced())
      for (const row of r.querySelectorAll<HTMLElement>('.provers-hand')) {
        const head = row.parentElement?.querySelector('.provers-band')?.getBoundingClientRect() ?? null;
        const list = [...row.querySelectorAll<HTMLElement>(':scope > .ipc')];
        const step = Math.min(40, 200 / Math.max(1, list.length));
        list.forEach((c, i) => {
          flight(handles.current.get(c) ?? c, head, { delay: i * step, duration: 280, z: 40 + i, entrance: true });
        });
      }
    if (dealt) reveal(r.querySelectorAll('.provers-ttl > *, .provers-ctl > *'));
    /* back from a model's card: its band is printed again, from the left (a card cannot shrink into a band without
       bending its type) */
    if (fromM && from && !reduced() && !frame().still) {
      const id = from.split('?')[0]?.split('/')[2];
      const band = r.querySelector(`.provers-model[aria-label] .provers-band[href$="/m/${CSS.escape(id ?? '')}"]`);
      band?.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
        duration: 300,
        easing: 'cubic-bezier(.22,.82,.24,1)',
      });
    }
  }, []);
  /* the window changed size, or the faces landed: the table is laid again in the same frame, and nothing plays */
  useLayout(() => {
    measure();
    pileFocus();
  });

  /* ---------- a change of order or of the hand open: each hand that changed is laid again ---------- */
  // biome-ignore lint/correctness/useExhaustiveDependencies: on a change of the address only
  useLayoutEffect(() => {
    const b = before.current;
    before.current = null;
    if (!b) return;
    const { was } = b;
    if (was.open !== p.open) pileFocus();
    for (const { r, h } of hands) {
      const moved = was.order !== p.order;
      if (!moved && (was.open === r.id) === (p.open === r.id)) continue;
      const how = moved ? 'move' : 'open';
      const row = rows.current.get(r.id);
      if (!row) continue;
      const shownNow = (c: HTMLElement): boolean => c.getClientRects().length > 0;
      const els = [...row.querySelectorAll<HTMLElement>(':scope > .ipc:not(.ipc-pile)')].filter(shownNow);
      const pile = [...row.querySelectorAll<HTMLElement>(':scope > .ipc-pile')].find(shownNow) ?? null;
      /* the focus: kept where it was, else on the card in the place of the pile that opened */
      if (b.focus === r.id && h.open && els.length && !row.contains(document.activeElement))
        els[Math.min(els.length - 1, Math.max(1, m.per - 1))]?.focus({ preventScroll: true });
      if (reduced() || frame().still) continue;
      if (h.stack) {
        /* a large hand opens, closes or changes order in 300 ms: the cards that were on the table slide to their places,
           flat; the others come up where they stand, in the order of the file */
        let k = 0;
        for (const c of els) {
          const a = b.rects.get(c.dataset.id ?? '');
          /* a card new to the table, and every card of a file that changes order (strips that cross are a heap), comes
             up in place */
          if (!a || (h.open && how === 'move')) {
            c.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: 140,
              delay: Math.min(160, k++ * 8),
              easing: 'ease-out',
              fill: 'backwards',
            });
            continue;
          }
          const n = c.getBoundingClientRect();
          const dx = a.left - n.left;
          const dy = a.top - n.top;
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
          c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], {
            duration: 280,
            easing: 'cubic-bezier(.22,.82,.24,1)',
          });
        }
        pile?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
        continue;
      }
      /* a hand changes order in under half a second, however many cards it holds */
      const head = row.parentElement?.querySelector('.provers-band')?.getBoundingClientRect() ?? null;
      const pileRect = b.piles.get(r.id) ?? null;
      const step = Math.min(16, 180 / Math.max(1, els.length));
      els.forEach((c, i) => {
        flight(handles.current.get(c) ?? c, b.rects.get(c.dataset.id ?? '') ?? pileRect ?? head, {
          delay: i * step,
          duration: 300,
          z: 40 + i,
        });
      });
      pile?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
  }, [p]);

  /* ---------- the way back: a hand put away, else Provers ---------- */
  const closeHand = (): void => {
    const to = homeHref(p.order, null);
    const was = prev();
    if (!was || was === to) up(to);
    else go(to, { replace: true });
  };
  useKeys({
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    Escape: () => {
      if (p.open) closeHand();
      else back();
      return undefined;
    },
  });

  const reg = (h: CardHandle | null): void => {
    const el = h?.el;
    if (el) handles.current.set(el, h);
  };
  const pileCount = B.notRun.length;
  /* the hands of two to five cards the board holds: the table's card steps down to keep one on a row (provers.css) */
  const sizes = vars(
    Object.fromEntries(
      [...new Set(B.rungs.map((r) => r.systems.length).filter((n) => n > 1 && n <= 5))].map((n) => [
        `--provers-h${n}`,
        1,
      ]),
    ),
  );

  /* a filed hand: the pointer run down a column draws each card out in turn */
  const pointer = (e: React.PointerEvent<HTMLDivElement>, rows: number, peek: number, ids: string[]) => {
    if (e.pointerType === 'touch') return;
    const b = e.currentTarget.getBoundingClientRect();
    const col = clamp(0, Math.floor((e.clientX - b.left) / (m.cw + GAP)), Math.ceil(ids.length / rows) - 1);
    const inCol = Math.min(rows, ids.length - col * rows);
    const id = ids[col * rows + clamp(0, Math.floor((e.clientY - b.top) / peek), inCol - 1)] ?? null;
    if (id !== raised) setRaised(id);
  };

  return (
    <div className="page provers provers-home" ref={root}>
      <Top
        at="home"
        from={from}
        title={(h1) => (
          <>
            <p className="label provers-eyebrow">Inference Proofs</p>
            <h1 {...h1} className="h1">
              {SITE.h1}
            </h1>
          </>
        )}
        under={<p className="prose provers-lede">{view.learn.lead || SITE.lede}</p>}
        after={
          many ? (
            <div className="provers-order">
              <span className="label" id="provers-ol">
                Order
              </span>
              <div className="seg" role="group" aria-labelledby="provers-ol">
                {ORDERS.map((k: Order) => (
                  <OrderLink key={k} k={k} on={k === p.order} to={homeHref(k, p.open)} />
                ))}
              </div>
            </div>
          ) : null
        }
      />
      <div className={`provers-table ${sizes}`.trim()} ref={table}>
        {hands.map(({ r, h }) => {
          const g = val(r.serving.gpu_s);
          const peek = peekOf(m.cw);
          const ids = h.shown.map((s) => s.id);
          /* the hand at each count of cards a row holds (1 to 5, model.ts PERS): the browser shows the one of the row
             (provers.css --provers-per) */
          const list = sorted(r, p.order);
          const n = list.length;
          const at = PERS.map((k) => hand(r, p.order, p.open, k));
          const rowVars: Record<`--${string}`, number | string> = {};
          at.forEach((x, i) => {
            rowVars[`--provers-rows${i + 1}`] = x.rows || 1;
            rowVars[`--provers-cols${i + 1}`] = x.cols || 1;
            if (x.across) rowVars[`--provers-a${i + 1}`] = x.across;
          });
          const rowCls = vars(rowVars);
          return (
            <section
              key={r.id}
              className={`provers-model${n > 1 ? ' is-wide' : ''}${p.open === r.id ? ' is-open' : ''} ${inked(ink(w, r))} ${vars({ '--provers-smax': `${Math.floor((n - 1) / 2)}px` })}`}
              aria-label={r.model}
            >
              <header className="provers-mh">
                <div className="provers-mn">
                  <ModelBand id={r.id} model={r.model} keyed={!fromM} />
                  <button
                    className="btn provers-all"
                    type="button"
                    aria-pressed={p.open === r.id ? 'true' : 'false'}
                    onClick={(e) => {
                      if (p.open === r.id) closeHand();
                      else go(homeHref(p.order, r.id), { from: e.currentTarget });
                    }}
                  >
                    {`All ${r.systems.length} provers`}
                  </button>
                </div>
                <dl className="provers-mf">
                  <div>
                    <dt className="label">parameters</dt>
                    <dd>
                      <Fig text={params(r.parameters_total)} />
                    </dd>
                  </div>
                  <div>
                    <dt className="label">
                      Serving one reply,
                      <br />
                      no proof
                    </dt>
                    <dd>{g == null ? <NilFig word="not measured" /> : <Fig text={fmt.gpus(g)} />}</dd>
                  </div>
                </dl>
              </header>
              <div
                className={`provers-hand${rowCls ? ` ${rowCls}` : ''}`}
                ref={(el) => {
                  if (el) rows.current.set(r.id, el);
                  else rows.current.delete(r.id);
                }}
                onPointerMove={h.open ? (e) => pointer(e, h.rows, peek, ids) : undefined}
                onPointerLeave={() => {
                  if (raised) setRaised(null);
                }}
              >
                {list.map((s, i) => {
                  const sys = B.system(s.id);
                  if (!sys) return null;
                  /* the figure its strip shows when the hand is filed, and the counts a row holds at which it shows
                     its whole head instead (the last of a column) */
                  const lead = s.passed ? leadOf(s, p.order) : null;
                  const whole = at.flatMap((x, k) =>
                    x.rows && (i % x.rows === x.rows - 1 || i === n - 1) ? [k + 1] : [],
                  );
                  return (
                    <ProverCard
                      key={s.id}
                      system={sys}
                      size="table"
                      ref={reg}
                      className={h.open && raised === s.id ? 'is-up' : undefined}
                      data-lead={lead ?? undefined}
                      data-whole={lead ? whole.join(' ') : undefined}
                    />
                  );
                })}
                {/* the pile of a stacked hand, one for each count of cards a row holds at which the hand is stacked */}
                {at.map((x, k) =>
                  x.stack ? (
                    <Card
                      // biome-ignore lint/suspicious/noArrayIndexKey: one pile a count of cards a row holds, 1 to 5
                      key={`more${k + 1}`}
                      kind="pile"
                      data={{ count: n - Math.max(1, k), label: 'more provers' }}
                      size="table"
                      data-per={k + 1}
                      ref={reg}
                      onClick={(e) => go(homeHref(p.order, r.id), { from: e.currentTarget })}
                    />
                  ) : null,
                )}
                {!n ? (
                  <div className="provers-none empty">
                    <span className="d">No prover run yet</span>
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
        <section ref={aside} className="provers-model provers-aside" aria-label="Systems not run">
          {/* the pile in the last row, and the band under the table: the browser shows one (provers.css) */}
          <div className="provers-pilei">
            {(['table', 'mini'] as const).map((size) => (
              <Card
                key={size}
                kind="pile"
                data={{ count: pileCount, label: 'systems not run' }}
                size={size}
                data-key="pile:not-run"
                ref={reg}
                onClick={(e) => go('/not-run', { from: e.currentTarget })}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/* another order is the same screen: no step of the history */
function OrderLink({ k, on, to }: { k: Order; on: boolean; to: string }) {
  return (
    <a
      className="btn"
      data-order={k}
      href={url(to)}
      aria-current={on ? 'true' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        e.stopPropagation();
        go(to, { replace: true });
      }}
    >
      {ORDER[k].name}
    </a>
  );
}
