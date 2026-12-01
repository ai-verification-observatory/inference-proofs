/* Fidelity (fidelity() of js/prover.js): the share of same tokens, this prover among the copies; four cells (the proved
   copy, against the proofs, the Fidelity check, KL to the original weights); and one fold down, the copies, the tests
   and the sources. */
import { Fragment, type ReactNode } from 'react';
import { term as termAddr } from '../../app/addr';
import { A } from '../../frame/link';
import { Mark } from '../../frame/pieces';
import { pct as pctFig } from '../../lib/format';
import { F, Fold, Kv, Out, ReadFrom, Rec, Rule, Svg, T, Term } from './bits';
import { MarkSq } from './Cost';
import {
  type Ctx,
  copyCode,
  copyName,
  copyTerm,
  count,
  type PWords,
  pc,
  plain,
  plural,
  pWords,
  short,
  sig,
  stateOf,
  vfig,
} from './model';
import { SecHead } from './parts';

/* a p-value joined to the words before and after it */
function P({ before, p, after = '' }: { before: string; p: PWords | null; after?: string }) {
  if (!p) return <>{T(before + after)}</>;
  return (
    <>
      {T(before + p.head)}
      {p.sup ? <sup>{p.sup}</sup> : null}
      {p.tail || after ? T(p.tail + after) : null}
    </>
  );
}
/* a copy's code, after its name */
function Code({ id }: { id: string }) {
  const code = copyCode(id);
  return code ? (
    <>
      {' '}
      <span className="muted">{`(${code})`}</span>
    </>
  ) : null;
}

type Kl = { value?: number | null | undefined } | null | undefined;
const KlCell = ({ k }: { k: Kl }) =>
  k && k.value != null ? <b className="data">{sig(k.value)}</b> : <span className="muted">not measured</span>;
const klUnit = (k: Kl): string | undefined => (k && k.value != null ? 'nats/token' : undefined);

function CopiesFold({ c }: { c: Ctx }) {
  const { s, ip, row, vr, view } = c;
  if (!row || !vr) return null;
  const TF = vr.teacher_forced;
  const Fd = vr.fidelity ?? {};
  const controls = Fd.controls ?? [];
  const me = TF?.rows?.[s.id] ?? null;
  const pr = row.precision;
  const pos = TF?.positions || ip.request.output_tokens;
  const bar = Fd.bar?.control;
  const o = vr.original;
  const R = view.constants?.fidelity_resamples;
  const prefix = (id: string): number | null => controls.find((x) => x.id === id)?.mean_prefix ?? null;
  const fixed = (id: string): Kl => {
    const k = controls.find((x) => x.id === id)?.kl;
    return k && k.value != null ? k : null;
  };
  const anyFixed = controls.some((x) => x.kl && x.kl.value != null && /^q\d/.test(x.id));
  const nf = (t: string): string => t.replace(/_/g, '-').replace(/^./, (x) => x.toUpperCase());
  const proved = pr ? (
    <>
      <Rec path={pr.record}>{pr.proved}</Rec>
      {T(
        ` (${pr.proved_words}), ${plain(pr.bits)} bits per weight${pr.bits_covers === 'part' ? ' for part of the weights' : ''}, `,
      )}
      <Out href={pr.bits_source}>
        {pr.bits_basis === 'computed' ? 'computed from its files' : 'as the publisher states it'}
      </Out>
      {'.'}
      {pr.number_format ? (
        <>
          {T(
            ` ${nf(pr.number_format.weights.value)} weights, ${pr.number_format.activations.value.replace(/_/g, '-')} activations, as the publisher states: `,
          )}
          {[
            ...new Map(
              pr.number_format.weights.quotes.concat(pr.number_format.activations.quotes).map((q) => [q.url, q]),
            ).values(),
          ].map((q, i) => (
            <Fragment key={q.url}>
              {i ? ' ' : null}
              <Out href={q.url} cls="ext prover-qt">{`“${q.text}”`}</Out>
            </Fragment>
          ))}
        </>
      ) : null}
    </>
  ) : null;
  const agree = (x: { percent?: number | null | undefined; median?: number | null | undefined }) =>
    x.percent == null ? (
      <span className="muted">none</span>
    ) : (
      <>
        <span className="prover-nw">
          <b className="data">{sig(x.percent)}</b> <span className="muted">%</span>
        </span>
        {x.median != null ? (
          <span className="prover-sub prover-nw">{T(`median ${sig((x.median / pos) * 100)} %`)}</span>
        ) : null}
      </>
    );
  const list: { v: number; node: ReactNode }[] = (TF?.controls ?? [])
    .filter((x) => /^q\d/.test(x.id) && x.percent != null)
    .map((x) => {
      const pf = prefix(x.id);
      return {
        v: x.percent ?? 0,
        node: (
          <tr key={x.id} className={x.id === bar ? 'is-bar' : undefined}>
            <th scope="row">
              <A className="term prover-nw" href={termAddr(copyTerm(x.id))}>
                {T(copyName(x.id))}
              </A>
              <Code id={x.id} />
            </th>
            <td data-l="Kind">
              <Term word="honest and damaged copies">{x.kind}</Term>
              {x.id === bar ? ', the bar' : null}
            </td>
            <td data-l="Top-token agreement">{agree(x)}</td>
            <td className="n" data-l="Matched leading tokens" data-u={pf != null ? 'tokens' : undefined}>
              {pf != null ? <b className="data">{sig(pf)}</b> : null}
            </td>
            <td className="n" data-l="KL divergence" data-u={klUnit(x.kl)}>
              <KlCell k={x.kl} />
            </td>
            {anyFixed ? (
              <td className="n" data-l="KL on fixed texts" data-u={klUnit(fixed(x.id))}>
                <KlCell k={fixed(x.id)} />
              </td>
            ) : null}
          </tr>
        ),
      };
    });
  if (me && TF) {
    const rf = row.fidelity ?? {};
    const kl = rf.kl;
    const fx: Kl =
      kl != null ? (typeof kl === 'number' ? { value: kl } : kl.value != null ? kl : { value: null }) : null;
    const pi = me.percent_interval;
    const notes: [string, ReactNode][] = [];
    if (pi)
      notes.push([
        'Top-token agreement',
        T(
          ` ${TF.alpha != null ? `${plain((1 - TF.alpha) * 100)} % ` : ''}interval ${sig(pi[0] ?? 0)} to ${sig(pi[1] ?? 0)} %`,
        ),
      ]);
    if (rf.mean_prefix != null)
      notes.push([
        'Matched leading tokens',
        <P
          key="p"
          before={` n = ${count(rf.n ?? 0)} replies · above the bar: `}
          p={pWords(rf.p_above_bar, (me.tests ?? [])[0], R)}
        />,
      ]);
    if (!fx && rf.kl_note)
      notes.push([anyFixed ? 'KL on fixed texts' : 'KL to the original weights', T(` ${rf.kl_note}`)]);
    list.push({
      v: me.percent,
      node: (
        <Fragment key="me">
          <tr className="is-me">
            <th scope="row">{T(s.name)}</th>
            <td data-l="Kind">this prover</td>
            <td data-l="Top-token agreement">{agree(me)}</td>
            <td className="n" data-l="Matched leading tokens" data-u={rf.mean_prefix != null ? 'tokens' : undefined}>
              {rf.mean_prefix != null ? <b className="data">{sig(rf.mean_prefix)}</b> : null}
            </td>
            <td className="n" data-l="KL divergence" data-u={klUnit(me.kl)}>
              <KlCell k={me.kl} />
            </td>
            {anyFixed ? (
              <td className="n" data-l="KL on fixed texts" data-u={klUnit(fx)}>
                <KlCell k={fx} />
              </td>
            ) : null}
          </tr>
          <tr className="is-me is-note">
            <td colSpan={anyFixed ? 6 : 5}>
              {notes.map((x) => (
                <p key={x[0]}>
                  <span className="label">{x[0]}</span>
                  {x[1]}
                </p>
              ))}
              <p>{T(`${s.name}’s top-token agreement and KL divergence: ${me.label}. What ran: ${me.computed_by}.`)}</p>
              {me.run ? <Rec path={me.run}>{String(me.run).split('/').pop()}</Rec> : null}
            </td>
          </tr>
        </Fragment>
      ),
    });
  }
  list.sort((a, b) => b.v - a.v);
  const table = list.length ? (
    <div className="prover-scroll scroll">
      <table
        className={`prover-table prover-cps prover-stack${anyFixed ? ' is-six' : ''}`}
        aria-label="The copies and this prover, one row each"
      >
        <colgroup>
          <col className="prover-c-copy" />
          <col className="prover-c-kind" />
          <col className="prover-c-tta" />
          <col className="prover-c-mlt" />
          <col className="prover-c-kl" />
          {anyFixed ? <col className="prover-c-kl" /> : null}
        </colgroup>
        <thead>
          <tr>
            <th className="label">Replies</th>
            <th className="label">Kind</th>
            <th className="label">Top-token agreement</th>
            <th className="label n">
              Matched leading tokens<span>tokens</span>
            </th>
            <th className="label n">
              KL divergence<span>nats/token</span>
            </th>
            {anyFixed ? (
              <th className="label n">
                KL on fixed texts<span>nats/token</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>{list.map((x) => x.node)}</tbody>
      </table>
    </div>
  ) : null;
  const refMean = TF?.reference_pass?.mean;
  const ref =
    refMean != null
      ? ` When fed its own reply, the original engine repeats its own token at ${sig((refMean / pos) * 100)} % of positions, setting the reference ceiling.`
      : '';
  const original = o ? (
    <>
      <Out href={`https://huggingface.co/${o.repo}/tree/${o.revision}`}>{o.repo}</Out>
      {T(
        ` at ${short(o.revision)}${/16$/.test(o.dtype || '') ? ' (16-bit)' : ''}.${o.publisher_repo && o.publisher_repo.split('/')[0] !== o.repo.split('/')[0] ? ` A Hugging Face Hub mirror, not ${vr.publisher}’s own repository.` : ''}${ref}`,
      )}
    </>
  ) : null;
  const ENG: Readonly<Record<string, string>> = { vllm: 'vLLM', 'llama.cpp': 'llama.cpp' };
  const runs = Fd.runs ?? [];
  const engines = runs
    .map(
      (u) =>
        `${u.part ? 'the quantized controls' : `the original model${runs.length > 1 ? ' and co-run controls' : ' and the controls'}`} in ${ENG[u.engine] || u.engine}${(u.slots ?? 0) > 1 ? ` (${u.slots} requests at a time)` : u.engine === 'llama.cpp' ? ' (one request at a time)' : ', all prompts in one batch'}`,
    )
    .join('; ');
  const K = view.corpus;
  const prompts = K
    ? `${count(ip.request.prompt_tokens)}-token excerpts from ${plural(K.texts, 'text')} hosted on ${(K.hosts ?? []).join(', ')} (${(K.licences ?? []).join(', ')}), with no chat template`
    : '';
  /* the tests come in pairs: this prover above a copy, and below it */
  const tests = me?.tests ?? [];
  type T1 = (typeof tests)[number];
  const pairs: { id: string; above?: T1; below?: T1 }[] = [];
  for (const t of tests) {
    const other = t.a === s.id ? t.b : t.a;
    let p = pairs.find((x) => x.id === other);
    if (!p) {
      p = { id: other };
      pairs.push(p);
    }
    if (t.a === s.id) p.above = t;
    else p.below = t;
  }
  return (
    <>
      <dl className="prover-said is-flat">
        <Kv k="Proved copy">{proved}</Kv>
      </dl>
      {table}
      <dl className="prover-said is-flat">
        <Kv k="Original">{original}</Kv>
        <Kv k="Engines">{engines ? T(engines.replace(/^t/, 'T')) : null}</Kv>
        <Kv k="Prompts">{prompts ? T(prompts) : null}</Kv>
      </dl>
      {tests.length ? (
        <>
          <h3 className="d prover-h4">
            {T(`${plural(tests.length, 'test')} on top-token agreement (diagnostic only; sets no state)`)}
          </h3>
          <dl className="prover-said is-flat">
            {pairs.map((p) => {
              const ab = p.above ? pWords(p.above.p, p.above, R) : null;
              const be = p.below ? pWords(p.below.p, p.below, R) : null;
              return (
                <Kv
                  key={p.id}
                  k={
                    <>
                      {T(copyName(p.id))}
                      <Code id={p.id} />
                    </>
                  }
                >
                  {p.above || p.below ? (
                    <>
                      {p.above ? <P before={`${s.name} above it: `} p={ab} after={p.below ? ' · ' : ''} /> : null}
                      {p.below ? <P before="below it: " p={be} /> : null}
                    </>
                  ) : null}
                </Kv>
              );
            })}
          </dl>
        </>
      ) : null}
      <ReadFrom path={TF?.record} />
    </>
  );
}

export function Fidelity({ c }: { c: Ctx }) {
  const { s, d, row, vr } = c;
  const r = s.rungRef;
  const f = s.fidelity;
  const TF = vr?.teacher_forced;
  const me = (row && TF?.rows?.[s.id]) ?? null;
  /* the share of same tokens as the card prints it: one decimal (the fold's table keeps the stored digits) */
  const pct = (v: number): string => pctFig(v).replace(/\s*%$/, '');
  type Pt = { name: string; v: number; id?: string; me?: boolean };
  const copies: Pt[] = r.fidelity_copies.flatMap((x) => {
    const m = /^q(\d+)_/.exec(x.id);
    return m && x.percent != null ? [{ name: `${m[1]}-bit copy`, v: x.percent, id: x.id }] : [];
  });
  const rows = copies
    .concat(f.percent != null ? [{ name: s.name, v: f.percent, me: true }] : [])
    .sort((a, b) => b.v - a.v);
  const nilRow = (sub: ReactNode) => (
    <div className="prover-fid is-me" data-part="fidelity">
      <p className="d">{T(s.name)}</p>
      <p className="prover-fid-v">
        <span className="fig is-nil">
          <b>not measured</b>
        </span>
      </p>
      {sub}
    </div>
  );
  let plot: ReactNode;
  if (rows.length) {
    const lo = Math.floor(Math.min(...rows.map((x) => x.v)) / 10) * 10;
    const at = (v: number): number => (v - lo) / (100 - lo);
    const ticks: number[] = [];
    for (let t = lo; t <= 100; t += 10) ticks.push(t);
    const g = (h: number) =>
      ticks.map((t) => <line key={t} className="prover-grid-l" x1={pc(at(t))} x2={pc(at(t))} y1="0" y2={h} />);
    plot = (
      <>
        <div className="prover-fid is-axis">
          <span />
          <span />
          <Svg h={26} label="top-token agreement, percent" cls="is-axis">
            {ticks.map((t, i) => (
              <Fragment key={t}>
                <text
                  className="prover-tick"
                  x={pc(at(t))}
                  y="12"
                  textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}
                >
                  {T(`${t} %`)}
                </text>
                <line className="prover-tick-l" x1={pc(at(t))} x2={pc(at(t))} y1="19" y2="26" />
              </Fragment>
            ))}
          </Svg>
        </div>
        {rows.map((x) => (
          <div
            key={x.id ?? 'me'}
            className={`prover-fid${x.me ? ' is-me' : ''}`}
            data-part={x.me ? 'fidelity' : undefined}
          >
            <p className={x.me ? 'd' : 'prover-fid-n'}>
              {x.me ? (
                T(x.name)
              ) : (
                <A className="term" href={termAddr(copyTerm(x.id ?? ''))}>
                  {T(x.name)}
                </A>
              )}
            </p>
            <p className="prover-fid-v">
              <F n={pct(x.v)} u="%" cls={x.me ? 'is-m' : ''} />
            </p>
            <Svg h={36} label={`${x.name}: ${pct(x.v)} % top-token agreement`}>
              {g(36)}
              <line className="prover-dots" x1="0" x2="100%" y1="18" y2="18" />
              <MarkSq x={at(x.v)} y={18} solid={!!x.me} size={x.me ? 13 : 11} />
            </Svg>
          </div>
        ))}
        {f.percent == null ? nilRow(<span />) : null}
      </>
    );
  } else plot = nilRow(<span className="prover-sub">no fidelity run stored for this model</span>);
  const iv = f.interval;
  const cap = (
    <p className="prover-cap">
      <span className="label">
        <Rule section="figures" item="fidelity-figure">
          Same tokens
        </Rule>
        {T(`: top-token agreement${f.n ? ', ' : ''}`)}
        {f.n ? (
          <>
            <span className="u">n</span>
            {T(` = ${count(f.n)} prompts`)}
          </>
        ) : null}
      </span>
      {iv ? (
        <span className="label">
          {T(
            `${TF?.alpha != null ? `${plain((1 - TF.alpha) * 100)} % ` : ''}interval ${pct(iv[0] ?? 0)} to ${pct(iv[1] ?? 0)} %`,
          )}
        </span>
      ) : null}
    </p>
  );
  const note = (k: string): string => d?.fidelity?.tiles.find((x) => x.k === k)?.notes.join(' ') ?? '';
  const ck = s.checks.find((x) => x.id === 'fidelity');
  const st = stateOf(ck?.state);
  const pr = row?.precision;
  const pt = me?.proved_tokens;
  const barId = vr?.fidelity?.bar?.control;
  const bar = barId ? ((vr?.fidelity?.controls ?? []).find((x) => x.id === barId)?.mean_prefix ?? null) : null;
  const fmtWords = pr?.number_format
    ? `${plain(pr.bits)}-bit ${pr.number_format.weights.value.replace(/_/g, '-')} weights, ${pr.number_format.activations.value.replace(/_/g, '-')} activations${pr.bits_covers === 'part' ? ', for part of the weights' : ''}`
    : `${plain(s.proved_copy.bits ?? 0)} bits per weight, ${s.proved_copy.words}`;
  const kl = row?.fidelity ? row.fidelity.kl : null;
  const klv = kl != null ? vfig(typeof kl === 'object' ? kl : { value: kl, unit: 'nat/token' }) : null;
  /* four cells on shared rows: a name on two lines moves every value together */
  const four = (label: ReactNode, body: ReactNode, part?: string) => (
    <div className="prover-cell" data-part={part}>
      <p className="label">{label}</p>
      <div className="prover-cell-b">{body}</div>
    </div>
  );
  const mlt = f.matched_leading_tokens;
  return (
    <section className="prover-sec" data-sec="fidelity">
      <SecHead c={c} k="fidelity" name="Fidelity" />
      <div className="prover-block prover-fids">
        {cap}
        {plot}
      </div>
      <div className="prover-block prover-four">
        {four(<Term word="proved">Proved copy</Term>, <p className="prover-lead">{T(fmtWords)}</p>)}
        {four(
          <Rule section="figures" item="fidelity-figure">
            Against the proofs
          </Rule>,
          pt ? (
            <>
              <p className="prover-lead">{T(`${count(pt.agreeing)} of ${count(pt.positions)} positions`)}</p>
              <p className="prover-sub">
                {T(`${count(pt.split_agreeing)} of ${count(pt.split_positions)} where the two replies diverge`)}
              </p>
              {pt.agreeing === pt.positions && note('Against the proofs') ? (
                <p className="prover-note">{T(note('Against the proofs'))}</p>
              ) : null}
            </>
          ) : (
            <p className="prover-lead">no record on this board</p>
          ),
        )}
        {four(
          <Rule section="checks" item="fidelity">
            Fidelity check
          </Rule>,
          <>
            <p className="prover-lead">
              <Mark word={st[0]} ink={`is-${st[1]}`} />
            </p>
            <dl className="prover-usd is-ends">
              <div>
                <dt>{T(s.name)}</dt>
                <dd>
                  {mlt == null ? (
                    <span className="muted">not measured</span>
                  ) : (
                    <>
                      <b className="data">{sig(mlt)}</b> <span className="muted">tokens</span>
                    </>
                  )}
                </dd>
              </div>
              {bar != null ? (
                <div>
                  <dt>pass bar</dt>
                  <dd>
                    <b className="data">{sig(bar)}</b> <span className="muted">tokens</span>
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="prover-note">matched leading tokens, mean</p>
          </>,
          'check:fidelity',
        )}
        {four(
          <Rule section="figures" item="kl">
            KL to the original weights
          </Rule>,
          klv ? (
            <>
              <p className="prover-lead">
                <span className="prover-nw">
                  <b className="data">{klv.num}</b> <span className="muted">{klv.unit}</span>
                </span>
              </p>
              {klv.n ? <p className="prover-sub">{T(`n = ${klv.n}`)}</p> : null}
            </>
          ) : (
            <p className="prover-lead">not measured</p>
          ),
        )}
      </div>
      {row && vr ? (
        <Fold at="fidelity/copies" summary={T(d?.fidelity?.summary || 'The copies, the tests and the sources')}>
          <CopiesFold c={c} />
        </Fold>
      ) : null}
    </section>
  );
}
