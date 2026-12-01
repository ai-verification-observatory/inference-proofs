/* A model's card and its serving figures: the card held at the left (turned by a click, f or the button), the next and
   the previous model beside it (the arrows), and the page of its figures (./ModelFigures.tsx). A model the board does
   not hold is the frame's page of nothing. */
import { getRouteApi } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { useKeys } from '../../app/keys';
import { reveal } from '../../app/motion';
import { go, url } from '../../app/nav';
import { Card, ink, type Side, useCardWorld } from '../../card';
import { shortModel } from '../../card/model';
import type { Rung } from '../../data/ip';
import { Arrow, Crumb, Lost, TurnIcon } from '../../frame/pieces';
import { ModelFigures } from './ModelFigures';
import { growBars, modelFocus, revealModel, useBefore } from './moves';
import { inked } from './parts';

const route = getRouteApi('/m/{-$id}');
const rootApi = getRouteApi('__root__');
const NEAR = [-1, 1] as const;
type Near = (typeof NEAR)[number];

export function Model() {
  const { p } = route.useLoaderData();
  const { board: B } = rootApi.useLoaderData();
  const r = B.rung(p.id);
  /* no model at this address: the frame's page for it, in one column */
  if (!r) return <Lost title="No model at this address" address={`/m/${p.id}`} />;
  return <ModelPage r={r} />;
}

function ModelPage({ r }: { r: Rung }) {
  const { board: B } = rootApi.useLoaderData();
  const w = useCardWorld();
  /* the side up, for the model it was turned on: another model comes face up */
  const [turned, setTurned] = useState<{ id: string; side: Side }>({ id: r.id, side: 'front' });
  const side: Side = turned.id === r.id ? turned.side : 'front';
  const turn = (): void => setTurned({ id: r.id, side: side === 'back' ? 'front' : 'back' });
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const h1 = useRef<HTMLHeadingElement>(null);
  const card = useRef<HTMLElement | null>(null);
  const nearEls = useRef(new Map<Near, HTMLAnchorElement>());
  const i = B.rungs.findIndex((x) => x.id === r.id);
  const near = (d: Near): Rung | null => (i < 0 ? null : (B.rungs[i + d] ?? null));

  /* another model: the same card, another record, face up; where the focus was, read before it is drawn */
  const change = useBefore(r, () => modelFocus(body.current));
  /* the first drawing: the page of figures comes up, the bars grow */
  useLayoutEffect(() => {
    if (root.current) revealModel(root.current);
    if (body.current) growBars(body.current);
  }, []);
  /* another model: the page of figures arrives again, and the focus stays on the arrow it was on (else the card), or
     comes to the title when it was lost */
  useLayoutEffect(() => {
    const f = change;
    if (!f) return;
    if (body.current) {
      reveal(body.current.children, { stagger: 20, y: 6 });
      growBars(body.current);
    }
    if (f.near) {
      const a = nearEls.current.get(f.near);
      if (a && !a.hidden) a.focus({ preventScroll: true });
      else card.current?.focus({ preventScroll: true });
    } else if (f.lost) h1.current?.focus({ preventScroll: true });
  }, [change]);

  const stepTo = (d: Near): boolean | undefined => {
    const o = near(d);
    if (!o) return false;
    go(`/m/${o.id}`, { replace: true });
    return undefined;
  };
  useKeys([
    [
      'f',
      () => {
        turn();
        return undefined;
      },
    ],
    ['ArrowLeft', () => stepTo(-1)],
    ['ArrowRight', () => stepTo(1)],
  ]);

  return (
    <div className={`page provers provers-mv ${inked(ink(w, r))}`} ref={root}>
      <Crumb to="/">Provers</Crumb>
      <div className="provers-mg">
        <div className="provers-mheld hand-size">
          <Card
            kind="model"
            data={r}
            size="hand"
            side={side}
            data-key={`model:${r.id}`}
            onClick={turn}
            ref={(h) => {
              card.current = h?.el ?? null;
            }}
          />
          <div className="provers-acts">
            <button
              type="button"
              className="btn provers-mturn"
              aria-pressed={side === 'back' ? 'true' : 'false'}
              onClick={turn}
            >
              <TurnIcon />
              <span>Turn over</span>
            </button>
            <div className="seg">
              {NEAR.map((d) => (
                <NearLink
                  key={d}
                  d={d}
                  o={near(d)}
                  linkRef={(el) => {
                    if (el) nearEls.current.set(d, el);
                    else nearEls.current.delete(d);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        <ModelFigures r={r} bodyRef={body} h1Ref={h1} />
      </div>
    </div>
  );
}

/* the larger model (-1) or the smaller one (1); hidden at the end of the board */
function NearLink({ d, o, linkRef }: { d: Near; o: Rung | null; linkRef: (el: HTMLAnchorElement | null) => void }) {
  const name = o ? shortModel(o.model) : '';
  return (
    <a
      ref={linkRef}
      className="btn"
      data-near={String(d)}
      href={url(o ? `/m/${o.id}` : '/')}
      hidden={!o}
      aria-label={o ? `${d < 0 ? 'The larger model, ' : 'The smaller model, '}${name}` : undefined}
    >
      {o && d < 0 ? (
        <>
          <Arrow back />
          <span>{name}</span>
        </>
      ) : null}
      {o && d > 0 ? (
        <>
          <span>{name}</span>
          <Arrow />
        </>
      ) : null}
    </a>
  );
}
