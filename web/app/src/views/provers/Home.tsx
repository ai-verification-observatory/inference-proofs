/* The home: the provers by model (js/provers.js `home`). Each model a band with its two figures and its hand of cards;
   a hand that would be a wall is stacked under a pile of "more provers" and filed when opened (?open=<model>); the
   hands follow one order (?order=size|verify); the systems not run are a pile, in the last row when there is room, else
   one band under the table.

   Layout: the width of a card is the table's (provers.css, from the width of the page: it is right in the first frame
   at every width). What the old code measured after drawing (how many cards a row holds, whether the pile fits in the
   last row, the strip of a filed card) is measured in a layout effect; the first drawing (the prerender) takes a window
   of 1440 px, the common one. */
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
import { is, reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { homeHref, ORDERS, type Order } from './def';
import { clamp, hand, ORDER, peekOf, perRow, SITE, val } from './model';
import { fam, inked, ModelBand, NilFig, Top } from './parts';

const route = getRouteApi('/');
const rootApi = getRouteApi('__root__');
const GAP = 16;

/* what is measured on the page: the width of the table and of a card, the cards a row holds */
type Measured = { W: number; cw: number; per: number };
/* the first drawing: a window of 1440 px (the page column 1344 px, a card 296 px) */
const FIRST: Measured = { W: 1344, cw: 296, per: perRow(1344, 296) };

export function Home() {
  const { p } = route.useLoaderData();
  const { board: B, view } = rootApi.useLoaderData();
  const w = useCardWorld();
  const [from] = useState(() => frame().from);
  const [m, setM] = useState<Measured>(FIRST);
  /* the pile of systems not run: tried in the last row ('try'), then left there or set as a band under the table */
  const [pileAt, setPileAt] = useState<'try' | 'pile' | 'band'>('try');
  const [raised, setRaised] = useState<string | null>(null);
  const [leadY, setLeadY] = useState<number | null>(null);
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
  const measure = (): void => {
    const t = table.current;
    if (!t) return;
    const W = t.clientWidth;
    const cw = Number.parseFloat(getComputedStyle(t).getPropertyValue('--provers-cw')) || FIRST.cw;
    const per = perRow(W, cw);
    setM((o) => (o.W === W && o.cw === cw && o.per === per ? o : { W, cw, per }));
  };
  const pileFocus = useRef(false);
  const tryPile = (): void => {
    pileFocus.current = !!aside.current?.contains(document.activeElement);
    setPileAt('try');
  };
  useLayoutEffect(() => {
    if (pileAt !== 'try') return;
    const a = aside.current;
    const secs = [...(table.current?.querySelectorAll<HTMLElement>('.provers-model:not(.provers-aside)') ?? [])];
    const last = secs[secs.length - 1];
    const alone =
      is('phone') ||
      !last ||
      !a ||
      Math.abs(a.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom) > 2;
    setPileAt(alone ? 'band' : 'pile');
  });
  useLayoutEffect(() => {
    if (pileAt === 'try' || !pileFocus.current) return;
    pileFocus.current = false;
    aside.current?.querySelector<HTMLElement>('.ipc')?.focus({ preventScroll: true });
  }, [pileAt]);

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
    tryPile();
  });

  /* ---------- a change of order or of the hand open: each hand that changed is laid again ---------- */
  // biome-ignore lint/correctness/useExhaustiveDependencies: on a change of the address only
  useLayoutEffect(() => {
    const b = before.current;
    before.current = null;
    if (!b) return;
    const { was } = b;
    if (was.open !== p.open) tryPile();
    for (const { r, h } of hands) {
      const moved = was.order !== p.order;
      if (!moved && (was.open === r.id) === (p.open === r.id)) continue;
      const how = moved ? 'move' : 'open';
      const row = rows.current.get(r.id);
      if (!row) continue;
      const els = [...row.querySelectorAll<HTMLElement>(':scope > .ipc:not(.ipc-pile)')];
      const pile = row.querySelector<HTMLElement>(':scope > .ipc-pile');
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

  /* the strip of a filed card: the figure stands level with the standing of the first card */
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured once the open hand is drawn
  useLayoutEffect(() => {
    const row = p.open ? table.current?.querySelector('.provers-hand.is-filed') : null;
    const first = row?.querySelector<HTMLElement>(':scope > .ipc');
    const st = first?.querySelector<HTMLElement>('.ipc-st');
    const y =
      first && st
        ? Math.round(st.getBoundingClientRect().top - first.getBoundingClientRect().top + st.offsetHeight / 2)
        : null;
    if (y !== leadY) setLeadY(y);
  }, [p.open, p.order, m]);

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
  const band = pileAt === 'band';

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
          const rowVars: Record<`--${string}`, number | string> = {};
          if (h.open) {
            rowVars['--rows'] = h.rows;
            rowVars['--cols'] = h.cols;
            rowVars['--peek'] = `${peek}px`;
            if (leadY != null) rowVars['--lead-y'] = `${leadY}px`;
          }
          if (h.across) rowVars['--provers-mw'] = `${h.across * (m.cw + GAP) - GAP}px`;
          const rowCls = vars(rowVars);
          return (
            <section
              key={r.id}
              className={`provers-model${h.n > 1 ? ' is-wide' : ''} ${inked(ink(w, r))}`}
              aria-label={r.model}
            >
              <header className="provers-mh">
                <div className="provers-mn">
                  <ModelBand id={r.id} model={r.model} keyed={!fromM} />
                  <button
                    className="btn provers-all"
                    type="button"
                    hidden={!h.stack}
                    aria-pressed={h.open ? 'true' : 'false'}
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
                className={`provers-hand${h.open ? ' is-filed' : ''}${rowCls ? ` ${rowCls}` : ''}`}
                ref={(n) => {
                  if (n) rows.current.set(r.id, n);
                  else rows.current.delete(r.id);
                }}
                data-rows={h.open ? h.rows : undefined}
                data-peek={h.open ? peek : undefined}
                onPointerMove={h.open ? (e) => pointer(e, h.rows, peek, ids) : undefined}
                onPointerLeave={() => {
                  if (raised) setRaised(null);
                }}
              >
                {h.shown.map((s) => {
                  const sys = B.system(s.id);
                  if (!sys) return null;
                  const lead = h.lead.get(s.id);
                  return (
                    <ProverCard
                      key={s.id}
                      system={sys}
                      size="table"
                      ref={reg}
                      className={h.open && raised === s.id ? 'is-up' : undefined}
                      data-lead={lead}
                    />
                  );
                })}
                {h.more ? (
                  <Card
                    key="more"
                    kind="pile"
                    data={{ count: h.more, label: 'more provers' }}
                    size="table"
                    ref={reg}
                    onClick={(e) => go(homeHref(p.order, r.id), { from: e.currentTarget })}
                  />
                ) : null}
                {!h.n ? (
                  <div className="provers-none empty">
                    <span className="d">No prover run yet</span>
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
        <section
          ref={aside}
          className={`provers-model provers-aside${band ? ' is-band' : ''}`}
          aria-label="Systems not run"
        >
          <Card
            key={band ? 'band' : 'pile'}
            kind="pile"
            data={{ count: pileCount, label: 'systems not run' }}
            size={band ? 'mini' : 'table'}
            data-key="pile:not-run"
            ref={reg}
            onClick={(e) => go('/not-run', { from: e.currentTarget })}
          />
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
