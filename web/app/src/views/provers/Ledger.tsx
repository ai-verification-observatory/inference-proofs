/* Side by side: the ledger between the two cards, one row a quantity (./ledger.ts). A row is the same thing as a part of
   both cards: pointing at it, or reaching it with the keys, marks the two cards. The rows take the focus in turn: one
   is in the tab order, the arrows move along them. */
import { type RefObject, useRef } from 'react';
import { ink, useCardWorld } from '../../card';
import { shortModel } from '../../card/model';
import { A } from '../../frame/link';
import { gradeInk, Standing } from '../../frame/pieces';
import { assertNever } from '../../lib/assert';
import { splitFig } from '../../lib/format';
import { vars } from '../../lib/vars';
import { clamp, SITE } from './model';
import { inked, NilFig } from './parts';
import type { Row, Value } from './rows';

/* the part a row marks on the cards: none for the models */
const partOf = (r: Row): string | null => (r.kind === 'values' && r.part !== 'model' ? r.part : null);

export function Ledger({
  rows,
  none,
  inkOf,
  lit,
  rove,
  onRove,
  mark,
  tableRef,
}: {
  rows: Row[];
  /* no prover laid yet: the names of the rows on their rules, nothing to point at */
  none: boolean;
  /* the ink of the one model the two provers share, else null */
  inkOf: string | null;
  /* the part pointed at on a card */
  lit: string | null;
  /* the row in the tab order */
  rove: string | null;
  onRove: (k: string) => void;
  /* the part to mark on the cards (now: without the delay of a pointer passing over) */
  mark: (part: string | null, now?: boolean) => void;
  tableRef: RefObject<HTMLTableElement | null>;
}) {
  const els = useRef(new Map<string, HTMLTableRowElement>());
  const tabbed = rows.filter((r) => r.kind === 'values').map((r) => r.k);
  const step = (k: string, d: 1 | -1): void => {
    const n = tabbed[clamp(0, tabbed.indexOf(k) + d, tabbed.length - 1)];
    if (!n) return;
    onRove(n);
    els.current.get(n)?.focus();
  };
  return (
    <table
      className={`provers-ledger${none ? ' is-none' : ''}${inkOf ? ` ${inked(inkOf)}` : ''}`}
      aria-label="The two provers, one quantity a row"
      aria-hidden={none ? 'true' : undefined}
      ref={tableRef}
      onPointerLeave={() => mark(null)}
      onBlur={(e) => {
        if (!tableRef.current?.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) mark(null);
      }}
    >
      <tbody>
        {rows.map((r) => (
          <tr
            key={r.k}
            ref={(el) => {
              if (el) els.current.set(r.k, el);
              else els.current.delete(r.k);
            }}
            className={rowCls(r, lit)}
            tabIndex={tabOf(r, none, rove)}
            data-part={r.part}
            data-k={r.k}
            onPointerEnter={() => mark(partOf(r))}
            onFocus={(e) => {
              if (e.target === e.currentTarget && e.currentTarget.matches(':focus-visible')) mark(partOf(r), true);
            }}
            onKeyDown={(e) => {
              if (r.kind === 'whole' || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
              e.preventDefault();
              e.stopPropagation();
              step(r.k, e.key === 'ArrowDown' ? 1 : -1);
            }}
          >
            {r.kind === 'whole' ? <WholeCells r={r} /> : <ValueCells r={r} />}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* a row of values takes the focus (one of them in the tab order); a whole row, or a ledger with no prover, none */
function tabOf(r: Row, none: boolean, rove: string | null): 0 | -1 | undefined {
  if (r.kind === 'whole' || none) return undefined;
  return r.k === rove ? 0 : -1;
}

function rowCls(r: Row, lit: string | null): string {
  const on = lit != null && r.part === lit ? ' is-lit' : '';
  if (r.kind === 'whole') return `provers-row is-whole${on}`;
  return `provers-row${r.ends ? ' is-ends' : ''}${r.sep ? ' is-sep' : ''}${on}`;
}

/* the one model of the two, across the row */
function WholeCells({ r }: { r: Extract<Row, { kind: 'whole' }> }) {
  const w = useCardWorld();
  return (
    <td colSpan={3}>
      <span className="label">{r.both ? 'Both on' : 'On'}</span>{' '}
      <A className={`provers-chip inkband ${inked(ink(w, r.rung))}`} href={`/m/${r.rung.id}`}>
        {shortModel(r.rung.model)}
      </A>
    </td>
  );
}

/* a quantity: the two values on either side of its name, and what stands under them */
function ValueCells({ r }: { r: Extract<Row, { kind: 'values' }> }) {
  return (
    <>
      <td className="provers-va" data-cell={`${r.k}:a`}>
        {r.a ? <CellValue v={r.a.v} bar={r.a.bar} /> : null}
      </td>
      <th className="provers-k label" scope="row">
        {r.name}
      </th>
      <td className="provers-vb" data-cell={`${r.k}:b`}>
        {r.b ? <CellValue v={r.b.v} bar={r.b.bar} /> : null}
      </td>
      <Under under={r.under} />
    </>
  );
}

function Under({ under }: { under: Extract<Row, { kind: 'values' }>['under'] }) {
  switch (under.kind) {
    case 'none':
      return null;
    case 'models':
      return (
        <td className="provers-under" colSpan={3}>
          <A className="lnk" href="/rules/order">
            {SITE.models}
          </A>
        </td>
      );
    case 'miss':
      return (
        <td className="provers-under" colSpan={3}>
          {under.list.map((s) => (
            <span key={s.id} className="provers-miss" data-cell={`standing:u-${s.id}`}>
              <b>{s.name}</b>
              {` ${s.text}`}
            </span>
          ))}
        </td>
      );
    default:
      return assertNever(under);
  }
}

/* a value of a cell: a figure whose numeral rolls when it changes, a word, or the row's own piece */
function CellValue({ v, bar }: { v: Value; bar: number | null }) {
  const w = useCardWorld();
  switch (v.kind) {
    case 'nil':
      return <NilFig word={v.word} />;
    case 'chip':
      return (
        <A className={`provers-chip inkband ${inked(ink(w, v.rung))}`} href={`/m/${v.rung.id}`}>
          {shortModel(v.rung.model)}
        </A>
      );
    case 'standing':
      return <Standing passed={v.s.passed} standing={v.s.standing} />;
    case 'grade':
      return (
        <>
          <span className="provers-grade">{v.c.grade}</span>
          <i className={`cell ${gradeInk(v.c) || 'is-hollow'}`} aria-hidden="true" />
        </>
      );
    case 'fig':
      return (
        <>
          <RollFig text={v.t} />
          {bar == null ? null : <i className={`provers-bar ${vars({ '--f': bar.toFixed(4) })}`} aria-hidden="true" />}
        </>
      );
    default:
      return assertNever(v);
  }
}

/* a figure whose numeral rolls (./sideMoves.ts): keyed by its text, a numeral rolled by hand is never drawn again by
   React */
function RollFig({ text }: { text: string }) {
  const f = splitFig(text);
  return (
    <span className="fig">
      <b key={f.num} data-roll="">
        {f.num}
      </b>
      {f.times ? <i className="x">×</i> : null}
      {!f.times && f.unit ? <i>{f.unit}</i> : null}
    </span>
  );
}
