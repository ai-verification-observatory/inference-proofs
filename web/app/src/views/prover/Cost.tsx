// biome-ignore-all lint/security/noDangerouslySetInnerHtml: the site's own words (prover.json), drawn as prover.js drew them
/* Cost (cost() of js/prover.js): one-time work and one more proved reply; GPU time to scale, one reply enlarged in its
   parts; proving vs serving, reading and writing; tokens per second; time to check, proof size, in USD; and one fold
   down, how the figures were taken. Also the drawings' pieces Fidelity shares (a grid, an axis, a square mark). */
import { Fragment, type ReactNode } from 'react';
import type { Figure } from '../../data/ip';
import { F, FigOf, Fold, html, Kv, Out, own, Rec, Rule, Svg, T, Term } from './bits';
import {
  type Ctx,
  count,
  esc,
  fill,
  gpuOf,
  type Kind,
  type LogScale,
  logScale,
  nilWord,
  num,
  pc,
  plain,
  plural,
  runName,
  short,
  sig,
  span,
  type VFigIn,
  VUNIT,
  val,
  vfig,
} from './model';
import { SecHead } from './parts';

/* ---------------- the drawings' pieces ---------------- */
export function Grid({ sc, h }: { sc: LogScale; h: number }) {
  return (
    <>
      {sc.ticks.map((e) => {
        const x = (e - (sc.ticks[0] ?? 0)) / (sc.ticks.length - 1);
        return <line key={e} className="prover-grid-l" x1={pc(x)} x2={pc(x)} y1="0" y2={h} />;
      })}
    </>
  );
}
export function Axis({ sc, words }: { sc: LogScale; words: string }) {
  const n = sc.ticks.length - 1;
  /* with many decades every other one is named, the last always */
  return (
    <Svg h={26} label={words} cls="is-axis">
      {sc.ticks.map((e, i) => (
        <Fragment key={e}>
          {n < 5 || (n - i) % 2 === 0 ? (
            <text
              className="prover-tick"
              x={pc(i / n)}
              y="12"
              textAnchor={i === 0 ? 'start' : i === n ? 'end' : 'middle'}
            >
              {T(sc.word(e))}
            </text>
          ) : null}
          <line className="prover-tick-l" x1={pc(i / n)} x2={pc(i / n)} y1="19" y2="26" />
        </Fragment>
      ))}
    </Svg>
  );
}
/* a square mark at x, hollow or solid; a nested svg places it in percent and sizes it in px */
export function MarkSq({ x, y, solid, size = 11 }: { x: number; y: number; solid: boolean; size?: number }) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a piece of a drawing that is named as a whole (role="img")
    <svg x={pc(x)} y={y - size / 2} width="1" height="1" overflow="visible">
      <rect className={`prover-mark${solid ? ' is-solid' : ''}`} x={-size / 2} y="0" width={size} height={size} />
    </svg>
  );
}

/* one figure with its name, its n and range, and a note: the unit of the data sheet */
function Cell({
  label,
  o,
  kind,
  size = 'is-m',
  part,
  sub,
  eq,
  note,
}: {
  label: ReactNode;
  o: Figure | null | undefined;
  kind: Kind;
  size?: string;
  part?: string;
  sub?: string;
  eq?: ReactNode;
  note?: ReactNode;
}) {
  const sb = sub ?? span(o, kind);
  return (
    <div className="prover-cell" data-part={part}>
      <p className="label">{label}</p>
      <p className="prover-cell-fig">
        <FigOf o={o} kind={kind} cls={size} />
      </p>
      {eq}
      {sb ? <p className="prover-sub">{T(sb)}</p> : null}
      {note ? <p className="prover-note">{note}</p> : null}
    </div>
  );
}
function Eq({ o }: { o: Figure | null | undefined }) {
  const v = val(o);
  if (v == null) return null;
  return (
    <p className="prover-eq">
      {'= '}
      <F n={sig(v)} u="×" />
      <span>serving it</span>
    </p>
  );
}

/* GPU time to scale: the one-time work, then one tick a reply up to the reply after which it is a set share of the
   total; under it one reply enlarged, in its parts. Each part leads to its figure. */
function OnceDrawing({ c }: { c: Ctx }) {
  const { s } = c;
  const once = val(s.once.gpu_s);
  const per = val(s.total_gpu_s);
  const n = val(s.once.mark_replies);
  const served = val(s.rungRef.serving.gpu_s);
  const prov = val(s.proving_gpu_s);
  const gen = val(s.generation_gpu_s);
  if (per == null) return null;
  const total = (once || 0) + (n || 0) * per;
  const w0 = total ? (once || 0) / total : 0;
  const wr = n ? (1 - w0) / n : 0;
  const H = 40;
  const Z = 28;
  let top: ReactNode;
  if (once && n) {
    const ticks =
      n <= 400
        ? Array.from({ length: n }, (_, i) => (
            <line
              // biome-ignore lint/suspicious/noArrayIndexKey: one tick a reply
              key={i}
              className="prover-reply"
              x1={pc(w0 + (i + 1) * wr)}
              x2={pc(w0 + (i + 1) * wr)}
              y1="0"
              y2={H}
            />
          ))
        : null;
    top = (
      <>
        <p className="prover-cap">
          <span className="label">GPU time, to scale</span>
        </p>
        <p className="prover-bar-n">
          <span className="label">
            <b>Once</b>
            {T(` ${num(once, 'gpuh')} `)}
            <span className="u">GPU-h</span>
          </span>
          <span className="label">
            {'then one tick a reply, '}
            <b>{num(per, 'gpus')}</b>
            {' '}
            <span className="u">GPU-s</span>
            {' each'}
          </span>
        </p>
        <Svg
          h={H + Z + 22}
          label={`One-time work, ${num(once, 'gpuh')} GPU-hours, then ${count(n)} replies of ${num(per, 'gpus')} GPU-seconds each, to scale`}
          cls="is-once"
        >
          <rect
            className={`prover-strip${ticks ? '' : ' is-many'}`}
            x={pc(w0)}
            y="0.5"
            width={pc(1 - w0)}
            height={H - 1}
          />
          <g className="prover-ticks">{ticks}</g>
          <rect className="prover-reply-1" x={pc(w0)} y="0" width={pc(wr)} height={H} />
          <rect className="prover-once" x="0.5" y="0.5" width={pc(w0)} height={H - 1} fill="url(#prover-h-once)" />
          <line className="prover-zoom" x1={pc(w0)} y1={H} x2="0" y2={H + Z} />
          <line className="prover-zoom" x1={pc(w0 + wr)} y1={H} x2="100%" y2={H + Z} />
          <text className="prover-zoom-t" x="0" y={H + Z + 15}>
            One reply, enlarged
          </text>
        </Svg>
      </>
    );
  } else
    top = (
      <p className="prover-cap">
        <span className="label">One reply, GPU time to scale</span>
        <span className="label">
          {once == null ? (
            T(`one-time work: ${nilWord(s.once.gpu_s)}`)
          ) : (
            <>
              {T(`one-time work: ${once === 0 ? '0' : num(once, 'gpuh')} `)}
              <span className="u">GPU-h</span>
            </>
          )}
        </span>
      </p>
    );
  /* one reply: served, proving, writing, on one scale; a leader takes each part to its figure under the bar */
  const wp = prov != null ? prov / per : 0;
  const wg = gen != null ? gen / per : 0;
  const third = (i: number, inner: ReactNode) => (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a piece of a drawing that is named as a whole (role="img")
    <svg className="prover-lead-l" x={pc(i / 3)} y="0" width="1" height="1" overflow="visible">
      <g transform={`translate(${((i * 16) / 3).toFixed(2)},0)`}>{inner}</g>
    </svg>
  );
  /* a leader goes straight down where the figure's column starts under its part, and by an elbow where it does not */
  const lead = (i: number, a: number, w: number, y: number) =>
    a <= i / 3 && i / 3 <= a + w ? (
      third(i, <line x1="0.5" x2="0.5" y1="34" y2="60" />)
    ) : (
      <>
        <line x1={pc(a + w / 2)} x2={pc(a + w / 2)} y1="34" y2={y} />
        <line x1={pc(Math.min(a + w / 2, i / 3))} x2={pc(Math.max(a + w / 2, i / 3))} y1={y} y2={y} />
        {third(
          i,
          <>
            <line x1={((-i * 16) / 3).toFixed(2)} x2="0.5" y1={y} y2={y} />
            <line x1="0.5" x2="0.5" y1={y} y2="60" />
          </>,
        )}
      </>
    );
  return (
    <>
      {top}
      <Svg
        h={60}
        label={`One reply: ${served != null ? `served ${num(served, 'gpus')}, ` : ''}${prov != null ? `proving ${num(prov, 'gpus')}, ` : ''}${gen != null ? `writing ${num(gen, 'gpus')} ` : ''}GPU-seconds, to scale`}
        cls="is-parts"
      >
        {prov != null ? <rect className="prover-part is-ink" x="0" y="6" width={pc(wp)} height="28" /> : null}
        {gen != null ? (
          <rect
            className="prover-part is-gen"
            x={pc(wp)}
            y="6.5"
            width={pc(wg)}
            height="27"
            fill="url(#prover-h-gen)"
          />
        ) : null}
        {served != null ? <rect className="prover-part is-served" x="0" y="0" width="2" height="40" /> : null}
        <g className="prover-leaders">
          {served != null ? <line x1="1" x2="1" y1="40" y2="60" /> : null}
          {prov != null ? lead(1, 0, wp, 46) : null}
          {gen != null ? lead(2, wp, wg, 52) : null}
        </g>
      </Svg>
    </>
  );
}

/* proving vs serving, reading the prompt and writing the reply, on a log scale */
function SidesBlock({ c }: { c: Ctx }) {
  const { s, d } = c;
  const sd = s.sides;
  const r = s.rungRef;
  if (!sd || val(sd.prompt.proving_x) == null) return null;
  const rowsDef = [
    ['prompt', 'Reading the prompt', sd.prompt.proving_x, sd.prompt.serving_gpu_s, sd.prompt.proving_gpu_s],
    ['reply', 'Writing the reply', sd.reply.proving_x, sd.reply.serving_gpu_s, sd.reply.proving_gpu_s],
    ['all', 'Whole reply', s.proving_x, r.serving.gpu_s, s.proving_gpu_s],
  ] as const;
  const all = rowsDef.flatMap((x) => [val(x[3]), val(x[4])]).filter((v): v is number => v != null && v > 0);
  const sc = logScale(Math.min(...all), Math.max(...all));
  const words = d?.cost?.sides_words ?? {};
  const pos = sd.positions;
  const note =
    (d?.cost &&
      fill(d.cost.sides_note, { prompt_positions: pos?.prompt ?? null, reply_positions: pos?.reply ?? null })) ||
    (pos?.prompt != null
      ? `${sd.proving_core === 'adapter_phases' ? 'proving of each side as the adapter reports it' : 'proving apportioned by position'}: ${pos.prompt} prompt, ${pos.reply} reply`
      : '');
  return (
    <div className="prover-block prover-sides">
      <p className="prover-cap">
        <span className="label">
          <Rule section="figures" item="proving">
            Proving vs serving
          </Rule>
          {', reading and writing'}
        </span>
        <span className="label">log scale</span>
      </p>
      <div className="prover-side is-axis">
        <span />
        <span />
        <span className="label prover-side-u">
          <span className="u">GPU-s</span>
        </span>
        <Axis sc={sc} words="GPU-seconds per reply, log scale" />
      </div>
      {rowsDef.map((x) => {
        const sv = val(x[3]);
        const pv = val(x[4]);
        const a = sc.at(sv ?? Number.NaN);
        const b = sc.at(pv ?? Number.NaN);
        const gloss = words[x[0]]?.gloss;
        return (
          <div key={x[0]} className={`prover-side is-${x[0]}`} data-part={x[0] === 'all' ? 'proving' : undefined}>
            <p className="prover-side-n">
              <span className="d">{x[1]}</span>
              {gloss ? <span className="prover-sub">{T(gloss)}</span> : null}
            </p>
            <p className="prover-side-x">
              <FigOf o={x[2]} kind="x" cls="is-m" />
              <span className="prover-sub">{T(span(x[2], 'x'))}</span>
            </p>
            <dl className="prover-side-k">
              <div>
                <dt>
                  <i className="prover-key" />
                  served
                </dt>
                <dd className="data">{num(sv ?? Number.NaN, 'gpus')}</dd>
              </div>
              <div>
                <dt>
                  <i className="prover-key is-solid" />
                  proving
                </dt>
                <dd className="data">{num(pv ?? Number.NaN, 'gpus')}</dd>
              </div>
            </dl>
            <Svg
              h={44}
              label={`${x[1]}: served ${num(sv ?? Number.NaN, 'gpus')}, proving ${num(pv ?? Number.NaN, 'gpus')} GPU-seconds per reply`}
            >
              <Grid sc={sc} h={44} />
              <line className="prover-span prover-grow" x1={pc(a)} x2={pc(b)} y1="22" y2="22" />
              <MarkSq x={a} y={22} solid={false} />
              <MarkSq x={b} y={22} solid />
            </Svg>
          </div>
        );
      })}
      <p className="prover-sub prover-foot-note">{T(`${note}${sd.cause ? ` · writing: ${sd.cause}` : ''}`)}</p>
    </div>
  );
}

/* tokens per second, proved and served: two figures on one decimal point, on a log scale */
function TokensBlock({ c }: { c: Ctx }) {
  const { s, d, gpu } = c;
  const r = s.rungRef;
  const p = val(s.tokens_per_gpu_s);
  const q = val(r.serving.tokens_per_gpu_s);
  /* the two figures stand on one decimal point: each whole part is set flush right in a box as wide as the widest */
  const wholes = [p, q].filter((v): v is number => v != null).map((v) => sig(v).split('.')[0] ?? '');
  const onPoint = (v: number) => {
    const [a = '', b] = sig(v).split('.');
    return (
      <span className="fig is-m">
        <b className="prover-whole">
          {wholes.map((w, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the widths of the two whole parts, in order
            <span key={i} aria-hidden="true">
              {w}
            </span>
          ))}
          <span>{a}</span>
        </b>
        {b ? <b>{`.${b}`}</b> : null}
        <i>{`tokens/s per ${gpu}`}</i>
      </span>
    );
  };
  const sc = p != null && q != null ? logScale(Math.min(p, q), Math.max(p, q)) : null;
  const rowOf = (name: string, v: number | null, solid: boolean) => (
    <div className={`prover-rate${solid ? ' is-me' : ''}`}>
      <p className="d">{name}</p>
      <p className="prover-rate-f">
        {v == null ? (
          <span className="fig is-nil">
            <b>not measured</b>
          </span>
        ) : (
          onPoint(v)
        )}
      </p>
      {sc && v != null && p != null && q != null ? (
        <Svg h={52} label={`${name}: ${sig(v)} tokens per second per ${gpu}`}>
          <rect className="prover-gap" x={pc(sc.at(p))} y="0" width={pc(sc.at(q) - sc.at(p))} height="52" />
          <Grid sc={sc} h={52} />
          <MarkSq x={sc.at(v)} y={26} solid={solid} />
        </Svg>
      ) : (
        <span />
      )}
    </div>
  );
  return (
    <div className="prover-block prover-rates">
      <p className="prover-cap">
        <span className="label">
          <Rule section="figures" item="rate">
            Tokens per second
          </Rule>
        </span>
        {p != null && q != null ? (
          <span className="label">
            <span className="u">tokens/s</span>
            {T(` per ${gpu}, log scale`)}
          </span>
        ) : null}
      </p>
      {sc ? (
        <div className="prover-rate is-axis">
          <span />
          <span />
          <Axis sc={sc} words={`tokens per second per ${gpu}, log scale`} />
        </div>
      ) : null}
      {rowOf('proved', p, true)}
      {rowOf('served', q, false)}
      {q == null && r.serving.cause ? (
        <p className="prover-sub prover-foot-note">{T(`served: ${r.serving.cause}`)}</p>
      ) : d?.cost?.tokens_note ? (
        <p className="prover-sub prover-foot-note">{T(d.cost.tokens_note)}</p>
      ) : null}
    </div>
  );
}

/* replies served at once, one row a load */
function Ladder({ c }: { c: Ctx }) {
  const L = c.s.rungRef.serving.ladder;
  if (!L.length) return null;
  const max = Math.max(...L.map((l) => l.replies_per_gpu_s));
  const full = c.s.rungRef.serving.concurrency;
  return (
    <>
      <h3 className="d prover-h4">{T(`Replies served at once, ${plural(L.length, 'load')}`)}</h3>
      <table className="prover-table prover-ladder" aria-label="Replies served at once, one row a load">
        <thead>
          <tr>
            <th className="label n">Concurrent requests</th>
            <th className="label n">
              Rate<span>replies/GPU-s</span>
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {L.map((l) => (
            <tr key={l.concurrency} className={l.concurrency === full ? 'is-full' : undefined}>
              <td className="n data">
                {T(`${count(l.concurrency)}${l.concurrency === full ? ' ' : ''}`)}
                {l.concurrency === full ? <span className="prover-sub">full load</span> : null}
              </td>
              <td className="n data">{sig(l.replies_per_gpu_s)}</td>
              <td>
                <Svg h={14} label={`${sig(l.replies_per_gpu_s)} replies per GPU-second`}>
                  <rect
                    className={`prover-grow${l.concurrency === full ? ' is-white' : ''}`}
                    x="0"
                    y="2"
                    width={pc(l.replies_per_gpu_s / max)}
                    height="10"
                  />
                </Svg>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/* the two sides as a table: every figure of each side, one unit a column */
function SidesTable({ c }: { c: Ctx }) {
  const sd = c.s.sides;
  if (!sd) return null;
  const cols = [
    ['Served', 'GPU-s', 'serving_gpu_s', 'gpus'],
    ['Proving', 'GPU-s', 'proving_gpu_s', 'gpus'],
    ['Proving vs serving', '×', 'proving_x', 'x'],
    ['Writing', 'GPU-s', 'generation_gpu_s', 'gpus'],
    ['One more proved reply', 'GPU-s', 'total_gpu_s', 'gpus'],
    ['Cost vs serving', '×', 'total_x', 'x'],
  ] as const;
  const td = (o: Figure | null, kind: Kind, l: string, u: string) => {
    const v = val(o);
    return v == null || !o ? (
      <td key={l} className="n" data-l={l}>
        <span className="muted">none</span>
      </td>
    ) : (
      <td key={l} className="n data" data-l={l} data-u={u}>
        {num(v, kind)}
        {o.min != null && o.max != null && num(o.min, kind) !== num(o.max, kind) ? (
          <span className="prover-sub">{T(`${num(o.min, kind)} to ${num(o.max, kind)}`)}</span>
        ) : null}
      </td>
    );
  };
  return (
    <>
      <h3 className="d prover-h4">{T(c.d?.cost?.sides_head || 'Reading the prompt and writing the reply')}</h3>
      <div className="prover-scroll scroll">
        <table
          className="prover-table prover-sdt prover-stack"
          aria-label="Reading the prompt and writing the reply, one row each"
        >
          <thead>
            <tr>
              <th className="label">
                <span className="sr">Part of the reply</span>
              </th>
              {cols.map((x) => (
                <th key={x[0]} className="label n">
                  {x[0]}
                  <span>{x[1]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Reading the prompt', sd.prompt],
                ['Writing the reply', sd.reply],
              ] as const
            ).map(([n, o]) => (
              <tr key={n}>
                <th scope="row">{n}</th>
                {cols.map((x) => td(o[x[2]], x[3], x[0], x[1]))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sd.cause ? <p className="prover-sub prover-foot-note">{T(`none: ${sd.cause}`)}</p> : null}
    </>
  );
}

/* each figure of the row in the unit and precision the page prints it in, with its range, n, scope, grade, tier and
   record (RFC-0004's labels) */
function RecordsTable({ c }: { c: Ctx }) {
  const { s, row } = c;
  if (!row?.figures) return null;
  /* a record's key in the page's names */
  const name = (k: string): string =>
    k
      .replace(/_/g, ' ')
      .replace(/\bgpu\b/g, 'GPU')
      .replace(/\busd\b/g, 'USD')
      .replace(/^further reply\b/, 'one more proved reply:')
      .replace(/:$/, '')
      .replace(/\bgeneration\b/g, 'writing')
      .replace(/^((?:one more proved reply: |session )?)multiple$/, '$1cost vs serving')
      .replace(/\bmultiple$/, 'vs serving');
  const unitOf = (f: VFigIn): string =>
    f.unit === 'token/gpu_s' ? `tokens/s per ${gpuOf(s)}` : (VUNIT[f.unit ?? ''] ?? [f.unit || ''])[0];
  const list = Object.entries(row.figures).concat(Object.entries(row.sides?.figures ?? {}));
  return (
    <>
      <h3 className="d prover-h4">Each figure’s record</h3>
      <div className="prover-scroll scroll">
        <table className="prover-table prover-rec prover-stack" aria-label="Each figure’s record, one row a figure">
          <thead>
            <tr>
              <th className="label">Figure</th>
              <th className="label n">Value</th>
              <th className="label">Unit</th>
              <th className="label">Range</th>
              <th className="label n">n</th>
              <th className="label">Scope</th>
              <th className="label">Grade</th>
              <th className="label">Tier</th>
              <th className="label">Record</th>
            </tr>
          </thead>
          <tbody>
            {list.map(([k, f], i) => {
              const v = vfig(f);
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: a key of the row's figures may repeat among the sides'
                <tr key={i}>
                  <th scope="row">{T(name(k))}</th>
                  <td className="n data" data-l="Value">
                    {v ? v.num : <span className="muted">{T((f.null_reason || 'none').replace(/_/g, ' '))}</span>}
                  </td>
                  <td className="muted" data-l="Unit">
                    {unitOf(f)}
                  </td>
                  <td className="muted data" data-l="Range">
                    {v?.range ? T(v.range) : ''}
                  </td>
                  <td className="n data" data-l="n">
                    {f.n == null ? '' : f.n}
                  </td>
                  <td className="muted" data-l="Scope">
                    {T(f.scope || '')}
                  </td>
                  <td className="muted" data-l="Grade">
                    {T(f.grade || '')}
                  </td>
                  <td className="muted" data-l="Tier">
                    {T(f.tier || '')}
                  </td>
                  <td data-l="Record">{f.source ? <Rec path={f.source} label={`record of ${name(k)}`} /> : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* how the figures were taken: the serving run, the proving sessions, the split, the verifier's host, the files of a proof */
function Conditions({ c, more }: { c: Ctx; more: ReactNode }) {
  const { s, row, vr, d, view, gpu } = c;
  if (!row || !vr) return null;
  const m = row.machine ?? {};
  const st = row.statement ?? {};
  const b = vr.baseline ?? {};
  const sp = row.further_split ?? {};
  const C = view.constants ?? {};
  const eng = view.engine;
  const first = <V,>(a: readonly V[] | null | undefined): V | undefined => (a ?? [])[0];
  const serving = b.release ? (
    <>
      {T(
        `${b.release.publisher}’s ${b.release.precision} release${eng ? `, ${eng.name === 'vllm' ? 'vLLM' : eng.name} ${eng.version}` : ''}, ${b.gpus} × ${b.gpu}, full load at ${count(b.concurrency ?? 0)} concurrent requests${C.timed_batches ? ` · n = ${C.timed_batches} timed batches` : ''}${b.run_id ? ', 1 run (' : ''}`,
      )}
      {b.run_id ? (
        <>
          <Rec path={`results/${view.release?.id}/ref-serve/${b.run_id}/run.json`}>{runName(b.run_id)}</Rec>
          {')'}
        </>
      ) : null}
    </>
  ) : null;
  const vis = first(m.gpus_visible);
  const bound = first(m.gpus_bound);
  const proving =
    bound != null ? (
      <>
        {T(
          `${vis != null && vis !== bound ? `${vis} × ${gpu} rented, ${bound} given to the job and priced` : `${bound} × ${gpu}`}, ${m.sessions} `,
        )}
        <Term word="whole session">whole sessions</Term>
        {T(` of ${count(vr.requests_per_session ?? 0)} replies`)}
      </>
    ) : null;
  const split =
    sp.source === 'generation_marks'
      ? 'generation from the system’s own generation phase'
      : sp.source === 'adapter_phases'
        ? `generation as the adapter reports it${sp.phase ? ` (its ${sp.phase} phase)` : ''}${(sp.sessions ?? []).length ? `; its phases sum to ${(sp.sessions ?? []).map((x) => `${sig(x.phases_seconds)} s of ${sig(x.prove_call_seconds)} s`).join(', ')} of the timed prove call${sp.tolerance != null ? `, within ${plain(sp.tolerance * 100)} %` : ''}` : ''}`
        : '';
  const gt = vfig(row.figures?.generation_gpu_seconds_per_reply_token);
  const generation = [
    d?.cost?.generation ? html(d.cost.generation, s.id).__html : '',
    gt
      ? `<b class="data">${esc(gt.num)}</b> <span class="muted">${esc(gt.unit)}${gt.range ? ` · ${esc(gt.range)}` : ''}${gt.n ? ` · n = ${esc(gt.n)}` : ''}</span>`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const cpus = first(m.verifier_cpus);
  const verifying = st.program ? (
    <>
      <code>{st.program}</code>
      {T(
        `${cpus ? ` on ${cpus} CPUs of an ${first(m.cpu_model)}` : ''}${first(m.verifier_host) === 'same_as_prover' ? ', the prover’s host' : ''}${first(m.verify_gpu_visible) === false ? ', no GPU visible' : ''}${val(s.verify_s) != null ? ` · ${span(s.verify_s, 's')}, the sessions’ means` : ''}${(st.untimed ?? []).length ? ` · ${(st.untimed ?? []).join(', ').replace(/^t/, 'T')}: not timed in the sessions` : ''}`,
      )}
    </>
  ) : null;
  const parts = st.proof_parts ?? [];
  const size = parts.length ? (
    <>
      {T(
        `the bytes of the ${plural(
          parts.reduce((a, p) => a + p.count, 0),
          'file',
        )} a proof is released as, as written: `,
      )}
      <code>{parts.map((p) => `${p.count > 1 ? `${p.count} × ` : ''}${p.kind}`).join(', ')}</code>
    </>
  ) : null;
  const img = first(m.image);
  const sha = img ? /([^/@]+)@sha256:(\w{8})/.exec(img) : null;
  const commit = (x: string | undefined) =>
    x ? (
      <Out href={`${view.repository}/commit/${x}`}>
        <code>{short(x, 8)}</code>
      </Out>
    ) : null;
  const hc = first(m.harness_commit);
  const ac = first(m.adapter_commit);
  const ran = (m.provider ?? []).length ? (
    <>
      {T((m.provider ?? []).join(', '))}
      {sha ? (
        <>
          {', image '}
          <code>{`${sha[1]}@sha256:${sha[2]}`}</code>
        </>
      ) : null}
      {hc ? (
        <>
          {', harness '}
          {commit(hc)}
        </>
      ) : null}
      {ac ? (
        <>
          {', adapter '}
          {commit(ac)}
        </>
      ) : null}
    </>
  ) : null;
  const price = view.price?.usd_per_gpu_hour ? (
    <>
      <b className="data">{sig(view.price.usd_per_gpu_hour.value)}</b>{' '}
      <span className="muted">{T(`USD/GPU-h · as of ${view.price.date}`)}</span>
    </>
  ) : null;
  return (
    <dl className="prover-said is-flat">
      <Kv k="Serving">{serving}</Kv>
      <Kv k="Proving">{proving}</Kv>
      <Kv k="Split">{split ? T(split) : null}</Kv>
      {generation ? (
        <div>
          <dt className="label">Writing</dt>
          <dd dangerouslySetInnerHTML={own(generation)} />
        </div>
      ) : null}
      {more}
      <Kv k="Verifying">{verifying}</Kv>
      <Kv k="Proof size">{size}</Kv>
      <Kv k="Ran on">{ran}</Kv>
      <Kv k={T(`${gpu} price`)}>{price}</Kv>
    </dl>
  );
}

export function Cost({ c }: { c: Ctx }) {
  const { s, row, vr, d, view, ip, gpu } = c;
  const r = s.rungRef;
  const dc = d?.cost;
  const n = s.sessions.length;
  const bound = s.machine.gpus_bound?.[0];
  const tileNote = (k: string): string => dc?.tiles.find((x) => x.k === k)?.note || '';
  const served = val(r.serving.gpu_s);
  const servedSub = served == null ? r.serving.cause || '' : dc?.served_note || '';
  const setups = s.once.setups;
  const onceNote = setups.length ? (
    <>
      {T(
        `of which ${setups.length === 1 ? 'one setup run' : `${count(setups.length)} setup runs`}, loaded by every session `,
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
  ) : null;
  const sp = row?.further_split;
  const partsNote =
    dc && sp && sp.source === 'adapter_phases' && sp.tolerance != null
      ? fill(dc.parts_note, { tolerance: plain(sp.tolerance * 100) })
      : null;
  const usdRow = (name: string, o: Figure | null | undefined, kind: Kind) => {
    const v = val(o);
    return (
      <div>
        <dt>{name}</dt>
        <dd>
          {v == null ? (
            <span className="muted">{T(nilWord(o))}</span>
          ) : (
            <>
              <b className="data">{num(v, kind)}</b> <span className="muted">USD</span>
            </>
          )}
        </dd>
      </div>
    );
  };
  /* one gesture down, beside the records they rest on: from which reply the one-time work is a set share of the
     total, and why the two sides have no figure */
  const sd = s.sides;
  const sidesNil = !(sd && val(sd.prompt.proving_x) != null);
  const marks = val(s.once.mark_replies);
  const share = view.constants?.plateau != null ? plain(view.constants.plateau * 100) : null;
  const markRec = row?.figures?.one_time_mark_replies?.source;
  const sidesWhy = sidesNil
    ? sd?.cause
      ? `not measured: ${sd.cause}`
      : val(s.proving_x) == null
        ? nilWord(s.proving_x) + (r.serving.cause ? `: ${r.serving.cause}` : '')
        : 'not measured: the board holds neither figure for this prover'
    : '';
  const more = (
    <>
      {marks != null && share ? (
        <div>
          <dt className="label">One-time work</dt>
          <dd>
            {T(`at most ${share} % of the total from `)}
            <b className="data">{count(marks)}</b>
            {T(` replies on${markRec ? ' (' : ''}`)}
            {markRec ? (
              <>
                <Rec path={markRec} label="record of the reply after which one-time work is a set share" />
                {')'}
              </>
            ) : null}
          </dd>
        </div>
      ) : null}
      <Kv k="Reading the prompt, writing the reply">{sidesWhy ? T(sidesWhy) : null}</Kv>
    </>
  );
  const gu = val(s.gpu_util_pct);
  const gm = val(s.gpu_memory_mib);
  const down =
    row && vr ? (
      <Conditions c={c} more={more} />
    ) : (
      <dl className="prover-said is-flat">
        {more}
        <Kv k="Prove GPU utilisation">
          {gu == null ? null : (
            <>
              <b className="data">{num(gu, 'pct')}</b>{' '}
              <span className="muted">{T(`% · ${span(s.gpu_util_pct, 'pct')}`)}</span>
            </>
          )}
        </Kv>
        <Kv k="Prove peak GPU memory">
          {gm == null ? null : (
            <>
              <b className="data">{num(gm, 'gb')}</b>{' '}
              <span className="muted">{T(`GB · ${span(s.gpu_memory_mib, 'gb')}`)}</span>
            </>
          )}
        </Kv>
        <Kv k="Ran on">
          {T(
            `${(s.machine.provider ?? []).join(', ')}, ${bound} × ${gpu}; verifier on ${(s.machine.verifier_cpus ?? [])[0]} CPUs of an ${(s.machine.cpu_model ?? [])[0]}`,
          )}
        </Kv>
      </dl>
    );
  return (
    <section className="prover-sec" data-sec="cost">
      <SecHead
        c={c}
        k="cost"
        name="Cost"
        meta={
          <p className="prover-line">
            <Term word="further reply">one more proved reply</Term>
            {T(`${n ? ` · ${plural(n, 'session')}` : ''}${bound ? ` · ${bound} × ${gpu}` : ''}${row ? ' · ' : ''}`)}
            {row ? (
              <Term word="evidence-our-runs-only-not-rerun-by-anyone-else">
                our runs only, not rerun by anyone else
              </Term>
            ) : null}
          </p>
        }
      />
      <div className="prover-block prover-two">
        <Cell
          label={
            <Rule section="figures" item="one-time">
              One-time work
            </Rule>
          }
          o={s.once.gpu_s}
          kind="gpuh"
          size="is-l"
          part="one-time"
          note={onceNote}
        />
        <Cell
          label={<Term word="further reply">One more proved reply</Term>}
          o={s.total_gpu_s}
          kind="gpus"
          size="is-l"
          part="total"
          eq={<Eq o={s.total_x} />}
        />
      </div>
      <div className="prover-block prover-scale-fig">
        <OnceDrawing c={c} />
        <div className="prover-three">
          <Cell
            label={
              <>
                <i className="prover-key is-served" />
                served
              </>
            }
            o={r.serving.gpu_s}
            kind="gpus"
            sub={servedSub}
          />
          <Cell
            label={
              <>
                <i className="prover-key is-solid" />
                proving
              </>
            }
            o={s.proving_gpu_s}
            kind="gpus"
            eq={<Eq o={s.proving_x} />}
          />
          <Cell
            label={
              <>
                <i className="prover-key is-gen" />
                <Term word="generation">writing</Term>
              </>
            }
            o={s.generation_gpu_s}
            kind="gpus"
          />
        </div>
        {dc?.routes ? <p className="prover-prose prover-routes">{T(dc.routes)}</p> : null}
        {partsNote ? <p className="prover-sub prover-foot-note">{T(partsNote)}</p> : null}
        {sidesNil ? (
          <p className="prover-sub prover-foot-note">Reading the prompt, writing the reply: not measured</p>
        ) : null}
      </div>
      <SidesBlock c={c} />
      <TokensBlock c={c} />
      <div className="prover-block prover-tiles">
        <Cell
          label={
            <Rule section="figures" item="check-time">
              Time to check
            </Rule>
          }
          o={s.verify_s}
          kind="s"
          part="verify-time"
          note={tileNote('Verify time') ? T(tileNote('Verify time')) : null}
        />
        <Cell
          label={
            <Rule section="figures" item="proof-size">
              Proof size
            </Rule>
          }
          o={s.proof_bytes}
          kind="mb"
          part="proof-size"
          note={tileNote('Proof size') ? T(tileNote('Proof size')) : null}
        />
        <div className="prover-cell">
          <p className="label">
            <Rule section="figures" item="cost">
              In USD
            </Rule>
          </p>
          <dl className="prover-usd is-ends">
            {usdRow('one more proved reply', s.usd_per_reply, 'usd')}
            {usdRow('serving it', r.serving.usd_per_reply, 'usd')}
            {usdRow('one-time work', s.once.usd, 'usd1')}
            <div>
              <dt>{`${gpu}, per GPU-h`}</dt>
              <dd>
                <b className="data">{sig(ip.usd_per_gpu_hour)}</b> <span className="muted">USD</span>
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <Fold at="cost/hardware" summary={T(dc?.summary || 'GPU time, hardware and serving')}>
        {down}
        <SidesTable c={c} />
        <Ladder c={c} />
        <RecordsTable c={c} />
      </Fold>
    </section>
  );
}
