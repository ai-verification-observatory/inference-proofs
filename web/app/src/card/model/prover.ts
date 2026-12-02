/* What a prover's card prints on each side, read from the record: the words, the figures and the sizes they are set
   at. The faces (card/faces) lay it out. */
import { fmt } from '../../lib/format';
import { type Fig, formatted, type Sentence, sentence, value } from './figure';
import { askSize, figSize, type NameFit, nameSize } from './fit';
import {
  ask,
  causeOf,
  checkInk,
  checkName,
  checksHead,
  gradeInk,
  noBase,
  onModel,
  perProof,
  pinLine,
  reading,
  rungOf,
} from './read';
import { checkWords, type Standing, standing } from './standing';
import type { Size, Sys, World } from './types';

/* a name set to fit the head of a side: front 13.4 (6.2 on two lines), back 9.2 (4.3) */
export type FittedName = { text: string; fit: NameFit };
export const frontName = (text: string): FittedName => ({ text, fit: nameSize(text, 13.4, 88.8, 6.2) });
export const backName = (text: string): FittedName => ({ text, fit: nameSize(text, 9.2, 88.8, 4.3) });

/* a place among the provers that passed: the place in a black box (none when unranked), then of how many */
export type Place = { word: string | null; long: string; short: string };
function place(st: Standing): Place | null {
  if (!st.rank) return null;
  return st.rank.at === 'placed'
    ? { word: st.rank.word, long: st.rank.long, short: st.rank.short }
    : { word: null, long: 'not ranked', short: 'not ranked' };
}
/* a row of figures, set at one size */
export type FigRow = { size: number; items: Fig[] };

type CriterionRow = { id: string; name: string; grade: string; reading: boolean; ink: string; ask: string };
export type ProverFrontView = {
  name: FittedName;
  standing: Standing;
  on: string;
  place: Place | null;
  proving: Sentence;
  figs: FigRow;
  criteria: { head: string; askSize: number; rows: CriterionRow[] };
  commit: string;
};
export function proverFront(w: World, s: Sys, size: Size): ProverFrontView {
  const st = standing(w, s);
  const texts = [
    formatted(s.proof_bytes, fmt.mb),
    formatted(s.verify_s, fmt.s),
    formatted(s.fidelity.percent, fmt.pct),
  ] as const;
  return {
    name: frontName(s.name),
    standing: st,
    on: onModel(w, s),
    place: place(st),
    proving: sentence({
      before: 'Proving one reply costs',
      figure: s.proving_x,
      after: 'serving it',
      max: 26.5,
      cause: causeOf(s.proving_x, noBase(rungOf(w, s))),
      note: perProof(s),
      noun: 'Proving one reply, times serving it',
    }),
    figs: {
      size: figSize(texts, 24, 8.6, size),
      items: [
        { k: 'size', part: 'proof-size', label: 'Proof size', value: value(texts[0]) },
        { k: 'verify', part: 'verify-time', label: 'To check it', value: value(texts[1]) },
        { k: 'fid', part: 'fidelity', label: 'Same tokens', value: value(texts[2]) },
      ],
    },
    criteria: {
      head: `${s.criteria.length} criteria`,
      askSize: askSize(s.criteria.map(ask)),
      rows: s.criteria.map((c) => ({
        id: c.id,
        name: c.name,
        grade: c.grade,
        reading: reading(w, s, c.id),
        ink: gradeInk(c),
        ask: ask(c),
      })),
    },
    commit: s.commit.slice(0, 7),
  };
}

type CheckRow = { id: string; name: string; long: string; short: string; ink: string };
export type ProverBackView = {
  name: FittedName;
  standing: Standing;
  on: string;
  total: Sentence;
  figs: FigRow;
  checks: { head: string; rows: CheckRow[] };
  pin: string | null;
  repo: string;
  commit: string;
};
export function proverBack(w: World, s: Sys, size: Size): ProverBackView {
  const rp = s.replies_per_proof;
  const texts = [rp == null ? null : String(rp), formatted(s.once.gpu_s, fmt.gpuh)] as const;
  const words = checkWords(s);
  return {
    name: backName(s.name),
    standing: standing(w, s),
    on: onModel(w, s),
    total: sentence({
      before: 'Writing a reply this prover’s way, then proving it, costs',
      figure: s.total_x,
      after: 'serving it',
      max: 17,
      cause: causeOf(s.total_x, noBase(rungOf(w, s))),
      note: '',
      noun: 'Writing it, then proving it, times serving it',
    }),
    figs: {
      size: figSize(texts, 38, 8.6, size),
      items: [
        {
          k: 'rpp',
          part: 'replies-per-proof',
          label: rp === 1 ? 'Reply per proof' : 'Replies per proof',
          value: value(texts[0], 'not stated'),
        },
        { k: 'once', part: 'one-time', label: 'One-time work', value: value(texts[1]) },
      ],
    },
    checks: {
      head: checksHead(s),
      rows: s.checks.map((c) => {
        const [long, short] = words(c);
        return { id: c.id, name: checkName(c), long, short, ink: checkInk(c) };
      }),
    },
    pin: pinLine(w, s),
    repo: (s.repo ?? '').split('/').pop() ?? '',
    commit: s.commit.slice(0, 7),
  };
}
