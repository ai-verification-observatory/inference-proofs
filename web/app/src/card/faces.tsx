/* The print of each side of each kind of card: the markup js/card.js builds, element for element and class for class.
   A value the old card wrote in a style attribute is a class of lib/vars.ts here (styles/card.css reads it). */
import type { ReactNode } from 'react';
import type { Figure, NotRun, Rung } from '../data/ip';
import { ENGINES } from '../lib/engine';
import { fmt, params, sig, times } from '../lib/format';
import { agreed, mapEngines, type PerEngine, perEngine } from '../lib/measure';
import { vars } from '../lib/vars';
import {
  ask,
  COPIES,
  checkInk,
  checkName,
  checkWords,
  copies,
  copiesFront,
  edition,
  figSize,
  fitTwo,
  gradeInk,
  type Item,
  leadSize,
  miniNeed,
  modelHand,
  nameSize,
  nil,
  nilSize,
  noBase,
  notRunSource,
  type Pile,
  perProof,
  pinLine,
  plural,
  printed,
  reading,
  rungOf,
  type Side,
  type Size,
  type Standing,
  type Sys,
  shortModel,
  smallName,
  splitUnit,
  standing,
  type Two,
  texture,
  val,
  type World,
} from './model';
import { Roll } from './Roll';

const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');

/* the parts as printed on one side: which are printed (Card.show), which one is pointed at (Card.mark) */
export type Print = { w: World; it: Item; size: Size; keep: ReadonlySet<string> | null; mark: string | null };
/* the class and the data-part of a part of the print */
function pt(p: Print, cls: string, name: string): { className?: string; 'data-part': string } {
  const all = cx(cls, !printed(p.it, name, p.keep) && 'is-unprinted', p.mark === name && 'is-marked');
  return all ? { className: all, 'data-part': name } : { 'data-part': name };
}

/* the turnstile, the mark of the site */
export const Ts = ({ cls, fill }: { cls: string; fill: string }) => (
  <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
    <path fill={fill} d="M0 0h3.4v20H0zM7 6.4h6v7.2H7zM15 6.4h6v7.2h-6zM23 6.4h6v7.2h-6z" />
  </svg>
);

/* the imprint, the one line of the card set in the mono: the release and the day its runs go up to, then what the card
   rests on. A build that carries a note (a preview) prints the note's tag in place of the release its figures are not. */
function Foot({ p, right, date = true }: { p: Print; right: ReactNode; date?: boolean }) {
  return (
    <span {...pt(p, 'ipc-foot', 'imprint')}>
      <span className="ipc-lab">
        <Ts cls="ipc-ts" fill="currentColor" />
        {edition(p.w)}
        {date ? <span className="ipc-date">{`runs to ${p.w.ip.release.date}`}</span> : null}
      </span>
      <span className="ipc-lab">{right}</span>
    </span>
  );
}
const Commit = ({ s }: { s: Sys }) => (
  <>
    <span className="ipc-cw">commit </span>
    {s.commit.slice(0, 7)}
  </>
);

function Name({ p, name, max, room, two }: { p: Print; name: string; max: number; room: number; two: number }) {
  const f = perEngine((em) => nameSize(em, name, max, room, two));
  const long = agreed(
    mapEngines(f, (x) => x.long),
    `${name}: on one line or two`,
  );
  const { className, ...rest } = pt(p, 'ipc-name', 'name');
  return (
    <span
      className={cx(className, long && 'is-long', vars({ '--ns': mapEngines(f, (x) => x.ns) }))}
      data-k="name"
      {...rest}
    >
      {name}
    </span>
  );
}
const Chip = ({ st }: { st: Pick<Standing, 'passed' | 'word'> }) => (
  <span className={`ipc-chip ${st.passed ? 'is-green' : 'is-hollow'}`}>{st.word}</span>
);

function Fig(props: { p: Print; k: string; label: string; text: string | null; missing: string; part?: string }) {
  const { p, k, label, text, missing } = props;
  const part = props.part ?? k;
  if (text == null)
    return (
      <span {...pt(p, 'ipc-fig', part)} data-k={k}>
        <span className="ipc-v is-nil">{missing}</span>
        <span className="ipc-fl">{label}</span>
      </span>
    );
  const [n, u] = splitUnit(text);
  return (
    <span {...pt(p, 'ipc-fig', part)}>
      <span className="ipc-v">
        <Roll k={k} t={n} />
        {u ? <small>{u}</small> : null}
      </span>
      <span className="ipc-fl">{label}</span>
    </span>
  );
}

/* the sentence of a field: its words, the numeral, its last words; `note` travels with the figure, against the right
   margin of the last line. With no figure there is no sentence to keep: the quantity is named (`noun`), the words
   stand where the numeral would, then the cause. */
function Sentence(props: {
  p: Print;
  k: string;
  before: string;
  o: Figure | null;
  after: string;
  max: number;
  cause: string | null;
  note: string | null;
  noun: string;
}) {
  const { p, k, before, o, after, max, cause, note, noun } = props;
  const x = val(o);
  if (x == null) {
    const t = nil(o);
    return (
      <>
        <span className="ipc-lab is-wrap">{noun || before}</span>
        <span
          className={cx('ipc-lead is-nil', vars({ '--ls': perEngine((em) => nilSize(em, t, max * 0.54)) }))}
          data-k={k}
        >
          {t}
        </span>
        <span className="ipc-lab is-wrap">{cause || ''}</span>
      </>
    );
  }
  const t = sig(x);
  return (
    <>
      <span className="ipc-lab is-wrap">{before}</span>
      <span className={cx('ipc-lead', vars({ '--ls': perEngine((em) => leadSize(em, t, max)) }))}>
        <Roll k={k} t={t} />
        <span className="ipc-x">×</span>
      </span>
      <span className="ipc-after">
        <span className="ipc-lab">{after}</span>
        {note ? (
          <span {...pt(p, 'ipc-d ipc-per', 'replies-per-proof')} data-k={`${k}-note`}>
            {note}
          </span>
        ) : null}
      </span>
    </>
  );
}

/* ---------- a prover ---------- */
function proverFront(p: Print, s: Sys): ReactNode {
  const r = rungOf(p.w, s);
  const st = standing(p.w, s);
  const fid = s.fidelity.percent;
  const asks = perEngine(
    (em) => +Math.min(3.3, 83 / Math.max(...s.criteria.map((c) => em(ask(c), 600) + ask(c).length * 0.02))).toFixed(2),
  );
  const pb = val(s.proof_bytes);
  const vs = val(s.verify_s);
  const figs = [
    pb == null ? null : fmt.mb(pb),
    vs == null ? null : fmt.s(vs),
    fid == null ? null : fmt.pct(fid),
  ] as const;
  const crit = pt(p, 'ipc-crit is-asks', 'criteria');
  return (
    <>
      <span className="ipc-id">
        <Name p={p} name={s.name} max={13.4} room={88.8} two={6.2} />
        <span {...pt(p, 'ipc-st', 'standing')} data-k="st">
          <Chip st={st} />
          <span className="ipc-det ipc-d is-long">{st.long}</span>
          <span className="ipc-det ipc-d is-mid">{st.mid}</span>
          <span className="ipc-det ipc-d is-short">{st.short}</span>
        </span>
        <span className="ipc-on">
          <span {...pt(p, 'ipc-onl ipc-d', 'model')} data-k="on">{`on ${r ? shortModel(r.model) : s.rung}`}</span>
          {st.rank ? (
            <span {...pt(p, 'ipc-rank ipc-d', 'position')} data-k="rank">
              {st.rank.word ? <b>{st.rank.word}</b> : null}
              <span className="ipc-full">{st.rank.long}</span>
              <span className="ipc-brief">{st.rank.short}</span>
            </span>
          ) : null}
        </span>
      </span>
      <span {...pt(p, `ipc-field${st.passed ? '' : ' is-open'}`, 'proving')}>
        <Sentence
          p={p}
          k="lead"
          before="Proving one reply costs"
          o={s.proving_x}
          after="serving it"
          max={26.5}
          cause={noBase(r)}
          note={perProof(s)}
          noun="Proving one reply, times serving it"
        />
      </span>
      <span className={cx('ipc-figs', vars({ '--fs': perEngine((em) => figSize(em, figs, 24, 8.6, p.size)) }))}>
        <Fig p={p} k="size" label="Proof size" text={figs[0]} missing={nil(s.proof_bytes)} part="proof-size" />
        <Fig p={p} k="verify" label="To check it" text={figs[1]} missing={nil(s.verify_s)} part="verify-time" />
        <Fig p={p} k="fid" label="Same tokens" text={figs[2]} missing="not measured" part="fidelity" />
      </span>
      <span className={cx(crit.className, vars({ '--as': asks }))} data-k="crit" data-part={crit['data-part']}>
        <span className="ipc-lab ipc-ch">{`${s.criteria.length} criteria`}</span>
        {s.criteria.map((c) => (
          <span key={c.id} {...pt(p, 'ipc-cr', `criterion:${c.id}`)}>
            <span className="ipc-cn ipc-d">{c.name}</span>
            <span className="ipc-gr ipc-d">
              {reading(p.w, s, c.id) ? <span className="ipc-rd">our reading</span> : null}
              {c.grade}
            </span>
            <i className={`ipc-cell ${gradeInk(c)}`} />
            {ask(c) ? <span className="ipc-ask">{ask(c)}</span> : null}
          </span>
        ))}
      </span>
      <Foot p={p} right={<Commit s={s} />} />
    </>
  );
}

function proverBack(p: Print, s: Sys): ReactNode {
  const r = rungOf(p.w, s);
  const st = standing(p.w, s);
  const once = val(s.once.gpu_s);
  const rp = s.replies_per_proof;
  const wordsOf = checkWords(s);
  const notRun = s.checks.filter((c) => c.state !== 'held' && c.state !== 'failed' && c.cause === 'not run').length;
  const figs = [rp == null ? null : String(rp), once == null ? null : fmt.gpuh(once)] as const;
  const pin = pinLine(p.w, s);
  const chk = pt(p, 'ipc-crit', 'checks');
  return (
    <>
      <span className="ipc-bh ipc-id">
        <Name p={p} name={s.name} max={9.2} room={88.8} two={4.3} />
        <span className="ipc-on">
          <span {...pt(p, 'ipc-onl ipc-d', 'model')} data-k="on">{`on ${r ? shortModel(r.model) : s.rung}`}</span>
          <span {...pt(p, '', 'standing')} data-k="st">
            <Chip st={st} />
          </span>
        </span>
      </span>
      <span {...pt(p, `ipc-field is-b${st.passed ? '' : ' is-open'}`, 'total')}>
        <Sentence
          p={p}
          k="total"
          before="Writing a reply this prover’s way, then proving it, costs"
          o={s.total_x}
          after="serving it"
          max={17}
          cause={noBase(r)}
          note={null}
          noun="Writing it, then proving it, times serving it"
        />
      </span>
      <span className={cx('ipc-figs is-2', vars({ '--fs': perEngine((em) => figSize(em, figs, 38, 8.6, p.size)) }))}>
        <Fig
          p={p}
          k="rpp"
          label={rp === 1 ? 'Reply per proof' : 'Replies per proof'}
          text={figs[0]}
          missing="not stated"
          part="replies-per-proof"
        />
        <Fig p={p} k="once" label="One-time work" text={figs[1]} missing={nil(s.once.gpu_s)} part="one-time" />
      </span>
      <span className={chk.className} data-k="chk" data-part={chk['data-part']}>
        <span className="ipc-lab ipc-ch">{`Our ${plural(s.checks.length, 'check')}${notRun ? `, ${notRun} not run yet` : ''}`}</span>
        {s.checks.map((c) => {
          const [l, sh] = wordsOf(c);
          return (
            <span key={c.id} {...pt(p, 'ipc-cr', `check:${c.id}`)}>
              <span className="ipc-cn ipc-d">{checkName(c)}</span>
              <span className="ipc-det ipc-d is-long">{l}</span>
              <span className="ipc-det ipc-d is-mid is-short">{sh}</span>
              <i className={`ipc-cell ${checkInk(c)}`} />
            </span>
          );
        })}
      </span>
      {pin ? <span {...pt(p, 'ipc-pin', 'pin')}>{pin}</span> : null}
      <Foot
        p={p}
        date={false}
        right={
          <>
            <span className="ipc-repo">{`${(s.repo ?? '').split('/').pop() ?? ''} `}</span>
            <Commit s={s} />
          </>
        }
      />
    </>
  );
}

/* ---------- a model ---------- */
const Row = ({ k, o, f }: { k: string; o: Figure | number | null; f: (x: number) => string }) => {
  const x = val(o);
  if (x == null)
    return (
      <span className="ipc-row">
        <span className="ipc-rk ipc-d">{k}</span>
        <span className="ipc-rv is-nil">{nil()}</span>
      </span>
    );
  const [n, u] = splitUnit(f(x));
  return (
    <span className="ipc-row">
      <span className="ipc-rk ipc-d">{k}</span>
      <span className="ipc-rv">
        {n}
        {u ? <small>{u}</small> : null}
      </span>
    </span>
  );
};

function modelFront(p: Print, r: Rung): ReactNode {
  const sv = r.serving;
  const g = val(sv.gpu_s);
  const name = shortModel(r.model);
  const hand = modelHand(r);
  const { n, p: passed, shown } = hand;
  const cp = copiesFront(r, hand);
  let lead: ReactNode;
  if (g == null)
    lead = (
      <>
        <span className="ipc-lab">Serving one reply</span>
        <span
          className={cx('ipc-lead is-nil', vars({ '--ls': perEngine((em) => nilSize(em, nil(sv.gpu_s), 15)) }))}
          data-k="lead"
        >
          {nil(sv.gpu_s)}
        </span>
        <span className="ipc-lab is-wrap">{sv.cause || ''}</span>
      </>
    );
  else {
    const [num, u] = splitUnit(fmt.gpus(g));
    lead = (
      <>
        <span className="ipc-lab">Serving one reply takes</span>
        <span
          className={cx(
            'ipc-lead is-last',
            vars({ '--ls': perEngine((em) => leadSize(em, num, 28, 0.2 + em(u) * 0.44)) }),
          )}
        >
          <Roll k="lead" t={num} />
          <small>{u}</small>
        </span>
      </>
    );
  }
  const groups = [
    ['Passed', shown.filter((s) => s.passed)],
    ['Not passed yet', shown.filter((s) => !s.passed)],
  ] as const;
  /* the two sides of serving are printed when the board holds a figure for one of them */
  const ps = val(sv.prompt_gpu_s);
  const rs = val(sv.reply_gpu_s);
  const sides = [ps == null ? null : fmt.gpus(ps), rs == null ? null : fmt.gpus(rs)] as const;
  return (
    <>
      <span className="ipc-kind ipc-lab">{`Model, ${r.publisher || ''}`}</span>
      <span className="ipc-id">
        <Name p={p} name={name} max={13.4} room={88.8} two={6.2} />
        <span className="ipc-on">
          <span className="ipc-onl ipc-d">{`${params(r.parameters_total)} parameters`}</span>
          <span className="ipc-d">{n ? `${plural(n, 'prover')}, ${passed} passed` : 'No prover run yet'}</span>
        </span>
      </span>
      <span className="ipc-field">{lead}</span>
      {sides.some((x) => x != null) ? (
        <span className={cx('ipc-figs is-2', vars({ '--fs': perEngine((em) => figSize(em, sides, 38, 8.6, p.size)) }))}>
          <Fig p={p} k="ps" label="Reading the prompt" text={sides[0]} missing={nil(sv.prompt_gpu_s)} />
          <Fig p={p} k="rs" label="Writing the reply" text={sides[1]} missing={nil(sv.reply_gpu_s)} />
        </span>
      ) : null}
      <span className="ipc-list">
        {groups.map(([word, list]) =>
          list.length ? (
            <ListGroup key={word} word={word}>
              {list.map((s) => {
                const x = val(s.proving_x);
                return (
                  <span key={s.id} className="ipc-li">
                    <span className="ipc-cn ipc-d">{s.name}</span>
                    {x == null ? (
                      <span className="ipc-lv is-nil">{nil(s.proving_x)}</span>
                    ) : (
                      <span className="ipc-lv">{times(x)}</span>
                    )}
                  </span>
                );
              })}
            </ListGroup>
          ) : null,
        )}
        {n > shown.length ? (
          <span className="ipc-li is-more">
            <span className="ipc-cn ipc-d">{`and ${n - shown.length} more`}</span>
          </span>
        ) : null}
        {cp.length ? (
          <ListGroup word={COPIES}>
            {cp.map((c) => (
              <span key={c.id} className="ipc-li">
                <span className="ipc-cn ipc-d">{c.name}</span>
                <span className="ipc-lv">{fmt.pct(c.percent)}</span>
              </span>
            ))}
          </ListGroup>
        ) : null}
      </span>
      <Foot p={p} right="" date={false} />
    </>
  );
}
const ListGroup = ({ word, children }: { word: string; children: ReactNode }) => (
  <>
    <span className="ipc-lh ipc-lab">{word}</span>
    {children}
  </>
);

function modelBack(p: Print, r: Rung): ReactNode {
  const sv = r.serving;
  const name = shortModel(r.model);
  const tps = val(sv.tokens_per_gpu_s);
  const cp = copiesFront(r, modelHand(r)).length ? [] : copies(r);
  let lead: ReactNode;
  if (tps == null)
    lead = (
      <>
        <span className="ipc-lab">Serving, tokens per GPU-second</span>
        <span
          className={cx(
            'ipc-lead is-nil',
            vars({ '--ls': perEngine((em) => nilSize(em, nil(sv.tokens_per_gpu_s), 9.2)) }),
          )}
        >
          {nil(sv.tokens_per_gpu_s)}
        </span>
        <span className="ipc-lab is-wrap">{sv.cause || ''}</span>
      </>
    );
  else {
    const t = fmt.rate(tps);
    lead = (
      <>
        <span className="ipc-lab">Serving writes</span>
        <span className={cx('ipc-lead', vars({ '--ls': perEngine((em) => leadSize(em, t, 17, 0)) }))}>
          <Roll k="tps" t={t} />
        </span>
        <span className="ipc-lab is-wrap">{`tokens per GPU-second${sv.gpus ? `, on ${sv.gpus} × ${sv.gpu_model}` : ''}`}</span>
      </>
    );
  }
  return (
    <>
      <span className="ipc-bh">
        <Name p={p} name={name} max={9.2} room={88.8} two={4.3} />
        <span className="ipc-on">
          <span className="ipc-onl ipc-d">{`${params(r.parameters_total)} parameters, ${r.publisher || ''}`}</span>
        </span>
      </span>
      <span className="ipc-field is-b">{lead}</span>
      <span className="ipc-rows">
        {sv.concurrency ? <Row k="Replies served at once" o={sv.concurrency} f={(x) => String(x)} /> : null}
        {r.parameters_active ? <Row k="Parameters active in a reply" o={r.parameters_active} f={params} /> : null}
        {cp.length ? (
          <ListGroup word={COPIES}>
            {cp.map((c) => (
              <Row key={c.id} k={c.name} o={c.percent} f={fmt.pct} />
            ))}
          </ListGroup>
        ) : (
          <span className="ipc-row">
            <span className="ipc-rk ipc-d">{r.model}</span>
          </span>
        )}
      </span>
      <Foot p={p} right="" date={false} />
    </>
  );
}

/* ---------- a system not run, a pile ---------- */
/* the unprinted side of a card: flat dark stock, and the word that matters as its texture (card.css draws it) */
const Tex = ({ word }: { word: string }) => <span className="ipc-tex" aria-hidden="true" data-t={texture(word)} />;
/* large words fitted on one line or two (fitTwo): the size for each engine, the break chosen alike */
function two(text: string, max: number, room: number, min: number): { size: PerEngine<number>; lines: Two['lines'] } {
  const f = perEngine((em) => fitTwo(em, text, max, room, min));
  return {
    size: mapEngines(f, (x) => x.size),
    lines: agreed(
      mapEngines(f, (x) => x.lines),
      `${text}: where it breaks`,
    ),
  };
}
const Lines = ({ f }: { f: Pick<Two, 'lines'> }) =>
  f.lines.length === 2 ? (
    <>
      {f.lines[0]}
      <br />
      {f.lines[1]}
    </>
  ) : (
    f.lines[0]
  );

function notrunFront(p: Print, d: NotRun): ReactNode {
  const f = two(d.name, 13, 88, 7);
  return (
    <>
      <Tex word="Not run" />
      <Ts cls="ipc-mark" fill="#5b7bff" />
      <span className="ipc-id">
        <span className={cx('ipc-name', vars({ '--ns': f.size }))}>
          <span>
            <Lines f={f} />
          </span>
        </span>
        <span className="ipc-on">
          <span className="ipc-onl ipc-d">Not run</span>
        </span>
      </span>
      <Foot p={p} right="" />
    </>
  );
}
function notrunBack(p: Print, d: NotRun): ReactNode {
  const all = p.w.ip.not_run;
  const same = all.filter((n) => n.reason === d.reason);
  const others = same.filter((n) => n !== d && n.id !== d.id);
  const shown = others.slice(0, others.length > 5 ? 4 : 5);
  const why = two(d.reason, 13, 87, 7);
  /* the cited fact, in the site's words, when its view of the board is loaded; else the others not run for the same
     reason */
  const src = notRunSource(p.w, d);
  return (
    <>
      <span className="ipc-bh">
        <Name p={p} name={d.name} max={9.2} room={88.8} two={4.3} />
        <span className="ipc-on">
          <span className="ipc-chip is-hollow">Not run</span>
        </span>
      </span>
      <span className="ipc-field">
        <span className="ipc-lab">Not run because</span>
        <span className={cx('ipc-why', vars({ '--ls': why.size }))}>
          <span>
            <Lines f={why} />
          </span>
        </span>
        <span className="ipc-lab">{`${same.length} of the ${all.length} not run`}</span>
      </span>
      {src ? (
        <>
          <span className={`ipc-fact${src.density}`}>{src.words}</span>
          {src.at ? <span className="ipc-src">{`Source: ${src.at}`}</span> : null}
        </>
      ) : (
        <span className="ipc-list">
          {shown.length ? <span className="ipc-lh ipc-lab">For the same reason</span> : null}
          {shown.map((n) => (
            <span key={n.id} className="ipc-li">
              <span className="ipc-cn ipc-d">{n.name}</span>
            </span>
          ))}
          {others.length > shown.length ? (
            <span className="ipc-li is-more">
              <span className="ipc-cn ipc-d">{`and ${others.length - shown.length} more`}</span>
            </span>
          ) : null}
        </span>
      )}
      <Foot p={p} right="" date={false} />
    </>
  );
}
function pileFront(d: Pile): ReactNode {
  /* the word of the pile: what its cards have in common ("19 systems not run": NOT RUN; "32 more provers": MORE PROVERS) */
  return (
    <>
      <Tex word={/not run/i.test(d.label) ? 'Not run' : d.label} />
      <Ts cls="ipc-mark" fill="#5b7bff" />
      <span className="ipc-count">{d.count}</span>
      <span className="ipc-plab">{d.label}</span>
    </>
  );
}

/* the print of one side of a full card, or null when the kind has no such side */
export function face(p: Print, side: Side): ReactNode | null {
  const it = p.it;
  switch (it.kind) {
    case 'prover':
      return side === 'front' ? proverFront(p, it.data) : proverBack(p, it.data);
    case 'model':
      return side === 'front' ? modelFront(p, it.data) : modelBack(p, it.data);
    case 'notrun':
      return side === 'front' ? notrunFront(p, it.data) : notrunBack(p, it.data);
    default:
      return side === 'front' ? pileFront(it.data) : null;
  }
}

/* ---------- the same sheet cut down, for a list and the chart ---------- */
export function small(w: World, it: Item, size: Size): { label: string; print: ReactNode } {
  const plate = size === 'plate';
  let name: string;
  let chip: ReactNode = null;
  let open = false;
  let tag: ReactNode = null;
  let label: string;
  let block: ReactNode = null;
  let dark = false;
  let wide: PerEngine<number> = { blink: 62, webkit: 62, gecko: 62 };
  switch (it.kind) {
    case 'prover': {
      const d = it.data;
      const st = standing(w, d);
      const px = val(d.proving_x);
      name = d.name;
      open = !st.passed;
      chip = <Chip st={st} />;
      label = `${d.name}, ${st.word}`;
      wide = w.miniWide;
      if (px == null) block = <span className="ipc-mn is-nil">{nil(d.proving_x)}</span>;
      else {
        const t = sig(px);
        const all = wide;
        wide = perEngine((em, e) => Math.max(all[e], miniNeed(em, t)));
        block = (
          <span className="ipc-mn">
            {t}
            <small>×</small>
          </span>
        );
        label += `, proving one reply costs ${times(px)} serving it`;
      }
      break;
    }
    case 'model':
      name = shortModel(it.data.model);
      tag = <span className="ipc-d">{`${params(it.data.parameters_total)} parameters`}</span>;
      label = name;
      break;
    case 'notrun':
      name = it.data.name;
      dark = true;
      label = `${it.data.name}, not run`;
      break;
    default:
      name = `${it.data.count} ${it.data.label}`;
      dark = true;
      label = name;
  }
  const max = plate ? 17 : 19;
  const fits = perEngine((em, e) => {
    const room = plate ? 106 : it.kind === 'prover' ? 172 - wide[e] - 16 : dark ? 116 : 150;
    return smallName(em, name, room, max, plate || (!chip && !tag));
  });
  const lines = agreed(
    mapEngines(fits, (f) => (f.two ? f.lines : null)),
    `${name}: on one line or two`,
  );
  const nf = vars({ '--nf': mapEngines(fits, (f) => f.size) });
  const nm = lines ? (
    <span className={cx('ipc-name is-two', nf)}>
      {lines.length === 2 ? (
        <>
          {lines[0]}
          <br />
          {lines[1]}
        </>
      ) : (
        lines[0]
      )}
    </span>
  ) : (
    <span className={cx('ipc-name', nf)}>{name}</span>
  );
  const mw = ENGINES.some((e) => wide[e] !== 62) && vars({ '--mw': mapEngines(wide, (x) => `${x}px`) });
  if (plate)
    return {
      label,
      print: (
        <>
          <span className={`ipc-edge${open ? ' is-open' : ''}${dark ? ' is-dark' : ''}`} />
          <span className="ipc-pb">
            {nm}
            {chip}
            {tag}
          </span>
        </>
      ),
    };
  if (it.kind === 'prover')
    return {
      label,
      print: (
        <>
          <span className={cx(`ipc-mf${open ? ' is-open' : ''}`, mw)}>{block}</span>
          <span className="ipc-mb">
            {nm}
            {chip}
          </span>
        </>
      ),
    };
  if (it.kind === 'model')
    return {
      label,
      print: (
        <>
          <span className="ipc-mf is-model" />
          <span className="ipc-mb">
            {nm}
            {tag}
          </span>
        </>
      ),
    };
  return {
    label,
    print: (
      <>
        {dark ? (
          <span className="ipc-mf is-dark">
            <Ts cls="ipc-mmark" fill="#5b7bff" />
          </span>
        ) : null}
        <span className="ipc-mb">
          {nm}
          {chip}
          {tag}
        </span>
      </>
    ),
  };
}
