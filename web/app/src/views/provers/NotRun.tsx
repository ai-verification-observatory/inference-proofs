/* The systems not run (js/provers.js `notRun`): small dark cards under their reason; one drawn at a time (?s=<system>)
   leaves its small card, turns on the way and lands on the deck, its reason and its cited fact on its back. The next
   system is the same card with another record; Put back returns it to its small card and the address it was drawn
   from. Where no deck stands beside the list (a narrow window) the card drawn is held over the page. */
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { slug } from '../../app/addr';
import { useKeys } from '../../app/keys';
import { reveal, scrollTo } from '../../app/motion';
import { back, go, prev, up } from '../../app/nav';
import { frame } from '../../app/store';
import { words } from '../../app/words';
import { Card, type CardHandle, flight, type Side } from '../../card';
import type { NotRun } from '../../data/ip';
import { A } from '../../frame/link';
import { Arrow, Crumb, OutIcon } from '../../frame/pieces';
import { reduced } from '../../lib/media';
import { notRunHref, putBack } from './def';
import { notRunLede, reasons } from './model';

const route = getRouteApi('/not-run/{-$reason}');
const rootApi = getRouteApi('__root__');
/* the time of the flight from a small card to the deck */
const T = 340;

type Held = { n: NotRun; side: Side; quick: boolean; key: number };

export function NotRunView() {
  const { p } = route.useLoaderData();
  const { board: B, view: V } = rootApi.useLoaderData();
  const groups = reasons(B.notRun);
  const order = groups.flatMap((g) => g.list);
  const drawn = p.s ? (B.notRun.find((x) => x.id === p.s) ?? null) : null;
  const root = useRef<HTMLDivElement>(null);
  const pileRef = useRef<CardHandle | null>(null);
  const heldRef = useRef<CardHandle | null>(null);
  const decka = useRef<HTMLDivElement>(null);
  const minis = useRef(new Map<string, CardHandle>());

  /* the card drawn: drawn on the first frame turned to its back (nothing plays); a draw plays its flight and its turn */
  const keyN = useRef(0);
  const [held, setHeld] = useState<Held | null>(() =>
    drawn ? { n: drawn, side: 'back', quick: false, key: 0 } : null,
  );
  /* a card put back, on its way to its small card */
  const [leaving, setLeaving] = useState<Held | null>(null);
  const leavingRef = useRef<HTMLElement | null>(null);
  const flew = useRef<{ from: DOMRect | null; animate: boolean } | null>(null);
  const leaveFrom = useRef<DOMRect | null>(null);

  /* ---------- another address: the card drawn changes (draw(true) of the old view) ---------- */
  const shown = useRef(p);
  const focusWas = useRef<{ onAct: boolean; was: string | null } | null>(null);
  if (shown.current !== p && typeof document !== 'undefined') {
    const was = shown.current;
    shown.current = p;
    if (was.s !== p.s) {
      focusWas.current = { onAct: !!decka.current?.contains(document.activeElement), was: was.s };
      const quiet = reduced() || frame().still;
      if (drawn && held) {
        /* the next system: the same card, another record; its text changes in place */
        setHeld({ ...held, n: drawn });
      } else {
        if (held && !quiet && heldRef.current?.el?.getBoundingClientRect().width) {
          /* put back: the card returns to its small card, then is gone */
          leaveFrom.current = heldRef.current.el.getBoundingClientRect();
          setLeaving(held);
        }
        if (drawn) {
          keyN.current += 1;
          flew.current = {
            from: minis.current.get(drawn.id)?.el?.getBoundingClientRect() ?? null,
            animate: !quiet,
          };
          setHeld({ n: drawn, side: quiet ? 'back' : 'front', quick: !quiet, key: keyN.current });
        } else setHeld(null);
      }
    }
  }

  /* the card put back: from the deck to its small card, in 260 ms */
  useLayoutEffect(() => {
    if (!leaving) return;
    const el = leavingRef.current;
    const a = leaveFrom.current;
    const b = minis.current.get(leaving.n.id)?.el?.getBoundingClientRect();
    leaveFrom.current = null;
    const gone = (): void => setLeaving(null);
    if (!el || !a || !b || !a.width) return gone();
    el.inert = true;
    const an = el.animate(
      [
        { transform: 'none', opacity: 1 },
        {
          transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`,
          opacity: 0,
        },
      ],
      { duration: 260, easing: 'cubic-bezier(.5,0,.2,1)' },
    );
    an.onfinish = gone;
    an.oncancel = gone;
  }, [leaving]);

  /* drawing a system is one move: the card leaves its small card and turns on the way, and lands on its reason */
  // biome-ignore lint/correctness/useExhaustiveDependencies: on a new card drawn only
  useLayoutEffect(() => {
    const f = flew.current;
    flew.current = null;
    if (!f || !held) return;
    const h = heldRef.current;
    if (f.animate && h) {
      flight(h, f.from, { duration: T - 20 });
      setHeld((x) => (x ? { ...x, side: 'back' } : x));
      /* the buttons come when the card has landed: none is drawn under a card in flight */
      decka.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: 340, fill: 'backwards' });
    }
  }, [held?.key]);
  /* the turn is the card's own, played in the time of the flight */
  useLayoutEffect(() => {
    if (!held?.quick || held.side !== 'back') return;
    const el = heldRef.current?.el;
    for (const an of el?.getAnimations({ subtree: true }) ?? []) {
      const end = an.effect?.getComputedTiming().endTime;
      const e = typeof end === 'number' ? end : 0;
      if (e > T) an.updatePlaybackRate(e / T);
    }
    const t = window.setTimeout(() => setHeld((x) => (x ? { ...x, quick: false } : x)), T + 40);
    return () => clearTimeout(t);
  }, [held?.quick, held?.side]);

  /* the keys follow the eye: the card drawn, or, once it is put back, its small card */
  useLayoutEffect(() => {
    const f = focusWas.current;
    focusWas.current = null;
    if (!f) return;
    if (p.s && heldRef.current?.el && !f.onAct) heldRef.current.el.focus({ preventScroll: true });
    else if (!p.s && f.was) minis.current.get(f.was)?.el?.focus({ preventScroll: true });
  }, [p.s]);

  /* ---------- the first frame: the reason of the address in sight, the pile dealt to the reasons ---------- */
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the view is mounted
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    const how = frame().how;
    /* the reason of the address is brought in sight, unless the frame puts the reader back where they were */
    if (p.reason && !p.s && !(how.pop || (how.first && how.y != null))) {
      const s = r.querySelector(`.provers-reason[data-reason="${CSS.escape(p.reason)}"]`);
      if (s) setTimeout(() => scrollTo(s, false, { block: 'center' }), 0);
    }
    /* the pile opens: its cards are dealt to their reasons, in reading order, with the page (the last has landed within
       half a second). Where no pile is on screen (a narrow window) there is nothing to deal from */
    const pr = pileRef.current?.el?.getBoundingClientRect();
    const dealt = !!pr && pr.width > 0 && !p.s;
    if (dealt && pr && !reduced()) {
      const step = Math.min(14, 220 / Math.max(1, minis.current.size));
      let i = 0;
      for (const c of minis.current.values()) {
        const b = c.el?.getBoundingClientRect();
        if (!b) continue;
        flight(
          c,
          new DOMRect(pr.left + pr.width / 2 - b.width / 2, pr.top + pr.height * 0.3 - b.height / 2, b.width, b.height),
          { delay: i++ * step, duration: 260, entrance: true },
        );
      }
    }
    reveal(
      r.querySelectorAll(
        `.provers-lede, .provers-more, .provers-reason > header, .provers-def${dealt ? '' : ', .provers-minis'}`,
      ),
      { stagger: 18, y: 6 },
    );
  }, []);
  /* another reason: brought in sight, unless Back or Forward put the reader back */
  const was = useRef(p.reason);
  useEffect(() => {
    const before = was.current;
    was.current = p.reason;
    if (!p.reason || p.reason === before || p.s || frame().how.pop) return;
    const s = root.current?.querySelector(`.provers-reason[data-reason="${CSS.escape(p.reason)}"]`);
    if (s) scrollTo(s, true, { block: 'center' });
  }, [p.reason, p.s]);

  /* ---------- the moves ---------- */
  const putAway = (): void => up(putBack(p, prev()));
  const step = (d: number): void => {
    const i = order.findIndex((x) => x.id === p.s);
    if (i < 0) return;
    const n = order[(i + d + order.length) % order.length];
    if (n) go(notRunHref(slug(n.reason), n.id), { replace: true });
  };
  const flip = (): void => setHeld((x) => (x ? { ...x, side: x.side === 'back' ? 'front' : 'back' } : x));
  useKeys({
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    ArrowRight: () => {
      if (!p.s) return false;
      step(1);
      return undefined;
    },
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    ArrowLeft: () => {
      if (!p.s) return false;
      step(-1);
      return undefined;
    },
    f: () => {
      if (!held) return false;
      flip();
      return undefined;
    },
    /* the way back: Put back, to the address the card was drawn from; else Provers */
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    Escape: () => {
      if (p.s) putAway();
      else back();
      return undefined;
    },
  });

  const src = held ? V.not_run.find((x) => x.id === held.n.id)?.source?.url : null;
  const hasCard = !!held || !!leaving;
  return (
    <div className="page provers provers-nr" ref={root}>
      <Crumb to="/">Provers</Crumb>
      <div className="provers-nrg">
        <div className="provers-nrl">
          <h1 className="h1" tabIndex={-1} data-autofocus="">
            Systems not run
          </h1>
          <p className="prose provers-lede">{notRunLede()}</p>
          <p className="provers-more">
            <A className="lnk" href="/rules/not-run">
              Rules: why a system is not run
            </A>
          </p>
          <div className="provers-reasons">
            {groups.map(({ reason, def, list }) => {
              const id = slug(reason);
              return (
                <section
                  key={reason}
                  className={`provers-reason${p.reason && id === p.reason ? ' is-on' : ''}`}
                  data-reason={id}
                >
                  <header>
                    <h2 className="h3">
                      <A href={notRunHref(id)}>{reason}</A>
                    </h2>
                    <span className="label">{`${list.length} of ${B.notRun.length}`}</span>
                  </header>
                  <p className="provers-def">{words(def)}</p>
                  <div className="provers-minis">
                    {list.map((n) => (
                      <Card
                        key={n.id}
                        kind="notrun"
                        data={n}
                        size="mini"
                        className={drawn && n.id === drawn.id ? 'is-out' : undefined}
                        ref={(h) => {
                          if (h) minis.current.set(n.id, h);
                          else minis.current.delete(n.id);
                        }}
                        onClick={(e) => {
                          if (p.s === n.id) putAway();
                          else go(notRunHref(id, n.id), { from: e.currentTarget, replace: !!p.s });
                        }}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
        <aside className={`provers-deck hand-size${hasCard ? ' has-card' : ''}`} aria-label="The card drawn">
          <div className="provers-deckc">
            <Card
              kind="pile"
              data={{ count: B.notRun.length, label: 'systems not run' }}
              size="hand"
              live={false}
              data-key="pile:not-run"
              aria-hidden="true"
              ref={(h) => {
                pileRef.current = h;
              }}
            />
            {leaving ? (
              <Card
                key={`gone-${leaving.key}`}
                kind="notrun"
                data={leaving.n}
                size="hand"
                side={leaving.side}
                className="provers-drawn"
                ref={(h) => {
                  leavingRef.current = h?.el ?? null;
                }}
              />
            ) : null}
            {held ? (
              <Card
                key={`held-${held.key}`}
                kind="notrun"
                data={held.n}
                size="hand"
                side={held.side}
                className={held.quick ? 'provers-drawn is-quick' : 'provers-drawn'}
                onClick={flip}
                ref={(h) => {
                  heldRef.current = h;
                }}
              />
            ) : null}
          </div>
          <div className="provers-decka" ref={decka}>
            {held ? (
              <>
                <div className="seg">
                  <button
                    type="button"
                    className="btn"
                    data-step="-1"
                    aria-label="The system before"
                    onClick={() => step(-1)}
                  >
                    <Arrow back />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    data-step="1"
                    aria-label="The next system"
                    onClick={() => step(1)}
                  >
                    <Arrow />
                  </button>
                </div>
                <a
                  className="btn provers-src"
                  target="_blank"
                  rel="noopener noreferrer"
                  hidden={!src}
                  href={src || undefined}
                >
                  Source
                  <OutIcon />
                </a>
                <button type="button" className="btn provers-put" onClick={putAway}>
                  Put back
                </button>
              </>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
