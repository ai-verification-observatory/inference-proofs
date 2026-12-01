// biome-ignore-all lint/security/noDangerouslySetInnerHtml: the site's own words (prover.json), drawn as prover.js drew them
/* Criteria (criteria() of js/prover.js): the grades in their one order, then one row a criterion: the question on three
   columns, the grade on two, the sentence and its track on five, the control on two. A row opens on what each step
   still needs, the record's words, and two folds: its evidence and why this grade. */
import { href, rule as ruleAddr, term as termAddr } from '../../app/addr';
import { ask } from '../../card';
import { A } from '../../frame/link';
import { Cell, Grade } from '../../frame/pieces';
import { Fold, html, NoRecord, ReadFrom, Rule, Svg, T, Term, X } from './bits';
import {
  type CritView,
  type Ctx,
  copyName,
  count,
  critView,
  fill,
  OFF_SCALE,
  pc,
  SCALE,
  STEPS,
  sig,
  type VGlyph,
} from './model';
import { SecHead } from './parts';

function GradeMark({ g }: { g: readonly [string, string] }) {
  return (
    <A className="mark" href={termAddr(g[0])}>
      <Cell ink={g[1]} />
      <b>{g[0]}</b>
    </A>
  );
}
function Scale() {
  return (
    <div className="prover-scale">
      <span className="prover-scale-g">
        <span className="label">Grades</span>
        {SCALE.map((g) => (
          <GradeMark key={g[0]} g={g} />
        ))}
      </span>
      <span className="prover-scale-g">
        {OFF_SCALE.map((g) => (
          <GradeMark key={g[0]} g={g} />
        ))}
      </span>
    </div>
  );
}

/* the drawing under Fidelity's criterion: matched leading tokens, the prover among the copies and the two thresholds */
function TokenBars({ c, g }: { c: Ctx; g: VGlyph }) {
  const { s, ip, row, vr } = c;
  const fid = vr?.fidelity;
  const f = g.facts ?? {};
  const me = s.fidelity.matched_leading_tokens;
  const max = ip.request.output_tokens;
  if (!fid?.controls) return null;
  const bar = fid.bar?.control;
  type Bar = { kind: 'copy' | 'need' | 'me'; v: number; label: React.ReactNode; key: string };
  const list: Bar[] = [];
  for (const x of fid.controls)
    if (x.mean_prefix != null && (x.kind === 'honest' || x.id === bar))
      list.push({
        kind: 'copy',
        v: x.mean_prefix,
        key: x.id,
        label: (
          <>
            {T(copyName(x.id).replace(/^t/, 'T'))}
            {x.id === bar ? (
              <>
                {', '}
                <Term word="bar">the bar</Term>
              </>
            ) : null}
          </>
        ),
      });
  if (f.green) list.push({ kind: 'need', v: f.green.value, label: 'Met needs', key: 'green' });
  if (f.upper) list.push({ kind: 'need', v: f.upper.value, label: 'Mostly met needs', key: 'upper' });
  if (me != null) list.push({ kind: 'me', v: me, label: T(s.name), key: 'me' });
  list.sort((a, b) => b.v - a.v);
  return (
    <figure className="prover-bars">
      <figcaption className="label">
        {T(`matched leading tokens, mean${row?.fidelity?.n ? `, n = ${count(row.fidelity.n)} prompts` : ''}`)}
      </figcaption>
      {list.map((r) => {
        const v = r.v / max;
        return (
          <div key={r.key} className={`prover-bar is-${r.kind}`}>
            <span className="prover-bar-l">{r.label}</span>
            <span className="prover-bar-v data">{sig(r.v)}</span>
            <Svg h={16} label={`${sig(r.v)} of ${max} tokens`}>
              {r.kind === 'need' ? (
                <>
                  <line className="prover-need" x1={pc(v)} x2={pc(v)} y1="0" y2="16" />
                  <line className="prover-need-l" x1="0" x2={pc(v)} y1="8" y2="8" />
                </>
              ) : (
                <rect
                  className={`prover-grow${r.kind === 'me' ? ' is-ink' : ''}`}
                  x="0"
                  y="3"
                  width={pc(v)}
                  height="10"
                />
              )}
            </Svg>
          </div>
        );
      })}
      <p className="prover-bars-ends data">
        <span>0</span>
        <span>{T(`${count(max)} tokens`)}</span>
      </p>
    </figure>
  );
}

function Row({ c, v, open }: { c: Ctx; v: CritView; open: string | null }) {
  const { s, row } = c;
  const { c: cr, g, x, slug, have, need, missing, counts, oneWho, ctx } = v;
  const isOpen = !!open && (open === slug || open.indexOf(`${slug}-`) === 0);
  const fillIn = (t: string | undefined): string | null => (t == null ? null : fill(t, ctx));
  const track = g ? (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: the old markup names the track so
    <div
      className="prover-track"
      aria-label={STEPS.map((st, i) => `${st[1]}: ${have > i ? 'reached' : `${need[i]?.length ?? 0} missing`}`).join(
        '. ',
      )}
    >
      {STEPS.map((st, i) => (
        <span key={st[0]} className={`prover-tk${have > i ? ' is-has' : ''}`}>
          <span className="label">{st[1]}</span>
          <span className="prover-tk-b">
            {Array.from({ length: have > i ? 0 : (need[i]?.length ?? 0) }, (_, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: one mark a missing item, all alike
              <i key={j} />
            ))}
          </span>
        </span>
      ))}
    </div>
  ) : null;
  const countsWords = T(counts.join(' · '));
  const countsLine = counts.length ? (
    <p className="prover-sub prover-counts" hidden={isOpen}>
      {x?.evidence ? (
        <A className="lnk" href={href(['p', s.id, 'criteria', `${slug}-evidence`])}>
          {countsWords}
        </A>
      ) : (
        countsWords
      )}
    </p>
  ) : null;
  let body = null;
  if (g) {
    const kv = x
      ? x.kv
          .map((q, i) => ({ q, i, v: fillIn(q.v) }))
          .filter((q) => q.v)
          .map(({ q, i, v: val }) => (
            <div key={`${i}:${q.k}`}>
              <dt className="label">{T(q.k)}</dt>
              <dd dangerouslySetInnerHTML={html(val, s.id)} />
            </div>
          ))
      : [];
    let k = 0;
    const steps = STEPS.map((st, i) => {
      const list = need[i] ?? [];
      return (
        <div key={st[0]} className={`prover-step${have > i ? ' is-has' : ''}`}>
          <p className="label">{st[1]}</p>
          <span className="prover-tk-b" />
          {have > i ? (
            <p className="prover-sub">reached</p>
          ) : list.length ? (
            <ol>
              {list.map((it, j) => {
                const t = x ? fillIn(x.steps[i]?.[j]) : null;
                k++;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the missing items keep their order
                  <li key={j}>
                    <b>{k}</b>
                    {t ? (
                      <span dangerouslySetInnerHTML={html(t, s.id)} />
                    ) : (
                      <span>
                        <span className="muted">no record on this board</span>
                      </span>
                    )}
                    {it.by && !oneWho ? <em className="tag">{T(it.by)}</em> : null}
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>
      );
    });
    const from = row?.record ? `${row.record}/glyph/${v.ci}` : null;
    body = (
      <div className="prover-crb" id={`prover-crb-${slug}`} hidden={!isOpen}>
        {kv.length ? <dl className="prover-kv">{kv}</dl> : null}
        <div className="prover-steps">{steps}</div>
        {oneWho ? (
          <p className="prover-who">
            <span className="label">Who can change it</span>
            {T(` ${oneWho}`)}
          </p>
        ) : null}
        {x?.extra ? <X h={x.extra} id={s.id} /> : null}
        {cr.id === 'faithful_model' ? <TokenBars c={c} g={g} /> : null}
        {x?.evidence ? (
          <Fold
            at={`criteria/${slug}-evidence`}
            summary={
              <>
                {T(x.evidence_label || 'Evidence')}
                {counts.length ? <span className="prover-sub">{countsWords}</span> : null}
              </>
            }
          >
            <X h={x.evidence} id={s.id} />
            <ReadFrom path={from} />
          </Fold>
        ) : null}
        {x?.why ? (
          <Fold at={`criteria/${slug}-why`} summary="Why this grade">
            <X h={x.why} id={s.id} />
            <ReadFrom path={from} />
          </Fold>
        ) : null}
      </div>
    );
  }
  return (
    <div className={`prover-cr${isOpen ? ' is-open' : ''}`} data-part={`criterion:${cr.id}`} data-crit={slug}>
      <div className="prover-cr-q">
        <p className="label">
          <Rule section="criteria" item={cr.id} label={`${cr.name}, the criterion in Rules`}>
            {cr.name}
          </Rule>
        </p>
        <h3 className="h3">{T(ask(cr))}</h3>
      </div>
      <div className="prover-cr-g">
        <Grade c={cr} mod="is-l" />
        {g?.reading ? (
          <A className="term prover-sub" href={ruleAddr('criteria', 'reading')}>
            our reading
          </A>
        ) : null}
      </div>
      <div className="prover-cr-m">
        {v.sentence ? <p className="prover-cr-s" dangerouslySetInnerHTML={html(v.sentence, s.id)} /> : null}
        {track}
      </div>
      {countsLine}
      {body ? (
        <button className="prover-cr-t" type="button" aria-expanded={isOpen} aria-controls={`prover-crb-${slug}`}>
          <span>{missing ? `${missing} missing for Met` : 'More'}</span>
          <i />
        </button>
      ) : null}
      {body}
    </div>
  );
}

/* open: the criterion opened (its slug, or the item that names it); scope: the fold of stated security is the
   section's own fold (Fold reads it) */
export function Criteria({ c, open }: { c: Ctx; open: string | null }) {
  const { s, row, vr, d } = c;
  const rows = s.criteria.map((cr, ci) => <Row key={cr.id} c={c} v={critView(c, cr, ci)} open={open} />);
  let foot = null;
  if (row && row.honest_accepted != null) {
    const asked = vr?.requests_per_session && row.sessions ? vr.requests_per_session * row.sessions.length : null;
    foot = (
      <div className="prover-cr-foot">
        <p className="prover-foot-line">
          <Term word="completeness">Completeness</Term>
          {T(`: ${count(row.honest_accepted)}${asked ? ` of ${count(asked)}` : ''} replies accepted, our `)}
          <A className="term" href={ruleAddr('checks', 'run')}>
            Run check
          </A>
        </p>
        {d?.criteria?.foot ? (
          <Fold at="criteria/scope" summary="Stated security, and which code it covers">
            <X h={d.criteria.foot.html} id={s.id} />
            <ReadFrom path={row.security?.source} />
          </Fold>
        ) : null}
      </div>
    );
  }
  return (
    <section className="prover-sec" data-sec="criteria" data-part="criteria">
      <SecHead c={c} k="criteria" name="Criteria" meta={<Scale />} />
      <div className="prover-crs">{rows}</div>
      {foot}
      {row ? null : <NoRecord what="quotes, reading notes or missing items" />}
    </section>
  );
}
