/* A model's card and its serving figures (js/provers.js `model`): the card held at the left (turned by a click, f or
   the button), the next and the previous model beside it (the arrows), and the page of its figures: serving one reply
   and its two sides, the replies served at once, the share of same tokens beside the standard copies, the provers run
   on it. A model the board does not hold is the frame's page of nothing. */
import { getRouteApi } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { useKeys } from '../../app/keys';
import { reveal } from '../../app/motion';
import { go } from '../../app/nav';
import { arrive, FADE } from '../../app/spring';
import { frame } from '../../app/store';
import { Card, copies, ink, type Side, useCardWorld } from '../../card';
import type { Rung } from '../../data/ip';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Arrow, Crumb, Fig, Lost, TurnIcon } from '../../frame/pieces';
import { fmt, params, sig, whole } from '../../lib/format';
import { reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { short, val } from './model';
import { inked, NilFig } from './parts';

const route = getRouteApi('/m/{-$id}');
const rootApi = getRouteApi('__root__');

/* 'a, b and c' */
const list = (a: readonly (string | number)[]): string =>
  a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : String(a[0]);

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
  const [side, setSide] = useState<Side>('front');
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heldBox = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement | null>(null);
  const i = B.rungs.findIndex((x) => x.id === r.id);
  const near = (d: number): Rung | null => (i < 0 ? null : (B.rungs[i + d] ?? null));
  const turnM = (): void => setSide((s) => (s === 'back' ? 'front' : 'back'));

  /* another model: the same card, another record, face up; the page of figures arrives again */
  const shown = useRef(r);
  const focusWas = useRef<{ near: string | null; lost: boolean } | null>(null);
  if (shown.current !== r && typeof document !== 'undefined') {
    const at = document.activeElement;
    const k = at instanceof HTMLElement ? (at.dataset.near ?? null) : null;
    focusWas.current = {
      near: k,
      lost: !at || at === document.body || !!body.current?.contains(at) || at.id === 'stage',
    };
    shown.current = r;
    if (side !== 'front') setSide('front');
  }

  /* the bars of the serving ladder grow from their foot, all within 500 ms */
  const grow = (): void => {
    if (reduced() || frame().still) return;
    const bars = [...(body.current?.querySelectorAll<HTMLElement>('.provers-lad i') ?? [])];
    const step = Math.min(12, 200 / Math.max(1, bars.length));
    bars.forEach((b, k) => {
      arrive(b, { sy: 0 }, { feel: FADE, delay: k * step });
    });
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the view is mounted
  useLayoutEffect(() => {
    const n = root.current;
    if (n) reveal(n.querySelectorAll('.provers-mbody > *, .provers-acts'), { stagger: 22, y: 8 });
    grow();
  }, []);
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on another model only
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const n = root.current;
    if (n) reveal(n.querySelectorAll('.provers-mbody > *'), { stagger: 20, y: 6 });
    grow();
    const f = focusWas.current;
    focusWas.current = null;
    if (!f) return;
    if (f.near) {
      const a = heldBox.current?.querySelector<HTMLElement>(`[data-near="${f.near}"]`);
      if (a && !a.hidden) a.focus({ preventScroll: true });
      else card.current?.focus({ preventScroll: true });
    } else if (f.lost) body.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [r]);

  const stepTo = (d: number): boolean | undefined => {
    const o = near(d);
    if (!o) return false;
    go(`/m/${o.id}`, { replace: true });
    return undefined;
  };
  useKeys({
    f: () => {
      turnM();
      return undefined;
    },
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    ArrowLeft: () => stepTo(-1),
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    ArrowRight: () => stepTo(1),
  });

  const sv = r.serving;
  const g = val(sv.gpu_s);
  const pg = val(sv.prompt_gpu_s);
  const rg = val(sv.reply_gpu_s);
  const cause = sv.cause || 'not measured';
  const split = pg != null && rg != null;
  const fa = vars({ '--provers-f': split && pg != null ? `${(pg * 1e4).toFixed(0)} 1 0` : '1 1 0' });
  const fb = vars({ '--provers-f': split && rg != null ? `${(rg * 1e4).toFixed(0)} 1 0` : '1 1 0' });

  /* the share of same tokens: the model's standard copies, and the provers run on it, on one line each */
  const cps = copies(r).map((c) => ({ name: c.name, pct: c.percent, bits: c.bits, s: null }));
  const provs = r.systems
    .filter((s) => s.fidelity.percent != null)
    .map((s) => ({ name: s.name, pct: s.fidelity.percent ?? 0, bits: 0, s }));
  const nof = r.systems.filter((s) => s.fidelity.percent == null);
  const rowsF = [...cps, ...provs].sort((a, b) => b.pct - a.pct);
  const lo = rowsF.length ? Math.min(60, Math.floor(Math.min(...rowsF.map((x) => x.pct)) / 10) * 10) : 60;
  const at = (v: number): string => `${(((v - lo) / (100 - lo)) * 100).toFixed(2)}%`;
  const ticks: number[] = [];
  for (let v = lo; v <= 100; v += 10) ticks.push(v);
  const mx = sv.ladder.length ? Math.max(...sv.ladder.map((l) => l.replies_per_gpu_s)) : 1;

  return (
    <div className={`page provers provers-mv ${inked(ink(w, r))}`} ref={root}>
      <Crumb to="/">Provers</Crumb>
      <div className="provers-mg">
        <div className="provers-mheld hand-size" ref={heldBox}>
          <Card
            kind="model"
            data={r}
            size="hand"
            side={side}
            data-key={`model:${r.id}`}
            onClick={turnM}
            ref={(h) => {
              card.current = h?.el ?? null;
            }}
          />
          <div className="provers-acts">
            <button
              type="button"
              className="btn provers-mturn"
              aria-pressed={side === 'back' ? 'true' : 'false'}
              onClick={turnM}
            >
              <TurnIcon />
              <span>Turn over</span>
            </button>
            <div className="seg">
              {[-1, 1].map((d) => {
                const o = near(d);
                return (
                  <A
                    key={d}
                    className="btn"
                    data-near={String(d)}
                    href={o ? `/m/${o.id}` : '/'}
                    hidden={!o}
                    aria-label={
                      o ? `${d < 0 ? 'The larger model, ' : 'The smaller model, '}${short(o.model)}` : undefined
                    }
                  >
                    {o && d < 0 ? (
                      <>
                        <Arrow back />
                        <span>{short(o.model)}</span>
                      </>
                    ) : null}
                    {o && d > 0 ? (
                      <>
                        <span>{short(o.model)}</span>
                        <Arrow />
                      </>
                    ) : null}
                  </A>
                );
              })}
            </div>
          </div>
        </div>
        <div className="provers-mbody" ref={body}>
          <h1 className="h1" tabIndex={-1} data-autofocus="">
            {r.model}
          </h1>
          <p className="label provers-mmeta">
            {`${r.publisher || ''}, ${params(r.parameters_total)} parameters${r.parameters_active && r.parameters_active !== r.parameters_total ? `, ${params(r.parameters_active)} active in a reply` : ''}`}
          </p>
          {/* one reply; where the board holds them, its two sides to scale; a side with no record says so */}
          <section className="provers-sec">
            <h2 className="h3">Serving one reply</h2>
            {g == null ? (
              <p className="provers-nilp">
                <NilFig word="not measured" />
                <span className="label">{cause}</span>
              </p>
            ) : (
              <>
                <p className="label">
                  {`GPU time, ${B.ip.request.prompt_tokens} prompt tokens and ${B.ip.request.output_tokens} reply tokens`}
                </p>
                {split ? (
                  <div className="provers-two" aria-hidden="true">
                    <i className={fa} />
                    <i className={fb} />
                  </div>
                ) : (
                  <p className="provers-nilp">
                    <Fig text={fmt.gpus(g)} />
                  </p>
                )}
                {pg == null && rg == null ? (
                  <p className="label provers-nos">Reading the prompt, writing the reply: not measured</p>
                ) : (
                  <dl className="provers-split">
                    <div className={fa}>
                      <dt className="label">Reading the prompt</dt>
                      <dd>{pg == null ? <NilFig word="not measured" /> : <Fig text={fmt.gpus(pg)} />}</dd>
                    </div>
                    <div className={fb}>
                      <dt className="label">Writing the reply</dt>
                      <dd>{rg == null ? <NilFig word="not measured" /> : <Fig text={fmt.gpus(rg)} />}</dd>
                    </div>
                  </dl>
                )}
              </>
            )}
          </section>
          {/* the serving ladder: replies per GPU-second by replies served at once. Drawn when the board holds it */}
          {sv.ladder.length ? (
            <section className="provers-sec">
              <h2 className="h3">Replies served at once</h2>
              <p className="label">{`Replies per GPU-second${sv.gpus ? `, on ${sv.gpus} × ${sv.gpu_model}` : ''}`}</p>
              <ol className={`provers-lad ${vars({ '--n': sv.ladder.length })}`}>
                {sv.ladder.map((l) => {
                  const on = l.concurrency === sv.concurrency;
                  return (
                    <li key={l.concurrency} className={on ? 'is-on' : ''} aria-current={on ? 'true' : undefined}>
                      <span className="provers-lv">{sig(l.replies_per_gpu_s)}</span>
                      <i className={vars({ '--f': (l.replies_per_gpu_s / mx).toFixed(4) })} />
                      <span className="provers-lc">{whole(l.concurrency)}</span>
                      {on ? <span className="provers-lf label">full load</span> : null}
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}
          {/* the share of same tokens: drawn when one has a figure. The drawing of a prover's page: a square on a dotted
              line, the prover's full in the model's ink, the copies hollow */}
          {rowsF.length ? (
            <section className="provers-sec">
              <h2 className="h3">
                {`Same tokens as the original${cps.length ? `, beside ${cps.length > 1 ? 'copies' : 'a copy'} at ${list(cps.map((c) => c.bits))} bits` : ''}`}
              </h2>
              <p className="label">{`Reply tokens that match the original model’s, from ${lo} % to 100 %`}</p>
              <ul className={`provers-fid ${vars({ '--ticks': ticks.length - 1 })}`}>
                <li className="provers-fax" aria-hidden="true">
                  <span />
                  <span />
                  <span className="provers-ft">
                    {ticks.map((v, k) => (
                      <em
                        key={v}
                        className={`${k === 0 ? 'is-start' : k === ticks.length - 1 ? 'is-end' : ''} ${vars({ '--provers-l': at(v) })}`}
                      >
                        {`${v} %`}
                      </em>
                    ))}
                  </span>
                </li>
                {rowsF.map((x) => (
                  <li key={x.s ? `p-${x.s.id}` : `c-${x.name}`} className={x.s ? 'is-prover' : ''}>
                    {x.s ? (
                      <A className="provers-fn" href={`/p/${x.s.id}/fidelity`} title={x.name} aria-label={x.name}>
                        {x.name}
                      </A>
                    ) : (
                      <span className="provers-fn">{x.name}</span>
                    )}
                    <Fig text={fmt.pct(x.pct)} />
                    <span className="provers-ft">
                      <i className={vars({ '--provers-l': at(x.pct) })} />
                    </span>
                  </li>
                ))}
              </ul>
              {nof.length ? (
                <p className="label provers-nof">{`Not measured: ${nof.map((s) => s.name).join(', ')}`}</p>
              ) : null}
            </section>
          ) : null}
          <section className="provers-sec">
            <h2 className="h3">{r.systems.length ? 'Provers run on it' : 'No prover run yet'}</h2>
            <div className="provers-on">
              {r.systems.map((s) => {
                const sys = B.system(s.id);
                return sys ? <ProverCard key={s.id} system={sys} size="mini" /> : null;
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
