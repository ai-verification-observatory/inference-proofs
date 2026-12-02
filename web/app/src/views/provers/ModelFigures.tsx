/* A model's page of figures (./figures.ts): serving one reply and its two sides; where the board holds them, the
   replies served at once and the share of same tokens; the provers run on it. */
import { getRouteApi } from '@tanstack/react-router';
import type { RefObject } from 'react';
import type { Rung } from '../../data/ip';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { Fig } from '../../frame/pieces';
import { fmt, sig, whole } from '../../lib/format';
import { vars } from '../../lib/vars';
import { type Figures, fidAt, figures } from './figures';
import { NilFig } from './parts';

const rootApi = getRouteApi('__root__');

export function ModelFigures({
  r,
  bodyRef,
  h1Ref,
}: {
  r: Rung;
  bodyRef: RefObject<HTMLDivElement | null>;
  h1Ref: RefObject<HTMLHeadingElement | null>;
}) {
  const { board: B } = rootApi.useLoaderData();
  const fg = figures(B, r);
  return (
    <div className="provers-mbody" ref={bodyRef}>
      <h1 className="h1" tabIndex={-1} data-autofocus="" ref={h1Ref}>
        {r.model}
      </h1>
      <p className="label provers-mmeta">{fg.meta}</p>
      <ServingOne s={fg.serving} prompt={B.ip.request.prompt_tokens} reply={B.ip.request.output_tokens} />
      {/* the serving ladder: replies per GPU-second by replies served at once */}
      {fg.ladder.length ? (
        <section className="provers-sec">
          <h2 className="h3">Replies served at once</h2>
          <p className="label">{fg.ladderOn}</p>
          <ol className={`provers-lad ${vars({ '--n': fg.ladder.length })}`}>
            {fg.ladder.map((l) => (
              <li key={l.concurrency} className={l.on ? 'is-on' : ''} aria-current={l.on ? 'true' : undefined}>
                <span className="provers-lv">{sig(l.rps)}</span>
                <i className={vars({ '--f': l.f.toFixed(4) })} />
                <span className="provers-lc">{whole(l.concurrency)}</span>
                {l.on ? <span className="provers-lf label">full load</span> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {fg.fid ? <SameTokens fid={fg.fid} /> : null}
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
  );
}

/* one reply; where the board holds them, its two sides to scale; a side with no record says so */
function ServingOne({ s, prompt, reply }: { s: Figures['serving']; prompt: number; reply: number }) {
  if (s.kind === 'none')
    return (
      <section className="provers-sec">
        <h2 className="h3">Serving one reply</h2>
        <p className="provers-nilp">
          <NilFig word="not measured" />
          <span className="label">{s.cause}</span>
        </p>
      </section>
    );
  const fa = vars({ '--provers-f': s.scale?.a ?? '1 1 0' });
  const fb = vars({ '--provers-f': s.scale?.b ?? '1 1 0' });
  return (
    <section className="provers-sec">
      <h2 className="h3">Serving one reply</h2>
      <p className="label">{`GPU time, ${prompt} prompt tokens and ${reply} reply tokens`}</p>
      {s.scale ? (
        <div className="provers-two" aria-hidden="true">
          <i className={fa} />
          <i className={fb} />
        </div>
      ) : (
        <p className="provers-nilp">
          <Fig text={fmt.gpus(s.gpu)} />
        </p>
      )}
      {s.prompt == null && s.reply == null ? (
        <p className="label provers-nos">Reading the prompt, writing the reply: not measured</p>
      ) : (
        <dl className="provers-split">
          <div className={fa}>
            <dt className="label">Reading the prompt</dt>
            <dd>{s.prompt == null ? <NilFig word="not measured" /> : <Fig text={fmt.gpus(s.prompt)} />}</dd>
          </div>
          <div className={fb}>
            <dt className="label">Writing the reply</dt>
            <dd>{s.reply == null ? <NilFig word="not measured" /> : <Fig text={fmt.gpus(s.reply)} />}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

/* the share of same tokens, as a prover's page draws it: a square on a dotted line, the prover's full in the model's
   ink, the copies hollow */
function SameTokens({ fid }: { fid: NonNullable<Figures['fid']> }) {
  return (
    <section className="provers-sec">
      <h2 className="h3">{fid.title}</h2>
      <p className="label">{`Reply tokens that match the original model’s, from ${fid.lo} % to 100 %`}</p>
      <ul className={`provers-fid ${vars({ '--ticks': fid.ticks.length - 1 })}`}>
        <li className="provers-fax" aria-hidden="true">
          <span />
          <span />
          <span className="provers-ft">
            {fid.ticks.map((t) => (
              <em key={t.v} className={`${t.at === 'mid' ? '' : `is-${t.at}`} ${vars({ '--provers-l': t.left })}`}>
                {t.text}
              </em>
            ))}
          </span>
        </li>
        {fid.rows.map((x) => (
          <li key={x.key} className={x.s ? 'is-prover' : ''}>
            {x.s ? (
              <A className="provers-fn" href={`/p/${x.s.id}/fidelity`} title={x.name} aria-label={x.name}>
                {x.name}
              </A>
            ) : (
              <span className="provers-fn">{x.name}</span>
            )}
            <Fig text={fmt.pct(x.pct)} />
            <span className="provers-ft">
              <i className={`provers-fq ${vars({ '--provers-l': fidAt(fid.lo, x.pct) })}`} />
            </span>
          </li>
        ))}
      </ul>
      {fid.none ? <p className="label provers-nof">{fid.none}</p> : null}
    </section>
  );
}
