/* The systems not run: small dark cards under their reason; one drawn at a time (?s=<system>) lands on the deck, its
   reason and its cited fact on its back (./deck.ts). Where no deck stands beside the list (a narrow window) the card
   drawn is held over the page. */
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { slug } from '../../app/addr';
import { useKeys } from '../../app/keys';
import { scrollTo } from '../../app/motion';
import { back, go, prev, up } from '../../app/nav';
import { frame } from '../../app/store';
import { words } from '../../app/words';
import { Card, type CardHandle } from '../../card';
import { A } from '../../frame/link';
import { Arrow, Crumb, OutIcon } from '../../frame/pieces';
import { reduced } from '../../lib/media';
import { useTimeout } from '../../lib/time';
import { firstDeck, nextDeck } from './deck';
import { notRunHref, putBack } from './def';
import { notRunLede, reasons } from './model';
import { dealNotRun, deckView, drawFly, putBackFly } from './nrMoves';

const route = getRouteApi('/not-run/{-$reason}');
const rootApi = getRouteApi('__root__');

export function NotRunView() {
  const { p } = route.useLoaderData();
  const { board: B, view: V } = rootApi.useLoaderData();
  const groups = reasons(B.notRun);
  const order = groups.flatMap((g) => g.list);
  const drawn = p.s ? (B.notRun.find((x) => x.id === p.s) ?? null) : null;
  const root = useRef<HTMLDivElement>(null);
  const pile = useRef<CardHandle | null>(null);
  const held = useRef<CardHandle | null>(null);
  const leavingEl = useRef<HTMLElement | null>(null);
  const decka = useRef<HTMLDivElement>(null);
  const minis = useRef(new Map<string, CardHandle>());
  const sections = useRef(new Map<string, HTMLElement>());
  const [first] = useState(() => ({ reason: p.reason, s: p.s }));
  const later = useTimeout();

  /* the deck follows the address: another system drawn, put back, or the next one */
  const [deck, setDeck] = useState(() => firstDeck(p.s, drawn));
  if (deck.s !== p.s)
    setDeck(
      nextDeck(
        deck,
        p.s,
        drawn,
        deckView({
          quiet: reduced() || frame().still,
          held: held.current,
          mini: drawn ? (minis.current.get(drawn.id) ?? null) : null,
          buttons: decka.current,
        }),
      ),
    );
  const { leaving, draw } = deck;

  /* the card put back: from the deck to its small card, fading as it goes, then gone */
  useLayoutEffect(() => {
    if (!leaving) return;
    putBackFly(leavingEl.current, leaving.from, minis.current.get(leaving.h.n.id)?.el ?? null, () =>
      setDeck((d) => (d.leaving === leaving ? { ...d, leaving: null } : d)),
    );
  }, [leaving]);
  /* a card drawn: one move, it leaves its small card and turns on the way, and lands on the deck; the buttons come
     when it has landed */
  useLayoutEffect(() => {
    if (!draw?.animate || !held.current) return;
    drawFly(held.current, draw.from, decka.current);
    setDeck((d) => (d.held?.key === draw.key ? { ...d, held: { ...d.held, side: 'back' } } : d));
  }, [draw]);
  /* the keys follow the eye: the card drawn, or, once it is put back, its small card */
  const { focus, s } = deck;
  useLayoutEffect(() => {
    if (!focus) return;
    if (s && !focus.onAct) held.current?.focus();
    else if (!s && focus.was) minis.current.get(focus.was)?.focus();
  }, [focus, s]);

  /* the first drawing: the reason of the address in sight (unless the frame puts the reader back where they were), the
     pile dealt to the reasons */
  useLayoutEffect(() => {
    const how = frame().how;
    const sec = first.reason ? sections.current.get(first.reason) : undefined;
    if (sec && !first.s && !(how.kind === 'pop' || (how.kind === 'first' && how.y != null)))
      later.start(() => scrollTo(sec, false, { block: 'center' }), 0);
    if (root.current) dealNotRun(root.current, pile.current, minis.current.values(), !first.s);
  }, [first, later]);
  /* another reason: brought in sight, unless Back or Forward put the reader back */
  const reasonWas = useRef(p.reason);
  useEffect(() => {
    const was = reasonWas.current;
    reasonWas.current = p.reason;
    const sec = p.reason ? sections.current.get(p.reason) : undefined;
    if (!sec || p.reason === was || p.s || frame().how.kind === 'pop') return;
    scrollTo(sec, true, { block: 'center' });
  }, [p.reason, p.s]);

  /* ---------- the moves ---------- */
  const putAway = (): void => up(putBack(p, prev()));
  const step = (d: number): void => {
    const i = order.findIndex((x) => x.id === p.s);
    const n = order[(i + d + order.length) % order.length];
    if (i >= 0 && n) go(notRunHref(slug(n.reason), n.id), { replace: true });
  };
  const flip = (): void =>
    setDeck((d) => (d.held ? { ...d, held: { ...d.held, side: d.held.side === 'back' ? 'front' : 'back' } } : d));
  useKeys([
    [
      'ArrowRight',
      () => {
        if (!p.s) return false;
        step(1);
        return undefined;
      },
    ],
    [
      'ArrowLeft',
      () => {
        if (!p.s) return false;
        step(-1);
        return undefined;
      },
    ],
    [
      'f',
      () => {
        if (!deck.held) return false;
        flip();
        return undefined;
      },
    ],
    /* the way back: Put back, to the address the card was drawn from; else Provers */
    [
      'Escape',
      () => {
        if (p.s) putAway();
        else back();
        return undefined;
      },
    ],
  ]);

  const src = deck.held ? V.not_run.find((x) => x.id === deck.held?.n.id)?.source?.url : null;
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
              Rules: exclusion criteria
            </A>
          </p>
          <div className="provers-reasons">
            {groups.map(({ reason, def, list }) => {
              const id = slug(reason);
              return (
                <section
                  key={reason}
                  ref={(el) => {
                    if (el) sections.current.set(id, el);
                    else sections.current.delete(id);
                  }}
                  className={`provers-reason${p.reason === id ? ' is-on' : ''}`}
                  data-reason={id}
                >
                  <header>
                    <h2 className="h3">
                      <A href={notRunHref(id)}>{reason}</A>
                    </h2>
                    <span className="label provers-rn">{`${list.length} of ${B.notRun.length}`}</span>
                  </header>
                  <p className="provers-def">{words(def)}</p>
                  <div className="provers-minis">
                    {list.map((n) => (
                      <Card
                        key={n.id}
                        kind="notrun"
                        data={n}
                        size="mini"
                        className={drawn?.id === n.id ? 'is-out' : undefined}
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
        <aside
          className={`provers-deck hand-size${deck.held || leaving ? ' has-card' : ''}`}
          aria-label="Selected system"
        >
          <div className="provers-deckc">
            <Card
              kind="pile"
              data={{ count: B.notRun.length, label: 'systems not run' }}
              size="hand"
              live={false}
              data-key="pile:not-run"
              aria-hidden="true"
              ref={(h) => {
                pile.current = h;
              }}
            />
            {leaving ? (
              <Card
                key={`gone-${leaving.h.key}`}
                kind="notrun"
                data={leaving.h.n}
                size="hand"
                side={leaving.h.side}
                className="provers-drawn"
                inert
                ref={(h) => {
                  leavingEl.current = h?.el ?? null;
                }}
              />
            ) : null}
            {deck.held ? (
              <Card
                key={`held-${deck.held.key}`}
                kind="notrun"
                data={deck.held.n}
                size="hand"
                side={deck.held.side}
                className="provers-drawn"
                onClick={flip}
                ref={(h) => {
                  held.current = h;
                }}
              />
            ) : null}
          </div>
          <div className="provers-decka" ref={decka}>
            {deck.held ? (
              <DeckActions src={src ?? null} step={step} putAway={putAway} />
            ) : (
              <p className="label provers-deckhint">Select any system to read its source</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/* the deck's buttons: the system before and the next one, its source, Put back */
function DeckActions({ src, step, putAway }: { src: string | null; step: (d: number) => void; putAway: () => void }) {
  return (
    <>
      <div className="seg">
        <button type="button" className="btn" data-step="-1" aria-label="Previous system" onClick={() => step(-1)}>
          <Arrow back />
        </button>
        <button type="button" className="btn" data-step="1" aria-label="Next system" onClick={() => step(1)}>
          <Arrow />
        </button>
      </div>
      <a className="btn provers-src" target="_blank" rel="noopener noreferrer" hidden={!src} href={src || undefined}>
        Source
        <OutIcon />
      </a>
      <button type="button" className="btn provers-put" onClick={putAway}>
        Close
      </button>
    </>
  );
}
