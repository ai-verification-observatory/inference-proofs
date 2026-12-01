/* The head of a prover's page (head() of js/prover.js): the standing as the title, then the card's own figure restated
   with what the card does not print (its n, its range, the replies a proof covers), then the other multiple one size
   down, then the facts. */
import type { ReactNode } from 'react';
import { href, model as modelAddr } from '../../app/addr';
import { A } from '../../frame/link';
import { Standing } from '../../frame/pieces';
import { F, FigOf, Out, Rec, Rule, T, Term } from './bits';
import { type Ctx, modelWords, num, plural, rankOf, short, sig, span, standingWords, val } from './model';

/* a name with a hyphen stays whole on its line */
function nw(name: string): ReactNode[] {
  return name.split(/(\S+-\S+)/).map((p, i) =>
    i % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a name keep their order
      <span key={i} className="prover-nw">
        {T(p)}
      </span>
    ) : p ? (
      T(p)
    ) : null,
  );
}

function Rank({ c }: { c: Ctx }) {
  const r = rankOf(c.s, c.row);
  if (!r) return null;
  if (r.kind === 'place')
    return (
      <p className="prover-rank" data-part="position">
        <b>{r.position}</b>
        <span className="d">{T(r.of)}</span>
      </p>
    );
  return (
    <p className="prover-rank is-none">
      <span className="d">{T(r.words)}</span>
    </p>
  );
}

type Fact = { k: string; v: ReactNode; part?: string; cls?: string };

export function Head({ c }: { c: Ctx }) {
  const { s, ip, sys, gpu } = c;
  const r = s.rungRef;
  const n = s.sessions.length;
  const served = val(r.serving.gpu_s);
  const gen = val(s.generation_gpu_s);
  const prov = val(s.proving_gpu_s);
  const baseCause = served == null ? r.serving.cause : null;
  const cause = baseCause ? <p className="prover-sub">{T(baseCause)}</p> : null;
  const px = val(s.proving_x);
  const tx = val(s.total_x);
  const per = `${plural(s.replies_per_proof ?? 0, 'reply', 'replies')} per proof`;
  /* the card's own figure first, with what the card does not print; then the other multiple, one size down */
  const lead =
    px == null ? (
      <>
        <p className="label">
          <Rule section="figures" item="proving">
            Proving vs serving
          </Rule>
        </p>
        <p className="prover-claim-fig">
          <FigOf o={s.proving_x} kind="x" cls="is-l" />
        </p>
        {cause}
        <p className="prover-terms" data-part="replies-per-proof">
          {T(per)}
        </p>
      </>
    ) : (
      <>
        <p className="label">
          <Rule section="figures" item="proving">
            Proving one reply costs
          </Rule>
        </p>
        <p className="prover-claim-fig">
          <F n={sig(px)} u="×" cls="is-l" />
          <span className="label">serving it</span>
        </p>
        <p className="prover-terms">{T(span(s.proving_x, 'x'))}</p>
        <p className="prover-terms" data-part="replies-per-proof">
          {T(per)}
        </p>
      </>
    );
  const sum =
    tx != null && gen != null && prov != null && served != null ? (
      <p className="prover-sub">
        {T(
          `${num(gen, 'gpus')} GPU-s writing + ${num(prov, 'gpus')} GPU-s proving, over ${num(served, 'gpus')} GPU-s serving`,
        )}
      </p>
    ) : null;
  const tps = val(s.tokens_per_gpu_s);
  const rate = tps != null ? <p className="prover-sub">{T(`${sig(tps)} proved tokens/s per ${gpu}`)}</p> : null;
  const total =
    tx == null ? (
      <>
        <p className="label">
          <Rule section="figures" item="multiple">
            Cost vs serving
          </Rule>
        </p>
        <p className="prover-claim-fig">
          <FigOf o={s.total_x} kind="x" cls="is-m" />
        </p>
        {cause}
        {rate}
      </>
    ) : (
      <>
        <p className="label">
          <Rule section="figures" item="multiple">
            Writing a reply this prover’s way, then proving it, costs
          </Rule>
        </p>
        <p className="prover-claim-fig">
          <F n={sig(tx)} u="×" cls="is-m" />
          <span className="label">serving it</span>
        </p>
        <p className="prover-sub">{T(span(s.total_x, 'x'))}</p>
        {sum}
        {rate}
      </>
    );

  const pin = sys?.pin ?? null;
  const facts: Fact[] = [];
  facts.push({
    k: 'Model',
    v: (
      <>
        <A className="lnk" href={modelAddr(r.id)}>
          {nw(r.model)}
        </A>
        <span className="prover-sub">{T(modelWords(r))}</span>
      </>
    ),
    part: 'model',
  });
  if (s.repo)
    facts.push({
      k: 'Source',
      v: (
        <>
          <Out href={pin ? String(pin.url) : `https://github.com/${s.repo}/tree/${s.commit}`}>
            {s.repo + (pin ? ` #${pin.pull}` : '')}
          </Out>
          <span className="prover-sub">{T(`at commit ${short(s.commit)}`)}</span>
        </>
      ),
      part: 'imprint',
    });
  else facts.push({ k: 'Source', v: <span className="muted">not stated</span>, part: 'imprint' });
  if (sys?.paper) facts.push({ k: 'Paper', v: <Out href={sys.paper}>PDF, at the pinned commit</Out> });
  facts.push({
    k: 'Scope',
    v: (
      <>
        <Term word="further reply">one more proved reply</Term>
        {', after the one-time work'}
        <span className="prover-sub">
          {T(
            `${n ? `${plural(n, 'session')} · ` : ''}${ip.request.prompt_tokens} prompt tokens, ${ip.request.output_tokens} reply tokens, ${ip.request.decoding}`,
          )}
        </span>
      </>
    ),
  });
  if (pin)
    facts.push({
      k: 'Version',
      v: (
        <>
          <Out href={String(pin.url)}>{`PR #${pin.pull}`}</Out>
          {pin.merged ? null : ' · not merged upstream'}
          {pin.by_owner ? (
            <>
              {' · '}
              <A className="lnk" href={href('about')}>
                by this project’s owner
              </A>
            </>
          ) : null}
          <span className="prover-sub">
            {T(`upstream ${short(pin.upstream_commit)}: ${pin.upstream_outcome} (`)}
            <Rec path={String(pin.record)} />
            {')'}
          </span>
        </>
      ),
      part: 'pin',
      cls: 'is-wide',
    });

  return (
    <header className="prover-head">
      <div className="prover-title">
        <h1 className="h1 prover-name">{s.name}</h1>
        <Rank c={c} />
        <p className="prover-standing" data-part="standing">
          <Standing passed={s.passed} standing={s.standing} />
          <span>{T(standingWords(s))}</span>
        </p>
      </div>
      <div className="prover-claims">
        <div className="prover-claim is-lead" data-part="proving">
          {lead}
        </div>
        <div className="prover-claim is-total" data-part="total">
          {total}
        </div>
      </div>
      <dl className="prover-facts">
        {facts.map((f) => (
          <div key={f.k} data-part={f.part} className={f.cls}>
            <dt className="label">{f.k}</dt>
            <dd>{f.v}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
