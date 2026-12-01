/* Side by side (js/provers.js `side`): two cards and a ledger between them, one row a quantity, one unit a quantity.
   A place left empty is a list to choose from ('-' in the address); "Change prover" opens the list of every other
   prover (the other side's swaps the two); the two cards turn together (?back=1, f). A row is the same thing as a part
   of both cards: pointing at one marks the other.

   Layout: two cards in hand and a ledger between need room; when the ledger would have under 27.5rem the cards go above
   it in their small form. The browser decides it (provers.css, the container "side"): a place holds its card in both
   forms, and the one of the other form is not displayed, so the first frame is right at every size. What the view does
   differently in the small form (a click on a card opens its page, nothing is marked on a card) reads the form from the
   page (narrowNow()). */
import { getRouteApi } from '@tanstack/react-router';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prover } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { useKeys } from '../../app/keys';
import { useLayout } from '../../app/layout';
import { reveal, roll } from '../../app/motion';
import { back, go } from '../../app/nav';
import { frame } from '../../app/store';
import {
  Card,
  type CardHandle,
  type Side as CardSide,
  flight,
  ink,
  partSide,
  standing,
  useCardWorld,
} from '../../card';
import { A } from '../../frame/link';
import { ProverCard } from '../../frame/ProverCard';
import { gradeInk, Standing, TurnIcon } from '../../frame/pieces';
import { splitFig } from '../../lib/format';
import { reduced } from '../../lib/media';
import { vars } from '../../lib/vars';
import { sideHref } from './def';
import { clamp, ledgerRows, missing, type Row, SITE, short, type Value } from './model';
import { Chev, fam, inked, NilFig, type Option, Top, usePicker } from './parts';

const route = getRouteApi('/side/{-$a}/{-$b}');
const rootApi = getRouteApi('__root__');
type K = 'a' | 'b';
const other = (k: K): K => (k === 'a' ? 'b' : 'a');
/* a place's card in hand and its small card: the page shows one of them (provers.css) */
type Shown = { hand?: CardHandle | null; mini?: CardHandle | null };
const shownCard = (c: Shown): CardHandle | null =>
  [c.hand, c.mini].find((h) => !!h?.el && h.el.getClientRects().length > 0) ?? null;

/* the form the page is in, as provers.css set it: the small cards over the ledger, or the two in hand */
function narrowNow(root: HTMLElement): boolean {
  const inner = root.querySelector('.provers-sidei');
  return !!inner && Number.parseFloat(getComputedStyle(inner).getPropertyValue('--provers-narrow')) > 0;
}

export function Side() {
  const { p } = route.useLoaderData();
  const { board: B } = rootApi.useLoaderData();
  const w = useCardWorld();
  const [from] = useState(() => frame().from);
  const [narrow, setNarrow] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const led = useRef<HTMLDivElement>(null);
  /* each place's card in its two forms; the one displayed is the one that moves */
  const handles = useRef<Record<K, Shown>>({ a: {}, b: {} });
  const sys = (k: K): BoardSystem | null => {
    const id = p[k];
    return id ? B.system(id) : null;
  };
  const sa = sys('a');
  const sb = sys('b');
  const wantSide: CardSide = p.back ? 'back' : 'front';
  /* the address with a prover laid on one side: the other side's swaps */
  const to = (k: K, id: string): string => {
    const o = { a: p.a, b: p.b };
    o[k] = id;
    if (o[other(k)] === id) o[other(k)] = p[k];
    return sideHref(o.a, o.b, p.back);
  };
  const turn = (): void => {
    go(sideHref(p.a, p.b, !p.back), { replace: true });
  };

  /* ---------- the part pointed at: a row marks both cards, turning each to the side that prints it ---------- */
  const [marking, setMarking] = useState<{ part: string | null; sides: Record<K, CardSide | null> }>({
    part: null,
    sides: { a: null, b: null },
  });
  const [lit, setLit] = useState<string | null>(null);
  const timer = useRef(0);
  const sideOf = (k: K): CardSide => marking.sides[k] ?? wantSide;
  const mark = (part: string | null, now = false): void => {
    clearTimeout(timer.current);
    const run = (): void => {
      setMarking((m) => {
        if (!part) return { part: null, sides: { a: null, b: null } };
        const sides = { ...m.sides };
        for (const k of ['a', 'b'] as const) {
          const s = sys(k);
          if (!s || narrow) continue;
          const up = m.sides[k] ?? wantSide;
          const sd = partSide(w, { kind: 'prover', data: s }, part, up, 'hand');
          if (sd) sides[k] = sd;
        }
        return { part, sides };
      });
    };
    if (now || !part) run();
    else timer.current = window.setTimeout(run, 150);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  /* ---------- a change of address: what was there, read before it is drawn again ---------- */
  const shown = useRef(p);
  const before = useRef<{
    same: boolean;
    pick: string | null;
    turned: boolean;
    rolls: Map<string, string>;
    texts: Map<string, string>;
    had: Record<K, boolean>;
  } | null>(null);
  if (shown.current !== p && typeof document !== 'undefined') {
    const was = shown.current;
    shown.current = p;
    const at = document.activeElement;
    const rolls = new Map<string, string>();
    const texts = new Map<string, string>();
    for (const n of led.current?.querySelectorAll<HTMLElement>('[data-cell]') ?? []) {
      const k = n.dataset.cell ?? '';
      texts.set(k, n.textContent ?? '');
      const r = n.querySelector<HTMLElement>('[data-roll]');
      if (r) rolls.set(k, r.dataset.t ?? r.textContent ?? '');
    }
    before.current = {
      same: was.a === p.a && was.b === p.b,
      pick: at instanceof HTMLElement ? (at.dataset.pick ?? null) : null,
      turned: !!at?.classList.contains('provers-turn'),
      rolls,
      texts,
      had: { a: !!was.a, b: !!was.b },
    };
    clearTimeout(timer.current);
    if (marking.part || marking.sides.a || marking.sides.b) setMarking({ part: null, sides: { a: null, b: null } });
  }
  useLayoutEffect(() => {
    const b = before.current;
    before.current = null;
    const r = root.current;
    if (!b || !r) return;
    if (b.same) return;
    const quiet = reduced() || frame().still;
    /* a card laid in a place that was empty comes in from beside it */
    if (!quiet)
      for (const k of ['a', 'b'] as const) {
        const h = shownCard(handles.current[k]);
        const box = r.querySelector(`[data-slot="${k}"]`)?.getBoundingClientRect();
        if (!h?.el || !box || b.had[k] || !p[k]) continue;
        if (box.width)
          flight(h, new DOMRect(box.left + (k === 'a' ? -60 : 60), box.top + 20, h.el.offsetWidth, h.el.offsetHeight));
      }
    /* what changed says so: numerals roll, words come up */
    if (!quiet)
      for (const c of led.current?.querySelectorAll<HTMLElement>('[data-cell]') ?? []) {
        const k = c.dataset.cell ?? '';
        const n = c.querySelector<HTMLElement>('[data-roll]');
        const was = b.rolls.get(k);
        if (n && was != null && was !== n.textContent) {
          const now = n.textContent ?? '';
          n.textContent = was;
          roll(n, now);
        } else if (b.texts.has(k) && b.texts.get(k) !== c.textContent && c.firstElementChild)
          c.animate(
            [
              { opacity: 0, transform: 'translateY(5px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 240, easing: 'cubic-bezier(.22,.82,.24,1)' },
          );
      }
    const focus = (sel: string): void => {
      const n = r.querySelector<HTMLElement>(sel);
      if (n) {
        try {
          n.focus({ preventScroll: true });
        } catch {
          /* gone */
        }
      }
    };
    if (b.pick) focus(`[data-pick="${b.pick}"]`);
    else if (b.turned) focus('.provers-turn');
    else if (!r.contains(document.activeElement)) focus('.provers-slot:not(.is-empty) .ipc, .provers-choose .ipc');
  }, [p]);

  /* ---------- the first drawing: measured, then revealed ---------- */
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the view is mounted
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    setNarrow(narrowNow(r));
    if (fam(from) == null)
      reveal(r.querySelectorAll('.provers-ttl > *, .provers-choose, .provers-row, .provers-acts'), {
        stagger: 14,
        y: 6,
      });
    else reveal(r.querySelectorAll('.provers-choose, .provers-row, .provers-acts'), { stagger: 12, y: 6 });
  }, []);
  /* the window changed size: the page may be in the other form (the browser changed it over); a card marked in one form
     is not marked in the other (js/provers.js drew both places afresh) */
  useLayout(() => {
    const r = root.current;
    if (r) setNarrow(narrowNow(r));
  });
  const formWas = useRef(narrow);
  useEffect(() => {
    if (formWas.current === narrow) return;
    formWas.current = narrow;
    setMarking({ part: null, sides: { a: null, b: null } });
    setLit(null);
  }, [narrow]);

  useKeys({
    f: () => {
      if (sa || sb) turn();
      return undefined;
    },
    // biome-ignore lint/correctness/noComponentHookFactories: a key's name, not a component
    Escape: () => {
      back();
      return undefined;
    },
  });

  /* ---------- the ledger ---------- */
  const none = !sa && !sb;
  const rows = ledgerRows(B.ip, sa, sb);
  const one = !!sa && !!sb && sa.rungRef === sb.rungRef;
  const tabbed = rows.filter((r) => !r.whole).map((r) => r.k);
  const [roving, setRoving] = useState<string | null>(null);
  const rove = roving && tabbed.includes(roving) && !none ? roving : (tabbed[0] ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the keys start again at the first row with other provers
  useEffect(() => setRoving(null), [p.a, p.b]);
  const turnLabel = sa && sb ? 'Turn both' : 'Turn over';

  return (
    <div className="page provers provers-sidev" ref={root}>
      {/* the page's form is read here, from the page's width and the window's (provers.css --provers-narrow) */}
      <div className="provers-sidei">
        <Top
          at="side"
          from={from}
          title={(h1) => (
            <h1 {...h1} className="h1">
              Side by side
            </h1>
          )}
          before={
            <button
              type="button"
              className="btn provers-turn"
              hidden={!(sa || sb)}
              aria-pressed={p.back ? 'true' : 'false'}
              onClick={turn}
            >
              <TurnIcon />
              <span>{turnLabel}</span>
            </button>
          }
        />
        <div className="provers-pair">
          <Slot
            k="a"
            s={sa}
            o={sb}
            narrow={narrow}
            side={sideOf('a')}
            markPart={marking.part}
            handles={handles.current.a}
            to={to}
            turn={turn}
            light={setLit}
            many={B.systems.length > 1}
          />
          <div
            className={`provers-ledger${none ? ' is-none' : ''}${one && sa ? ` ${inked(ink(w, sa.rungRef))}` : ''}`}
            role="table"
            aria-label="The two provers, one quantity a row"
            aria-hidden={none ? 'true' : undefined}
            ref={led}
            onPointerOver={(e) => {
              const r = e.target instanceof Element ? e.target.closest<HTMLElement>('.provers-row') : null;
              if (r?.dataset.part && r.dataset.part !== 'model') mark(r.dataset.part);
              else mark(null);
            }}
            onPointerLeave={() => mark(null)}
            onFocus={(e) => {
              const r = e.target instanceof Element ? e.target.closest<HTMLElement>('.provers-row') : null;
              if (r?.matches(':focus-visible'))
                mark(r.dataset.part && r.dataset.part !== 'model' ? r.dataset.part : null, true);
            }}
            onBlur={(e) => {
              if (!led.current?.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) mark(null);
            }}
            onKeyDown={(e) => {
              const r = e.target instanceof Element ? e.target.closest<HTMLElement>('.provers-row[tabindex]') : null;
              if (!r || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
              const list = [...(led.current?.querySelectorAll<HTMLElement>('.provers-row[tabindex]') ?? [])];
              const n = list[clamp(0, list.indexOf(r) + (e.key === 'ArrowDown' ? 1 : -1), list.length - 1)];
              e.preventDefault();
              e.stopPropagation();
              if (!n) return;
              setRoving(n.dataset.k ?? null);
              n.tabIndex = 0;
              n.focus();
            }}
          >
            {rows.map((r) => (
              <LedgerRow key={r.k} r={r} a={sa} b={sb} none={none} lit={lit} rove={rove} />
            ))}
          </div>
          <Slot
            k="b"
            s={sb}
            o={sa}
            narrow={narrow}
            side={sideOf('b')}
            markPart={marking.part}
            handles={handles.current.b}
            to={to}
            turn={turn}
            light={setLit}
            many={B.systems.length > 1}
          />
        </div>
      </div>
    </div>
  );
}

/* ---------- a place: a card and its two buttons, or the list to choose from ---------- */
function Slot({
  k,
  s,
  o,
  narrow,
  side,
  markPart,
  handles,
  to,
  turn,
  light,
  many,
}: {
  k: K;
  s: BoardSystem | null;
  /* the prover of the other place */
  o: BoardSystem | null;
  narrow: boolean;
  side: CardSide;
  markPart: string | null;
  handles: Shown;
  to: (k: K, id: string) => string;
  turn: () => void;
  light: (part: string | null) => void;
  many: boolean;
}) {
  const { board: B } = rootApi.useLoaderData();
  const lo = useRef<HTMLDivElement>(null);
  /* the models, the one of the prover already laid first: its neighbours on the same model are the ones a reader compares */
  const rungsFirst = (id: string | null) => {
    const x = id ? B.system(id) : null;
    return x ? [x.rungRef, ...B.rungs.filter((r) => r !== x.rungRef)] : B.rungs;
  };
  /* every prover but the one of this side, the model of the other side first */
  const options = (): Option[] => {
    const out: Option[] = [];
    const skip = s?.id ?? null;
    for (const r of rungsFirst(o?.id ?? skip)) {
      const list = r.systems.filter((x) => x.id !== skip);
      if (!list.length) continue;
      out.push({ group: short(r.model) });
      for (const x of list) {
        const bs = B.system(x.id);
        if (bs) out.push({ id: x.id, node: <Card kind="prover" data={bs} size="mini" live={false} /> });
      }
    }
    return out;
  };
  const pk = usePicker({
    options,
    onPick: (id) => go(to(k, id)),
    cards: true,
    up: !narrow,
    label: 'Change the prover on this side',
  });
  /* the first place to fill takes the cards of the table (each travels to its small card here, and home again): a small
     card out of sight in its list is no place to travel to */
  const second = k === 'b' || !!o;
  /* the cards keyed: the first place's, or the second's once the first holds a prover */
  const keys = k === 'a' || !!o;
  useLayoutEffect(() => {
    const box = lo.current;
    if (!box) return;
    const b = box.getBoundingClientRect();
    for (const c of box.querySelectorAll<HTMLElement>('.ipc')) {
      const r = c.getBoundingClientRect();
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1) delete c.dataset.key;
    }
  });

  if (!s) {
    return (
      <div className="provers-slot is-empty" data-slot={k}>
        <div className="provers-choose empty">
          <span className="d">{second ? 'Choose a second prover' : 'Choose a prover'}</span>
          <div className="provers-lo scroll" ref={lo}>
            {rungsFirst(o?.id ?? null).map((r) => {
              const l = r.systems.filter((x) => x.id !== o?.id);
              if (!l.length) return null;
              return (
                <Fragment key={r.id}>
                  <div className="provers-lg label">{short(r.model)}</div>
                  {l.map((x) => {
                    const bs = B.system(x.id);
                    return bs ? (
                      <Card
                        key={x.id}
                        kind="prover"
                        data={bs}
                        size="mini"
                        data-key={keys ? `card:${x.id}` : undefined}
                        onClick={(e) => go(to(k, x.id), { from: e.currentTarget })}
                      />
                    ) : null;
                  })}
                </Fragment>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="provers-slot" data-slot={k}>
      {/* the card in hand: a click turns it; in the small form (provers.css), a small card that opens its page */}
      <ProverCard
        system={s}
        size="hand"
        side={side}
        mark={narrow ? null : markPart}
        open={false}
        ref={(h) => {
          handles.hand = h;
        }}
        onClick={() => turn()}
        onPart={(part) => light(part)}
      />
      <ProverCard
        system={s}
        size="mini"
        side="front"
        open={false}
        ref={(h) => {
          handles.mini = h;
        }}
        onClick={(e) => go(prover(s.id), { from: e.currentTarget })}
      />
      <div className="provers-acts">
        <A
          className="btn provers-open"
          href={prover(s.id)}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
            e.preventDefault();
            e.stopPropagation();
            go(prover(s.id), { from: shownCard(handles)?.el ?? null });
          }}
        >
          {`Open ${s.name}`}
        </A>
        {many ? (
          <span className="provers-pick">
            <button type="button" className="btn provers-change" data-pick={k} {...pk.button}>
              Change prover
              <Chev />
            </button>
            {pk.list}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- a row of the ledger ---------- */
function LedgerRow({
  r,
  a,
  b,
  none,
  lit,
  rove,
}: {
  r: Row;
  a: BoardSystem | null;
  b: BoardSystem | null;
  none: boolean;
  lit: string | null;
  rove: string | null;
}) {
  const w = useCardWorld();
  const isLit = !!lit && r.part === lit;
  if (r.whole)
    return (
      <div className={`provers-row is-whole${isLit ? ' is-lit' : ''}`} role="row" data-part={r.part} data-k={r.k}>
        <span role="cell">
          <span className="label">{r.whole.both ? 'Both on' : 'On'}</span>{' '}
          <A className={`provers-chip inkband ${inked(ink(w, r.whole.rung))}`} href={`/m/${r.whole.rung.id}`}>
            {short(r.whole.rung.model)}
          </A>
        </span>
      </div>
    );
  const va = a && r.get ? r.get(a) : null;
  const vb = b && r.get ? r.get(b) : null;
  const na = va && 'n' in va ? va.n : null;
  const nb = vb && 'n' in vb ? vb.n : null;
  const mx = r.bar && na != null && nb != null ? Math.max(na, nb) : 0;
  const cls = `provers-row${r.ends ? ' is-ends' : ''}${r.sep ? ' is-sep' : ''}${isLit ? ' is-lit' : ''}`;
  return (
    <div className={cls} role="row" tabIndex={none ? undefined : r.k === rove ? 0 : -1} data-part={r.part} data-k={r.k}>
      <span className="provers-va" role="cell" data-cell={`${r.k}:a`}>
        <CellValue v={va} bar={mx && na != null ? na / mx : null} />
      </span>
      <span className="provers-k label" role="rowheader">
        {r.name}
      </span>
      <span className="provers-vb" role="cell" data-cell={`${r.k}:b`}>
        <CellValue v={vb} bar={mx && nb != null ? nb / mx : null} />
      </span>
      {r.under && 'models' in r.under ? (
        <span className="provers-under">
          <A className="lnk" href="/rules/order">
            {SITE.models}
          </A>
        </span>
      ) : null}
      {r.under && 'miss' in r.under && r.under.miss.length ? (
        <span className="provers-under">
          {r.under.miss.map((s) => (
            <span key={s.id} className="provers-miss" data-cell={`standing:u-${s.id}`}>
              <b>{s.name}</b>
              {` ${missing(s, standing(w, s))}`}
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}
/* a value of a cell: a figure whose numeral rolls when it changes, a word, or the row's own piece */
function CellValue({ v, bar }: { v: Value | null; bar: number | null }) {
  const w = useCardWorld();
  if (!v) return null;
  if ('nil' in v) return <NilFig word={v.nil} />;
  if ('chip' in v)
    return (
      <A className={`provers-chip inkband ${inked(ink(w, v.chip))}`} href={`/m/${v.chip.id}`}>
        {short(v.chip.model)}
      </A>
    );
  if ('standing' in v) return <Standing passed={v.standing.passed} standing={v.standing.standing} />;
  if ('grade' in v)
    return (
      <>
        <span className="provers-grade">{v.grade.grade}</span>
        <i className={`cell ${gradeInk(v.grade) || 'is-hollow'}`} aria-hidden="true" />
      </>
    );
  const f = splitFig(v.t);
  return (
    <>
      <span className="fig">
        {/* keyed by its text: a numeral rolled by hand is never drawn again by React */}
        <b key={f.num} data-roll="">
          {f.num}
        </b>
        {f.times ? <i className="x">×</i> : f.unit ? <i>{f.unit}</i> : null}
      </span>
      {bar != null ? <i className={`provers-bar ${vars({ '--f': bar.toFixed(4) })}`} aria-hidden="true" /> : null}
    </>
  );
}
