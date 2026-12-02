/* What a model's card prints on each side: how much serving one reply takes, the provers run on it, its copies. */
import type { Rung, System } from '../../data/ip';
import { fmt, params, plural, times } from '../../lib/format';
import { em } from '../../lib/measure';
import { formatted } from './figure';
import { leadSize, nilSize } from './fit';
import { backName, type FittedName, frontName } from './prover';
import { COPIES, type Copy, causeOf, copies, NIL, shortModel, splitUnit, val } from './read';
import { type FigRow, figRow } from './row';
import type { Size } from './types';

/* a model's hand, by standing, as many as the sheet holds: a heading takes a line, the rest is counted */
function modelHand(r: Rung): { n: number; p: number; shown: System[]; lines: number } {
  const n = r.systems.length;
  const p = r.systems.filter((s) => s.passed).length;
  const order = [...r.systems].sort(
    (a, b) => Number(b.passed) - Number(a.passed) || (a.position || 1e9) - (b.position || 1e9),
  );
  const all = (p ? 1 : 0) + (p < n ? 1 : 0) + n;
  if (all <= 6) return { n, p, shown: order, lines: all };
  /* six lines: a line is kept for "and N more" */
  const shown: System[] = [];
  let lines = 1;
  let lastPassed: boolean | null = null;
  for (const s of order) {
    const need = (s.passed !== lastPassed ? 1 : 0) + 1;
    if (lines + need > 6) break;
    lines += need;
    lastPassed = s.passed;
    shown.push(s);
  }
  return { n, p, shown, lines };
}
/* the standard copies stand under a short hand, on the front; under a long one they go to the other side */
function copiesFront(r: Rung, hand: { lines: number }): Copy[] {
  const c = copies(r);
  return c.length && hand.lines + c.length + 1 <= 8 ? c : [];
}

/* the lead of a side: a numeral and its unit at a fitted size, or the words where it would stand */
export type ServingLead =
  | { at: 'nil'; label: string; words: string; size: number; cause: string }
  | { at: 'figure'; label: string; numeral: string; unit: string; size: number; after: string };
type ListRow = { id: string; name: string; value: string; nil: boolean };
export type ListGroup = { word: string; rows: ListRow[] };

type ModelFrontView = {
  kind: string;
  name: FittedName;
  params: string;
  count: string;
  lead: ServingLead;
  sides: FigRow | null;
  /* the provers by standing, then how many more there are, then the copies */
  groups: ListGroup[];
  more: string | null;
  copies: ListGroup | null;
};
export function modelFront(r: Rung, size: Size): ModelFrontView {
  const sv = r.serving;
  const g = val(sv.gpu_s);
  const hand = modelHand(r);
  const { n, p, shown } = hand;
  let lead: ServingLead;
  if (g == null)
    lead = {
      at: 'nil',
      label: 'Serving one reply',
      words: NIL,
      size: nilSize(NIL, 15),
      cause: causeOf(sv.gpu_s, sv.cause),
    };
  else {
    const [numeral, unit] = splitUnit(fmt.gpus(g));
    const fit = leadSize(numeral, 28, 0.2 + em(unit) * 0.44);
    lead = { at: 'figure', label: 'Serving one reply takes', numeral, unit, size: fit, after: '' };
  }
  /* the two sides of serving are printed when the board holds a figure for one of them */
  const texts = [formatted(sv.prompt_gpu_s, fmt.gpus), formatted(sv.reply_gpu_s, fmt.gpus)] as const;
  const row = (s: System): ListRow => {
    const x = val(s.proving_x);
    return { id: s.id, name: s.name, value: x == null ? NIL : times(x), nil: x == null };
  };
  const groups: ListGroup[] = [
    { word: 'Passed', rows: shown.filter((s) => s.passed).map(row) },
    { word: 'Not passed yet', rows: shown.filter((s) => !s.passed).map(row) },
  ];
  const cp = copiesFront(r, hand).map((c) => ({ id: c.id, name: c.name, value: fmt.pct(c.percent), nil: false }));
  return {
    kind: `Model, ${r.publisher || ''}`,
    name: frontName(shortModel(r.model)),
    params: `${params(r.parameters_total)} parameters`,
    count: n ? `${plural(n, 'prover')}, ${p} passed` : 'No prover run yet',
    lead,
    sides: texts.some((x) => x != null)
      ? figRow(
          [
            { k: 'ps', part: 'ps', label: 'Reading the prompt', text: texts[0], cause: causeOf(sv.prompt_gpu_s, null) },
            { k: 'rs', part: 'rs', label: 'Writing the reply', text: texts[1], cause: causeOf(sv.reply_gpu_s, null) },
          ],
          38,
          size,
        )
      : null,
    groups: groups.filter((x) => x.rows.length),
    more: n > shown.length ? `and ${n - shown.length} more` : null,
    copies: cp.length ? { word: COPIES, rows: cp } : null,
  };
}

/* a row of the back: a name and its value */
type RowValue = { at: 'nil'; words: string } | { at: 'figure'; numeral: string; unit: string };
export type ServingRow = { k: string; value: RowValue };
/* the back: the rows of serving, then the copies (those not on the front), or the model's full name */
type ModelBackView = {
  name: FittedName;
  line: string;
  lead: ServingLead;
  rows: ServingRow[];
  copies: ServingRow[];
  model: string;
};
export function modelBack(r: Rung): ModelBackView {
  const sv = r.serving;
  const tps = val(sv.tokens_per_gpu_s);
  let lead: ServingLead;
  if (tps == null)
    lead = {
      at: 'nil',
      label: 'Serving, tokens per GPU-second',
      words: NIL,
      size: nilSize(NIL, 9.2),
      cause: causeOf(sv.tokens_per_gpu_s, sv.cause),
    };
  else {
    const numeral = fmt.rate(tps);
    const on = sv.gpus ? `, on ${sv.gpus} × ${sv.gpu_model}` : '';
    const after = `tokens per GPU-second${on}`;
    lead = { at: 'figure', label: 'Serving writes', numeral, unit: '', size: leadSize(numeral, 17, 0), after };
  }
  const figure = (x: number | null, f: (x: number) => string): RowValue => {
    if (x == null) return { at: 'nil', words: NIL };
    const [numeral, unit] = splitUnit(f(x));
    return { at: 'figure', numeral, unit };
  };
  const rows: ServingRow[] = [];
  if (sv.concurrency) rows.push({ k: 'Replies served at once', value: figure(sv.concurrency, String) });
  if (r.parameters_active) rows.push({ k: 'Parameters active in a reply', value: figure(r.parameters_active, params) });
  const front = copiesFront(r, modelHand(r)).length > 0;
  return {
    name: backName(shortModel(r.model)),
    line: `${params(r.parameters_total)} parameters, ${r.publisher || ''}`,
    lead,
    rows,
    copies: front ? [] : copies(r).map((c) => ({ k: c.name, value: figure(c.percent, fmt.pct) })),
    model: r.model,
  };
}
