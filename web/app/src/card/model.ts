/* The card's reading of the record: every word and every size a card prints, as pure functions of the data (a port of
   the functions of js/card.js, case for case). Nothing here touches the DOM; the widths are lib/measure.ts's, so the
   server and the browser set a card alike. Every figure is read or computed from the record passed in; one quantity
   keeps one unit on every card (MB, s, GPU-h, GPU-s, %). */
import type { Check, Criterion, Figure, IP, NotRun, Rung, System } from '../data/ip';
import type { Note } from '../data/note';
import type { View } from '../data/view';
import { nb, nth, params as paramsOf, plural, sig, times } from '../lib/format';
import { agreed, type Em, type PerEngine, perEngine } from '../lib/measure';

export { fmt, nth, plural } from '../lib/format';

/* ---------- the kinds, the sizes, the sides ---------- */
export type Kind = 'prover' | 'model' | 'notrun' | 'pile';
export type Size = 'hand' | 'table' | 'mini' | 'plate';
export type Side = 'front' | 'back';
/* a system as a view holds it: with its model (app/board.ts) or as stored */
export type Sys = System & { rungRef?: Rung };
/* a pile: '19 systems not run', '32 more provers' */
export type Pile = { count: number; label: string };
export type Item =
  | { kind: 'prover'; data: Sys }
  | { kind: 'model'; data: Rung }
  | { kind: 'notrun'; data: NotRun }
  | { kind: 'pile'; data: Pile };

/* the width a size is drawn at when the view sets none (--card-w), and the sheet's height over its width */
export const SIZES = { hand: 460, table: 280, mini: 172, plate: 124 } as const satisfies Record<Size, number>;
export const RATIO = 76 / 50;

/* ---------- the world a card is printed in: the board, the site's view of it, the build's note ---------- */
export type World = {
  ip: IP;
  /* the site's view of the board: the reading flag of a grade, the line on a changed pin, the cited fact of a system
     not run. Without it those are not printed (js/card.js without window.VIEW). */
  view: View | null;
  note: Note;
  /* the site's text with its retired words changed (App.words); format.ts words() */
  words: (text: string) => string;
  /* the width of the figure block of every small prover card: what the widest figure of the board needs, by engine */
  miniWide: PerEngine<number>;
};

export function world(o: { ip: IP; view?: View | null; note?: Note; words?: (t: string) => string }): World {
  return { ip: o.ip, view: o.view ?? null, note: o.note ?? null, words: o.words ?? nb, miniWide: miniWide(o.ip) };
}

/* ---------- the five questions, each put so that Met is its yes ---------- */
/* Two of the stored questions read the other way round ("Could a fake reply pass verification? Partly met"): a card
   prints them so. js/card.js changed them on the records once; here the record stays as it is read. */
export const ASKS: Readonly<Record<string, string>> = {
  unforgeable: 'Are fake replies ruled out?',
  no_trusted_party: 'Does checking work without a trusted setup or party?',
};
export const ask = (c: Pick<Criterion, 'id' | 'ask'>): string => ASKS[c.id] ?? c.ask;
/* the board with the two questions changed, for a view that prints the stored questions (IP.criteria_asks, c.ask) */
export function withAsks(ip: IP): IP {
  return {
    ...ip,
    criteria_asks: {
      ...ip.criteria_asks,
      ...Object.fromEntries(
        Object.keys(ASKS)
          .filter((k) => k in ip.criteria_asks)
          .map((k) => [k, ASKS[k] ?? '']),
      ),
    },
    rungs: ip.rungs.map((r) => ({
      ...r,
      systems: r.systems.map((s) => ({ ...s, criteria: s.criteria.map((c) => ({ ...c, ask: ask(c) })) })),
    })),
  };
}

/* ---------- the record, read ---------- */
export const val = (o: Figure | number | null | undefined): number | null =>
  o == null ? null : typeof o === 'number' ? o : o.v;
/* why a figure is missing, in the card's words: whatever the cause, "not measured" */
export const nil = (_o?: Figure | number | null): string => 'not measured';
export const shortModel = (m: string): string => m.split(' ').slice(0, 3).join(' ');
export const splitUnit = (t: string): [string, string] => {
  const i = t.lastIndexOf(' ');
  return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)];
};

export function rungOf(w: World, s: Sys): Rung | null {
  if (s.rungRef) return s.rungRef;
  return w.ip.rungs.find((r) => r.systems.includes(s)) ?? w.ip.rungs.find((r) => r.id === s.rung) ?? null;
}

/* one ink a model, by its place on the ladder; none is a state ink */
export const INKS = ['#9a7bff', '#ff62b0', '#3ed3f5', '#c9f23a', '#5b7bff'] as const;
export function ink(w: World, r: Pick<Rung, 'id'> | null): string {
  if (!r) return '#c9ccd6';
  let i = w.ip.rungs.findIndex((x) => x.id === r.id);
  if (i < 0) i = [...r.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return INKS[i % INKS.length] ?? INKS[0];
}

/* a grade that rests on our reading of the publisher's words, not on a sentence that says it */
export function reading(w: World, s: Sys | string, cid: string): boolean {
  const id = typeof s === 'string' ? s : s.id;
  const rid = typeof s === 'string' ? null : s.rung || s.rungRef?.id || null;
  for (const r of w.view?.rungs ?? []) {
    if (rid && r.id !== rid) continue;
    const g = r.rows.find((x) => x.system === id)?.glyph.find((x) => x.id === cid);
    if (g) return !!g.reading;
  }
  return false;
}

/* the model's standard copies that have a measured share of same tokens, most bits first */
export type Copy = { id: string; bits: number; name: string; percent: number };
export function copies(r: Pick<Rung, 'fidelity_copies'> | null): Copy[] {
  const out: Copy[] = [];
  for (const c of r?.fidelity_copies ?? []) {
    const m = /^q(\d+)_/.exec(c.id);
    if (m?.[1] !== undefined && c.percent != null)
      out.push({ id: c.id, bits: +m[1], name: `${m[1]}-bit copy`, percent: c.percent });
  }
  return out.sort((a, b) => b.bits - a.bits);
}

/* ---------- type: widths in em, so a name, a numeral or a line is set to fit ---------- */
/* Each takes the measure of an engine (lib/measure.ts ems): js/card.js measured with the canvas of the browser it ran
   in, and a size is worked out for each engine (perEngine), a choice made alike (agreed). */
/* a line of small display type, tracked: its width in em of its own size */
export const line = (em: Em, t: string, weight: number, track: number): number =>
  em(t.toUpperCase(), weight) + t.length * track;
export function nameSize(em: Em, name: string, max: number, room: number, two: number): { ns: number; long: boolean } {
  const w = em(name.toUpperCase());
  if (w * max <= room) return { ns: max, long: false };
  if (room / w >= max * 0.6) return { ns: +(room / w).toFixed(2), long: false };
  return { ns: two, long: true };
}
/* the small size of a card, in hundredths of its width, at the narrowest the size is drawn (the px floors of card.css) */
export const TABLE_MIN = 256; /* five to a row on a 1440 px window */
export const SMALL = { hand: 4.55, table: +((14.5 / TABLE_MIN) * 100).toFixed(2) } as const;
/* the figures of one row share one size: the largest at which the widest of them fits its column */
export function figSize(em: Em, texts: readonly (string | null)[], room: number, max: number, size: Size): number {
  const fd = size === 'hand' ? SMALL.hand : SMALL.table;
  let fs = max;
  for (const t of texts) {
    if (!t) continue;
    const [n, u] = splitUnit(t);
    fs = Math.min(fs, (room - (u ? (em(u, 700) + u.length * 0.02 + 0.24) * fd : 0)) / em(n, 800));
  }
  return +Math.max(4, fs).toFixed(2);
}
/* large words on one line if they fit at `max`, else on two balanced lines, broken where the wider line is narrowest */
export type Two = { size: number; lines: [string] | [string, string] };
export function fitTwo(em: Em, text: string, max: number, room: number, min = 0): Two {
  const words = text.toUpperCase().split(' ');
  const one = em(words.join(' '));
  if (one * max <= room || words.length < 2) return { size: +Math.min(max, room / one).toFixed(2), lines: [text] };
  let best = Number.POSITIVE_INFINITY;
  let at = 1;
  for (let i = 1; i < words.length; i++) {
    const w = Math.max(em(words.slice(0, i).join(' ')), em(words.slice(i).join(' ')));
    if (w < best) {
      best = w;
      at = i;
    }
  }
  const raw = text.split(' ');
  return {
    size: +Math.max(min, Math.min(max, room / best)).toFixed(2),
    lines: [raw.slice(0, at).join(' '), raw.slice(at).join(' ')],
  };
}
export const leadSize = (em: Em, t: string, max: number, unit?: number): number =>
  +Math.min(max, 88.2 / (em(t) + (unit == null ? 0.32 : unit))).toFixed(2);
export const nilSize = (em: Em, t: string, max: number): number => +Math.min(max, 87 / em(t.toUpperCase())).toFixed(2);

/* ---------- the standing in words ---------- */
/* the criterion is Fidelity; the check says it is a check */
export const checkName = (c: Pick<Check, 'id' | 'name'>): string => (c.id === 'fidelity' ? 'Fidelity check' : c.name);
const open = (c: Check): boolean => c.state !== 'held' && c.state !== 'failed';

export type Rank = { n: number | null; of: number; word: string; long: string; short: string };
export type Standing = {
  word: string;
  passed: boolean;
  /* the full sentence */
  detail: string;
  /* the fullest forms that fit beside the chip on a card in hand, on a card on the table (280 px and up) and on the
     narrowest card on the table (256 px) */
  long: string;
  mid: string;
  short: string;
  failed: number;
  held: Check[];
  und: Check[];
  failedList: Check[];
  cause: string | null;
  open: string;
  ours: boolean;
  rank: Rank | null;
};

/* The standing in words, with what is missing counted from the record's checks. A check not decided says whose move it
   is when the record does: "not run" is ours, and is said "not run yet", with "our" where the line has room for the
   noun ("4 of our 6 checks not run yet"). */
export function standing(w: World, s: Sys): Standing {
  const n = s.checks.length;
  const held = s.checks.filter((c) => c.state === 'held');
  const failed = s.checks.filter((c) => c.state === 'failed');
  const und = s.checks.filter(open);
  const causes = [...new Set(und.map((c) => c.cause).filter((c): c is string => !!c))];
  const cause = und.length > 0 && causes.length === 1 && und.every((c) => c.cause) ? (causes[0] ?? null) : null;
  const ours = cause === 'not run';
  const openWord = ours ? 'not run yet' : 'not decided';
  const openOf = (c: Check): string => (c.cause === 'not run' ? 'not run yet' : 'not decided');
  const passedForm = `${held.length} of ${n} checks passed`;
  let forms: string[];
  if (s.passed) forms = [passedForm];
  else {
    /* one or two checks are named; more are counted */
    const few = failed.length + und.length <= 2;
    const named = few
      ? [...failed.map((c) => `${checkName(c)} failed`), ...und.map((c) => `${checkName(c)} ${openOf(c)}`)].join(', ')
      : null;
    const f0 = failed[0];
    const u0 = und[0];
    const one =
      failed.length + und.length === 1
        ? f0
          ? `${f0.name} check failed`
          : ours
            ? `${u0?.name} check not run yet`
            : `${u0?.name} check not decided`
        : null;
    let all: (string | null)[];
    if (failed.length && und.length)
      all = [
        named,
        `${failed.length} of ${n} checks failed, ${und.length} ${openWord}`,
        `${failed.length} failed, ${und.length} ${openWord}`,
        passedForm,
        `${held.length} of ${n} passed`,
      ];
    else if (failed.length)
      all = [
        one,
        named,
        `${failed.length} of ${n} checks failed`,
        `${failed.length} of ${n} failed`,
        `${failed.length} failed`,
      ];
    else if (ours)
      all = [
        one,
        `${und.length} of our ${n} checks not run yet`,
        `${und.length} checks not run yet`,
        `${und.length} not run yet`,
      ];
    else
      all = [
        one,
        named,
        `${und.length} of ${n} checks not decided`,
        `${und.length} of ${n} not decided`,
        `${und.length} not decided`,
      ];
    forms = all.filter((f): f is string => !!f);
  }
  const last = forms[forms.length - 1] ?? '';
  const r = rungOf(w, s);
  const passed = r ? r.systems.filter((x) => x.passed).length : 0;
  const tails = [`of ${passed} passed`, `of ${passed}`] as const;
  const word = s.position == null ? '' : nth(s.position);
  /* the forms that fit, chosen alike by every engine. Widths: in hundredths of the card for a card in hand; in px at
     the floors of the narrowest card on the table */
  const fit = agreed(
    perEngine((em) => {
      const chip = line(em, s.standing, 800, 0.05) + 0.8;
      const chipU = chip * SMALL.hand;
      const chipPx = chip * 14.5;
      const fitted = (room: number, size: number): string =>
        forms.find((f) => line(em, f, 700, 0.035) * size <= room) ?? last;
      const onW = line(em, `on ${r ? shortModel(r.model) : s.rung}`, 700, 0.035) * 14.5;
      const box = (Math.max(1.36, em(word.toUpperCase(), 900) + 0.44) + 0.36) * 14.5;
      return {
        long: fitted(88.8 - chipU - 2.6, SMALL.hand),
        mid: fitted(280 * 0.888 - chipPx - 8, 14.5),
        short: fitted(TABLE_MIN * 0.888 - chipPx - 8, 14.5),
        tail: tails.find((t) => onW + 8 + box + line(em, t, 700, 0.035) * 14.5 <= TABLE_MIN * 0.888) ?? tails[1],
      };
    }),
    `${s.id}: the forms of its standing`,
  );
  /* a place among the provers that passed on this model: "2nd of 3 passed". With one passed there is no place to
     print. A prover that passed and has no place says so: "not ranked". */
  let rank: Rank | null = null;
  if (s.passed && s.position != null && passed > 1)
    rank = { n: s.position, of: passed, word, long: tails[0], short: fit.tail };
  else if (s.passed && s.position == null)
    rank = { n: null, of: passed, word: '', long: 'not ranked', short: 'not ranked' };
  return {
    word: s.standing,
    passed: !!s.passed,
    detail: forms[0] ?? '',
    long: fit.long,
    mid: fit.mid,
    short: fit.short,
    failed: failed.length,
    held,
    und,
    failedList: failed,
    cause,
    open: openWord,
    ours,
    rank,
  };
}

export const gradeInk = (c: Pick<Criterion, 'ink' | 'step' | 'grade'>): string =>
  c.ink === 'green'
    ? 'is-green'
    : c.ink === 'amber'
      ? `is-amber${c.step === 'amber_lower' ? ' is-lower' : ''}`
      : c.ink === 'red'
        ? `is-red${c.grade === 'Not stated' ? ' is-open' : ''}`
        : 'is-hollow';
export const checkInk = (c: Pick<Check, 'state'>): string =>
  c.state === 'held' ? 'is-green' : c.state === 'failed' ? 'is-red' : 'is-hollow';

/* a check is passed, failed or not decided; "not run" is our move: the head of the list says whose ("Our 6 checks,
   4 not run yet"), the row says "Not run yet" */
export const checkForms = (c: Check): string[] =>
  c.cause === 'not run' ? ['Not run yet'] : c.cause ? [`Not decided: ${c.cause}`, c.cause] : ['Not decided'];
/* [on a card in hand, on the table]. The rows of one card that are not decided share one form: the fullest that fits
   beside the longest of their names. */
export function checkWords(s: Sys): (c: Check) => [string, string] {
  const und = s.checks.filter(open);
  const room = (88.8 - 2.7 - 2.2 - 2.2) / SMALL.hand;
  const nForms = Math.max(1, ...und.map((c) => checkForms(c).length));
  const pick = (f: string[], at: number): string => f[Math.min(at, f.length - 1)] ?? '';
  const at = agreed(
    perEngine((em) => {
      const longest = Math.max(0, ...und.map((c) => line(em, checkName(c), 800, 0.03)));
      let at = 0;
      while (at < nForms - 1 && und.some((c) => longest + line(em, pick(checkForms(c), at), 700, 0.035) + 0.4 > room))
        at++;
      return at;
    }),
    `${s.id}: the form of its checks not decided`,
  );
  return (c) =>
    c.state === 'held'
      ? ['Passed', 'Passed']
      : c.state === 'failed'
        ? ['Failed', 'Failed']
        : [pick(checkForms(c), at), c.cause === 'not run' ? 'Not run yet' : c.cause || 'Not decided'];
}

/* the line on a changed pin, when the site's view of the board is loaded */
export function pinLine(w: World, s: Sys): string | null {
  const pin = w.view?.systems[s.id]?.pin;
  if (!pin || pin.pull == null) return null;
  return `PR #${pin.pull}${pin.by_owner ? ', written by this project’s owner' : ''}${pin.merged ? '' : `, not merged by ${s.name}`}`;
}

/* why a multiple is missing: the model's serving baseline, when that is what is missing */
export const noBase = (r: Rung | null): string | null => (r && val(r.serving.gpu_s) == null ? r.serving.cause : null);
export const perProof = (s: Sys): string =>
  s.replies_per_proof == null ? '' : `${plural(s.replies_per_proof, 'reply')} per proof`;

/* the imprint: the release, or the note's tag on a build that carries one (a preview) */
export const edition = (w: World): string => w.note?.tag || w.ip.release.id;

/* ---------- a model's card ---------- */
/* a model's hand, by standing, as many as the sheet holds: a heading takes a line, the rest is counted */
export function modelHand(r: Rung): { n: number; p: number; shown: System[]; lines: number } {
  const n = r.systems.length;
  const p = r.systems.filter((s) => s.passed).length;
  const order = [...r.systems].sort(
    (a, b) => Number(b.passed) - Number(a.passed) || (a.position || 1e9) - (b.position || 1e9),
  );
  let shown = order;
  let lines = (p ? 1 : 0) + (p < n ? 1 : 0) + n;
  if (lines > 6) {
    /* six lines: a line is kept for "and N more" */
    shown = [];
    lines = 1;
    let lastPassed: boolean | null = null;
    for (const s of order) {
      const need = (s.passed !== lastPassed ? 1 : 0) + 1;
      if (lines + need > 6) break;
      lines += need;
      lastPassed = s.passed;
      shown.push(s);
    }
  }
  return { n, p, shown, lines };
}
/* the standard copies stand under a short hand, on the front; under a long one they go to the other side */
export function copiesFront(r: Rung, hand: { lines: number }): Copy[] {
  const c = copies(r);
  return c.length && hand.lines + c.length + 1 <= 8 ? c : [];
}
export const COPIES = 'Same tokens as the original';

/* ---------- a system not run ---------- */
/* the unprinted side of a card: the word that matters as its texture, in rows (card.css draws data-t) */
export function texture(word: string): string {
  const unit = `${word.toUpperCase()} `;
  const n = Math.ceil(34 / unit.length) + 1;
  const a = unit.repeat(n);
  const h = Math.ceil(unit.length / 2);
  const b = unit.repeat(n + 1).slice(h, h + a.length);
  return Array.from({ length: 18 }, (_, i) => (i % 2 ? b : a)).join('\n');
}
/* where a cited fact is: the repository, or the host */
export function sourceOf(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    const seg = u.pathname.split('/').filter(Boolean);
    return (host === 'github.com' || host === 'arxiv.org') && seg.length >= 2 ? `${host}/${seg[0]}/${seg[1]}` : host;
  } catch {
    return '';
  }
}
export function notRunSource(
  w: World,
  d: NotRun,
): { words: string; at: string; density: '' | ' is-dense' | ' is-brief' } | null {
  const src = w.view?.not_run.find((n) => n.id === d.id)?.source;
  if (!src?.words) return null;
  const n = src.words.length;
  return {
    words: w.words(src.words),
    at: src.url ? sourceOf(src.url) : '',
    density: n > 150 ? ' is-dense' : n <= 90 ? ' is-brief' : '',
  };
}

/* ---------- the small cards ---------- */
/* The lead figure is one size on every small card: the block is as wide as its figure needs. The field of every
   small prover card has one width, so that the names of a column share a left edge: what the widest figure of the
   board needs, 62 px at least ("24,020×"; the body of a 172 px card then holds NOT PASSED YET). */
export const MINI_FIG = 15.5;
export const miniNeed = (em: Em, t: string): number => Math.ceil(em(t) * MINI_FIG + em('×') * 12 + 1 + 12);
export function miniWide(ip: IP): PerEngine<number> {
  return perEngine((em) =>
    Math.max(
      62,
      ...ip.rungs
        .flatMap((r) => r.systems)
        .map((s) => {
          const x = val(s.proving_x);
          return x == null ? 0 : miniNeed(em, sig(x));
        }),
    ),
  );
}
/* the name of a small card: on one line at 13 to `max` px, or on two where the card has the height for it (a plate,
   a small card with nothing under its name): it is never cut there */
export type SmallName = { two: true; size: number; lines: [string] | [string, string] } | { two: false; size: number };
export function smallName(em: Em, name: string, room: number, max: number, canTwo: boolean): SmallName {
  const one = room / em(name.toUpperCase());
  if (one < 13 && canTwo) {
    const f = fitTwo(em, name, 15, room, 12);
    return { two: true, size: +f.size.toFixed(1), lines: f.lines };
  }
  return { two: false, size: +Math.max(13, Math.min(max, one)).toFixed(1) };
}

/* ---------- the label a reader of the page hears ---------- */
export function label(w: World, it: Item, side: Side): string {
  switch (it.kind) {
    case 'prover': {
      const d = it.data;
      const st = standing(w, d);
      const r = rungOf(w, d);
      const px = val(d.proving_x);
      const tx = val(d.total_x);
      const why = noBase(r);
      const miss = (o: Figure | null): string => `${nil(o)}${why ? `, ${why}` : ''}`;
      if (side === 'back')
        return `${d.name}, the other side. ${tx == null ? `Writing a reply this prover's way, then proving it, against serving it: ${miss(d.total_x)}` : `Writing a reply this prover's way, then proving it, costs ${times(tx)} serving it`}. Our checks: ${st.detail}.`;
      const rank = st.rank
        ? st.rank.n == null
          ? ', not ranked'
          : `, ${st.rank.word} of ${st.rank.of} passed on this model`
        : '';
      return `${d.name} on ${r ? shortModel(r.model) : d.rung}. ${st.word}, ${st.detail}${rank}. ${px == null ? `Proving one reply against serving it: ${miss(d.proving_x)}` : `Proving one reply costs ${times(px)} serving it`}.`;
    }
    case 'model':
      return `${shortModel(it.data.model)}, ${paramsOf(it.data.parameters_total)} parameters`;
    case 'notrun':
      return side === 'back' ? `${it.data.name}, not run: ${it.data.reason}` : `${it.data.name}, not run`;
    default:
      return `${it.data.count} ${it.data.label}`;
  }
}

/* ---------- the parts of the print ---------- */
/* The parts of a full card's print, by side, as the card names them in data-part: name standing model position
   proving replies-per-proof proof-size verify-time fidelity criteria criterion:<id> imprint (a prover's front); name
   model standing total replies-per-proof one-time checks check:<id> pin imprint (its back). A model prints its name,
   the two sides of serving when the board holds one (ps, rs) and its imprint; a system not run its imprint, and its
   name on the back. A small card has no parts. Each list is in the order of the print. */
export type Parts = { front: string[]; back: string[] };
export function parts(w: World, it: Item, size: Size = 'table'): Parts {
  if (size === 'mini' || size === 'plate') return { front: [], back: [] };
  switch (it.kind) {
    case 'prover': {
      const s = it.data;
      const st = standing(w, s);
      const front = ['name', 'standing', 'model'];
      if (st.rank) front.push('position');
      front.push('proving');
      if (val(s.proving_x) != null && perProof(s)) front.push('replies-per-proof');
      front.push(
        'proof-size',
        'verify-time',
        'fidelity',
        'criteria',
        ...s.criteria.map((c) => `criterion:${c.id}`),
        'imprint',
      );
      const back = [
        'name',
        'model',
        'standing',
        'total',
        'replies-per-proof',
        'one-time',
        'checks',
        ...s.checks.map((c) => `check:${c.id}`),
      ];
      if (pinLine(w, s)) back.push('pin');
      back.push('imprint');
      return { front, back };
    }
    case 'model': {
      const sv = it.data.serving;
      const sides = val(sv.prompt_gpu_s) != null || val(sv.reply_gpu_s) != null;
      return { front: ['name', ...(sides ? ['ps', 'rs'] : []), 'imprint'], back: ['name', 'imprint'] };
    }
    case 'notrun':
      return { front: ['imprint'], back: ['name', 'imprint'] };
    default:
      return { front: [], back: [] };
  }
}
/* the parts printed inside a part (a kept part keeps the part around it printed: Card.show) */
export function nested(it: Item, part: string): string[] {
  if (it.kind !== 'prover') return [];
  if (part === 'criteria') return it.data.criteria.map((c) => `criterion:${c.id}`);
  if (part === 'checks') return it.data.checks.map((c) => `check:${c.id}`);
  if (part === 'proving' && val(it.data.proving_x) != null && perProof(it.data)) return ['replies-per-proof'];
  return [];
}
/* the side a part is on: the side up when it is printed there, else the other one, else null (Card.sideOf) */
export function partSide(w: World, it: Item, part: string, up: Side, size: Size = 'table'): Side | null {
  const p = parts(w, it, size);
  if (p[up].includes(part)) return up;
  const other = up === 'back' ? 'front' : 'back';
  if (it.kind === 'pile') return null;
  return p[other].includes(part) ? other : null;
}
/* printed while `keep` is the list of parts shown (null: all) */
export function printed(it: Item, part: string, keep: ReadonlySet<string> | null): boolean {
  return !keep || keep.has(part) || nested(it, part).some((k) => keep.has(k));
}
