/* The head of a section, and the sections that are tables (js/prover.js): Statement, Checks, Sessions; then the foot of
   the page, the other provers on this model and the two ways out of a card. */
import { Fragment, type ReactNode } from 'react';
import { href, learn as learnAddr, rule as ruleAddr, slug } from '../../app/addr';
import { Card } from '../../card';
import { A } from '../../frame/link';
import { State } from '../../frame/pieces';
import { Fold, NoRecord, Out, ReadFrom, Rec, T, Term } from './bits';
import {
  CAUSE,
  type Ctx,
  cap,
  checkName,
  count,
  evName,
  LEARN,
  noteOf,
  num,
  plural,
  RULES,
  runDir,
  runName,
  sig,
  spell,
  TRIAL,
} from './model';

/* ---------------- the head of a section: its name, its rule and its step of Learn, what it covers ---------------- */
export function SecHead({ c, k, name, meta }: { c: Ctx; k: string; name: string; meta?: ReactNode }) {
  const [section = '', item] = RULES[k] ?? [];
  return (
    <>
      <header className="prover-sh">
        <h2 className="h2" id={`prover-h-${k}`} tabIndex={-1}>
          {name}
        </h2>
        <p className="prover-sh-to">
          <A className="lnk" href={ruleAddr(section, item)} aria-label={`Rules: ${name.toLowerCase()}`}>
            Rules
          </A>
          <A className="lnk" href={learnAddr(LEARN[k], c.s.id)} aria-label={`Learn: ${name.toLowerCase()}`}>
            Learn
          </A>
        </p>
      </header>
      {meta ? <div className="prover-meta">{meta}</div> : null}
    </>
  );
}

/* ---------------- statement: what the verifier is given and what an accept means, from the claim card ---------------- */
const NAMES: Readonly<Record<string, string>> = {
  commit_record: 'From our commit record',
  request: 'From the request',
  proof: 'From the proof',
  decoding: 'Decoding',
  unchecked: 'Not checked by any call',
  architecture: 'Architecture',
};
type Quote = { text: string; url: string };
function Src({ list, of }: { list: readonly Quote[]; of: string }) {
  if (!list.length) return null;
  if (list.length === 1)
    return (
      <Out href={list[0]?.url ?? ''} label={`source: ${of}`}>
        source
      </Out>
    );
  return (
    <>
      {'sources '}
      {list.map((q, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the sources keep their order
        <Fragment key={i}>
          {i ? ' ' : null}
          <Out href={q.url} label={`source ${i + 1}: ${of}`}>
            {String(i + 1)}
          </Out>
        </Fragment>
      ))}
    </>
  );
}
export function Statement({ c }: { c: Ctx }) {
  const { s, ip, row } = c;
  const st = row?.statement;
  if (!row || !st)
    return (
      <section className="prover-sec" data-sec="statement">
        <SecHead c={c} k="statement" name="Statement" />
        {s.security_words ? <p className="prover-prose">{T(s.security_words)}</p> : null}
        <NoRecord what="statement" />
      </section>
    );
  const said = (id: string): readonly Quote[] => (st.rows ?? []).find((r) => r.id === id)?.said ?? [];
  const ls = row.level_statement ?? {};
  const files = (n: number): string => plural(n, 'file');
  const dec = ip.request.decoding;
  const rows: [string, ReactNode, ReactNode][] = [
    [
      'Verifier',
      <code key="v">{st.program}</code>,
      st.card ? (
        <Rec path={st.card} key="r8">
          claim card
        </Rec>
      ) : null,
    ],
    [
      'An accept means',
      <Fragment key="f1">
        {T(`the committed model’s own ${dec} reply to the prompt `)}
        <span className="muted">
          {'('}
          {ls.reading ? (
            <>
              <A className="term" href={ruleAddr('criteria', 'reading')}>
                our reading
              </A>
              {': no single sentence states it'}
            </>
          ) : ls.stated ? (
            'stated'
          ) : (
            'not stated'
          )}
          {')'}
        </span>
      </Fragment>,
      <Src key="r1" list={ls.quotes ?? []} of="An accept means" />,
    ],
    [
      'From our commit record',
      T(`the commitment, ${files((st.verifier_files ?? []).length)}`),
      <Src key="r2" list={said('commit_record')} of="From our commit record" />,
    ],
    [
      'From the request',
      T(
        `the prompt (${count(st.prompt_tokens ?? 0)} token ids)${st.reply === 'record' ? `, our ${count(st.output_tokens ?? 0)}-token reply` : ''}`,
      ),
      <Src key="r3" list={said('request')} of="From the request" />,
    ],
    [
      'From the proof',
      <Fragment key="f2">
        {T(
          `${files(st.proof_files ?? 0)}${st.reply === 'proof' ? ', and the verifier reads the reply from them' : ''}`,
        )}
        {st.proof_caveat ? (
          <span className="prover-sub prover-cav">
            {T(`${st.proof_caveat.replace(/^b/, 'B')}. `)}
            <A className="lnk" href={href(['learn', 'read', 'statement'])}>
              The seams
            </A>
          </span>
        ) : null}
      </Fragment>,
      <Src key="r4" list={said('proof')} of="From the proof" />,
    ],
    ['Decoding', T(`${dec}, at every reply position`), <Src key="r5" list={said('decoding')} of="Decoding" />],
    [
      'Not checked by any call',
      said('unchecked').length ? (
        'listed by the publisher'
      ) : (
        <span className="muted" key="r9">
          not stated
        </span>
      ),
      <Src key="r6" list={said('unchecked')} of="Not checked by any call" />,
    ],
    [
      'Architecture',
      st.architecture_visible ? (
        T(`visible: ${st.architecture_visible}`)
      ) : (
        <span className="muted" key="r10">
          not stated
        </span>
      ),
      <Src key="r7" list={said('architecture')} of="Architecture" />,
    ],
  ];
  /* the claim card in full: the publisher's words behind each row, as the board holds them */
  const quotes = (st.rows ?? []).reduce((a, r) => a + (r.said ?? []).length, 0);
  const e = st.erratum;
  let qn = 0;
  return (
    <section className="prover-sec" data-sec="statement">
      <SecHead c={c} k="statement" name="Statement" />
      <table className="prover-table prover-st" aria-label="Statement, one row a part of what the verifier is given">
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <th className="label" scope="row">
                {r[0]}
              </th>
              <td className="prover-st-v">{r[1]}</td>
              <td className="prover-st-s">{r[2]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Fold at="statement/claim-card" summary={T(`Claim card in full (${plural(quotes, 'quote')})`)}>
        {e ? (
          <p className="prover-cn">
            {'Erratum: the card’s '}
            {e.fields.map((f, i) => (
              <Fragment key={f}>
                {i ? ' and ' : null}
                <code>{f}</code>
              </Fragment>
            ))}
            {T(` describe ${e.says}. For this request: `)}
            <Out href={e.level_1.url} cls="ext prover-qt">{`“${e.level_1.quote}”`}</Out>
          </p>
        ) : null}
        <dl className="prover-said">
          {(st.rows ?? []).map((r) => (
            <div key={r.id}>
              <dt className="label">{NAMES[r.id] ?? r.id}</dt>
              <dd>
                {(r.said ?? []).length ? (
                  (r.said ?? []).map((q) => {
                    qn++;
                    return (
                      <p key={qn}>
                        {T(`${q.text} `)}
                        <Out href={q.url} label={`source of quote ${qn}`}>
                          source
                        </Out>
                      </p>
                    );
                  })
                ) : (
                  <span className="muted">not stated</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <ReadFrom path={st.card} />
      </Fold>
    </section>
  );
}

/* ---------------- checks ---------------- */
export function Checks({ c }: { c: Ctx }) {
  const { s, row, d } = c;
  const vc = (id: string) => row?.checks?.find((x) => x.id === id) ?? null;
  /* a check's note names runs and controls: it stands in the fold, beside the records it speaks of. Without a record
     to fold, it stays in the row. */
  const anyCause = s.checks.some((x) => x.cause || (!row && x.note));
  const rows = s.checks.map((x) => {
    const v = vc(x.id);
    const ev = v?.evidence?.[0];
    return (
      <tr key={x.id} data-part={`check:${x.id}`}>
        <th scope="row">
          <A className="h3 lnk" href={ruleAddr('checks', x.id)}>
            {T(checkName(x))}
          </A>
        </th>
        <td className="prover-ck-s">
          <State c={x} />
        </td>
        {anyCause ? (
          <td className="prover-ck-c">
            {x.cause ? (
              <A className="term" href={ruleAddr('checks', `cause-${slug(x.cause)}`)}>
                {T(CAUSE[x.cause] ?? x.cause)}
              </A>
            ) : null}
            {!row && x.note ? <span className="prover-sub">{T(noteOf(x.note))}</span> : null}
          </td>
        ) : null}
        {row ? (
          <td className="prover-ck-r" data-l="Record">
            {ev ? (
              <Rec path={ev} label={`${evName(ev)}, ${checkName(x)}`}>
                {evName(ev)}
              </Rec>
            ) : (
              <span className="muted">none</span>
            )}
          </td>
        ) : null}
      </tr>
    );
  });
  /* every record and trial: one link a file, what ran, and the trials kept outside the counted suite */
  let records = 0;
  let down: ReactNode = null;
  if (row) {
    const items = s.checks.map((x) => {
      const v = vc(x.id);
      const files: { file: string; path: string; n: number }[] = [];
      for (const p of v?.evidence ?? []) {
        const file = String(p).split('#')[0] ?? '';
        const f = files.find((y) => y.file === file);
        if (f) f.n++;
        else files.push({ file, path: p, n: 1 });
      }
      records += files.length;
      const ran = (v?.trials ?? [])
        .map((t) => {
          const w = TRIAL[t.control + (t.position ? `:${t.position}` : '')];
          return w
            ? `${w}: ${plural(t.trials, 'trial')}, ${t.inputs === 1 ? 'the same input each time' : 'a new input each time'}, ${t.no_proof ? `and in ${count(t.no_proof)} the prover stopped without producing a proof` : `${count(t.refused ?? 0)} rejected by the verifier`}`
            : null;
        })
        .filter((t): t is string => t != null);
      const notes = x.note ? noteOf(x.note).split('; ') : [];
      const kept = (row.trials_kept ?? [])
        .filter((t) => t.place === x.id)
        .map((t) => {
          const w = d?.checks?.kept[t.id];
          return (
            <p key={t.id}>
              <span className="label">Outside the counted suite</span>
              {T(
                ` The verifier accepted ${count(t.accepted)} of ${plural(t.honest, 'honest proof')}${t.counted && t.counted !== t.honest ? ` (${count(t.counted)} from counted sessions)` : ''}.${w ? ` ${w.what}: ${count(t.changed_rejected)} of ${count(t.changed)} refused.${w.note ? ` ${w.note}` : ''}` : ` ${count(t.changed_rejected)} of ${count(t.changed)} changed inputs refused.`} `,
              )}
              <Rec path={t.record} label={`trial record: ${w ? w.what : t.id}`}>
                trial record
              </Rec>
            </p>
          );
        });
      return (
        <div key={x.id}>
          <dt className="label">{T(checkName(x))}</dt>
          <dd>
            {notes.map((t, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a note keep their order
              <p key={i}>{T(spell(t))}</p>
            ))}
            {ran.length ? (
              <p>
                <span className="label">What ran</span>
                {T(` ${ran.map(cap).join('. ')}.`)}
              </p>
            ) : null}
            {kept}
            {files.length ? (
              <p className="prover-evs">
                {files.map((f) => {
                  const dir = runDir(f.file);
                  return (
                    <Rec
                      key={f.file}
                      path={f.n > 1 ? f.file : f.path}
                      label={`${checkName(x)}: ${dir ? `${runName(dir)}, ` : ''}${evName(f.file)}`}
                    >
                      {`${dir ? `${runName(dir)}: ` : ''}${f.n > 1 ? plural(f.n, 'control') : /controls\.json/.test(f.file) ? '1 control' : evName(f.file)}`}
                    </Rec>
                  );
                })}
              </p>
            ) : notes.length ? null : (
              <span className="muted">none</span>
            )}
          </dd>
        </div>
      );
    });
    down = (
      <>
        <dl className="prover-said">{items}</dl>
        <ReadFrom path={row.record} />
      </>
    );
  }
  return (
    <section className="prover-sec" data-sec="checks" data-part="checks">
      <SecHead c={c} k="checks" name="Checks" />
      <table className="prover-table prover-ck" aria-label="Checks, one row a check">
        <thead>
          <tr>
            <th className="label">Check</th>
            <th className="label">State</th>
            {anyCause ? <th className="label">Cause</th> : null}
            {row ? <th className="label">Record</th> : null}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
      {row ? (
        <Fold at="checks/records" summary={T(`Every record and trial (${plural(records, 'record')})`)}>
          {down}
        </Fold>
      ) : (
        <NoRecord what="record or trial" />
      )}
    </section>
  );
}

/* ---------------- sessions ---------------- */
export function Sessions({ c }: { c: Ctx }) {
  const { s, row, view } = c;
  const list = s.sessions;
  if (!list.length)
    return (
      <section className="prover-sec" data-sec="sessions">
        <SecHead c={c} k="sessions" name="Sessions" />
        <NoRecord what="session" />
      </section>
    );
  const hasSession = list.some((x) => x.session_gpu_s_per_reply != null);
  const vs = row?.sessions ?? [];
  type Col = readonly [string, (x: (typeof list)[number], i: number) => string | null, string];
  const cols: Col[] = [
    [
      'One more proved reply',
      (x) => (x.further_reply_gpu_s == null ? '' : sig(x.further_reply_gpu_s)),
      'further reply',
    ],
    ['Writing', (x) => (x.generation_gpu_s == null ? '' : sig(x.generation_gpu_s)), 'generation'],
  ];
  if (hasSession)
    cols.push([
      'Whole session',
      (x) => (x.session_gpu_s_per_reply == null ? null : sig(x.session_gpu_s_per_reply)),
      'whole session',
    ]);
  if (vs.length)
    cols.push([
      'Steady state',
      (_x, i) => {
        const v = vs[i];
        return v?.steady && v.m != null ? sig(v.m) : null;
      },
      'steady state',
    ]);
  const first = list[0];
  const groups = first?.proof_groups ? `${plural(first.proof_groups.length, 'release group')} in each session` : '';
  const setups = s.once.setups;
  const base = row ? `results/${view.release?.id}/${s.id}/` : null;
  /* a figure the board does not hold for a slot is "none" in its cell; why is said once, under the table */
  const why: Record<string, (number | null | undefined)[]> = {};
  for (const v of vs)
    if (!(v.steady && v.m != null)) {
      const k = v.cause || 'not recorded';
      const list = why[k] ?? [];
      list.push(v.slot);
      why[k] = list;
    }
  const whyLine = Object.keys(why)
    .map((k) => {
      const sl = why[k] ?? [];
      return `Steady state: none for ${sl.length === 1 ? 'slot' : 'slots'} ${sl.length > 1 ? `${sl.slice(0, -1).join(', ')} and ${sl[sl.length - 1]}` : sl[0]}, ${k}`;
    })
    .join(' · ');
  const KEPT = ['incomplete', 'replaced', 'ineligible'] as const;
  const kept = row ? KEPT.map((k) => `${(row[k] ?? []).length} ${k}`).join(' · ') : '';
  const extra = row
    ? KEPT.flatMap((k) =>
        (row[k] ?? []).map((x, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the runs not counted keep their order
          <li key={`${k}${i}`}>
            <span className="label">{k}</span>
            {T(` ${x.run_id || x.id || ''} `)}
            <span className="prover-sub">{T(x.cause || x.reason || '')}</span>
          </li>
        )),
      )
    : [];
  return (
    <section className="prover-sec" data-sec="sessions">
      <SecHead
        c={c}
        k="sessions"
        name="Sessions"
        meta={
          <p className="prover-line">
            {T(`${count(list.length)} counted`)}
            {setups.length ? (
              <>
                {T(
                  ` · ${setups.length === 1 ? 'one setup run' : `${count(setups.length)} setup runs`}, loaded by each `,
                )}
                {setups.map((u, i) => (
                  <Fragment key={u.setup_id}>
                    {i ? ', ' : null}
                    <Rec path={u.record}>
                      <b className="data">{num(u.gpu_seconds, 'gpuh')}</b> GPU-h
                    </Rec>
                  </Fragment>
                ))}
              </>
            ) : null}
          </p>
        }
      />
      <div className="prover-scroll scroll">
        <table className="prover-table prover-ses prover-stack" aria-label="Sessions, one row a session">
          <colgroup>
            <col className="prover-c-slot" />
            <col />
            <col className="prover-c-n" />
            {cols.map((x) => (
              <col key={x[0]} className="prover-c-n" />
            ))}
          </colgroup>
          <thead>
            <tr className="prover-ses-g">
              <th colSpan={2} />
              <th className="label n">GPU-h</th>
              <th className="label n" colSpan={cols.length}>
                <span>GPU-s/reply</span>
              </th>
            </tr>
            <tr>
              <th className="label">Slot</th>
              <th className="label">Run</th>
              <th className="label n">
                <Term word="one-time work" label="One-time work, in the glossary">
                  One-time work
                </Term>
              </th>
              {cols.map((x) => (
                <th key={x[0]} className="label n">
                  <Term word={x[2]}>{x[0]}</Term>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((x, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: one row a session, in the board's order
              <tr key={i}>
                <td className="data" data-l="Slot">
                  {x.slot}
                </td>
                <td className="prover-run" data-l="Run">
                  {base ? (
                    <>
                      <Rec path={`${base}${x.run_id}/run.json`} label={`record of run ${runName(String(x.run_id))}`}>
                        {runName(String(x.run_id))}
                      </Rec>
                      <Rec
                        path={`${base}${x.run_id}/manifest.json`}
                        label={`manifest of run ${runName(String(x.run_id))}`}
                      >
                        manifest
                      </Rec>
                      <Rec
                        path={`${base}${x.run_id}/logs/harness.jsonl`}
                        label={`log of run ${runName(String(x.run_id))}`}
                      >
                        log
                      </Rec>
                    </>
                  ) : (
                    T(runName(String(x.run_id)))
                  )}
                </td>
                <td className="n data" data-l="One-time work" data-u="GPU-h">
                  {x.one_time_gpu_s == null ? '' : num(x.one_time_gpu_s, 'gpuh')}
                </td>
                {cols.map((col) => {
                  const v = col[1](x, i);
                  return (
                    <td key={col[0]} className="n data" data-l={col[0]} data-u={v == null ? undefined : 'GPU-s/reply'}>
                      {v == null ? <span className="muted">none</span> : v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {groups ? <p className="prover-sub prover-foot-note">{T(groups)}</p> : null}
      {whyLine ? <p className="prover-sub prover-foot-note">{T(whyLine)}</p> : null}
      {kept ? (
        <>
          <p className="prover-sub prover-foot-note">{T(`not counted: ${kept}`)}</p>
          {extra.length ? <ul className="prover-kept">{extra}</ul> : null}
        </>
      ) : null}
    </section>
  );
}

/* ---------------- the foot: the other provers on this model, as small cards; then the two ways out of a card ---------------- */
export function Others({ c, open }: { c: Ctx; open: (id: string, el: HTMLElement) => void }) {
  const { s, b } = c;
  const list = s.rungRef.systems.filter((x) => x.id !== s.id);
  const show = list.slice(0, 6);
  return (
    <>
      {list.length ? (
        <footer className="prover-others">
          <p className="label">{T(`Also on ${s.rungRef.model}`)}</p>
          <div className="prover-minis" data-minis={show.map((x) => x.id).join(',')}>
            {show.map((x) => {
              const o = b.system(x.id);
              return o ? (
                <Card key={o.id} kind="prover" data={o} size="mini" onClick={(e) => open(o.id, e.currentTarget)} />
              ) : null;
            })}
          </div>
          {list.length > show.length ? (
            <A className="lnk" href={href('')}>
              {T(`and ${list.length - show.length} more`)}
            </A>
          ) : null}
        </footer>
      ) : null}
      <p className="prover-ends">
        <A className="lnk" href={href(['about', 'changes-and-corrections'])}>
          Contest this card
        </A>
        <A className="lnk" href={ruleAddr('compare', 'getting-a-row')}>
          Getting a card
        </A>
      </p>
    </>
  );
}
