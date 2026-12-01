/* What the step of a check and the step of a criterion say (Body, lines.ts): the check's sentence and its state for
   this prover, the criterion's question and its grade on the track of four, the rule of each. Pure. */
import { prover as proverAddr, rule } from '../../app/addr';
import { reading, type World } from '../../card';
import { ask as cardAsk } from '../../card/model';
import type { Criterion, IP } from '../../data/ip';
import type { LearnWords } from '../../data/learn';
import { checkInk, gradeInk } from '../../frame/pieces';
import { stepHref } from './def';
import type { Ctx } from './kinds';
import { type Deep, type Draft, empty, type FiveRow, type Line, SCALE, type Track } from './lines';
import { textOf } from './marks';
import type { Steps } from './steps';
import type { Texts } from './text';

export type Judge = { T: Texts; S: Steps; D: LearnWords; IP: IP; w: World };

export const deepProver = (c: Ctx, section: string, label: string): Deep => ({
  label: `${c.name}: ${label}`,
  to: proverAddr(c.s.id, section),
});

/* a grade's ink beside its words in Learn: the card's inks, without the open ink of a grade not stated */
export function learnGradeInk(c: Pick<Criterion, 'ink' | 'step'>): string {
  switch (c.ink) {
    case 'green':
      return 'is-green';
    case 'amber':
      return c.step === 'amber_lower' ? 'is-amber is-lower' : 'is-amber';
    case 'red':
      return 'is-red';
    default:
      return 'is-hollow';
  }
}

/* a check's state for this prover, with whose move it is when it is not decided */
function stateLine(J: Judge, c: Ctx, k: string): Line[] {
  const st = c.s.checks.find((x) => x.id === k);
  if (!st) return [];
  const text = ((): string => {
    if (st.state === 'held') return `Passed for ${c.name}`;
    if (st.state === 'failed') return `Failed for ${c.name}`;
    if (st.cause === 'not run') return `Not run yet for ${c.name}`;
    const known = st.cause ? J.D.undecided.causes[st.cause] : undefined;
    const cause = known ? known.replace(/\.$/, '').replace(/^./, (x) => x.toLowerCase()) : (st.cause ?? '');
    return `Not decided for ${c.name}${cause ? `: ${cause}` : ''}`;
  })();
  return [{ k: 'state', ink: checkInk(st), text }];
}

const CHECK_TERM: Readonly<Record<string, string>> = { fidelity: 'Matched leading tokens' };

export function checkBody(J: Judge, k: string, c: Ctx): Draft {
  const { words, art, gtext } = J.T;
  const st = c.s.checks.find((x) => x.id === k);
  const d = J.D.checks[k] ?? { says: '', passes: '', fails: '' };
  const name = J.IP.check_names[k] ?? k;
  const MEAN: Readonly<Record<string, () => ReturnType<typeof words>>> = {
    run: () => words(J.D.passages.binding, [0]),
    model: () => art('how-a-check-works', 'Because each tampered test'),
    prompt: () => art('proof-of-inference', 'Passing these checks'),
    reply: () => words(gtext('Passed (check)'), [1]),
    no_weight_file: () => art('how-a-check-works', 'The [[verifier]] receives only'),
  };
  const open = !!st && st.state !== 'held' && st.state !== 'failed';
  const term = CHECK_TERM[k];
  return {
    ...empty,
    call: [{ k: 'say', r: words(d.says) }, ...stateLine(J, c, k)],
    terms: term ? [term] : [],
    mean: [MEAN[k]?.() ?? [], open ? words(J.D.undecided.lead, [0]) : []],
    rule: { k: 'check', label: 'The rule', passes: words(d.passes), fails: words(d.fails) },
    deep: [deepProver(c, 'checks', 'Checks'), { label: `Rules: ${name} check`, to: rule('checks', k) }],
  };
}

/* a criterion's grade on the track of four */
function trackOf(J: Judge, c: Ctx, cr: Pick<Criterion, 'grade' | 'ink' | 'step' | 'id'>): Track {
  return {
    at: SCALE.indexOf(cr.grade),
    grade: cr.grade,
    ink: learnGradeInk(cr),
    reading: reading(J.w, c.s, cr.id),
  };
}

export function critBody(J: Judge, k: string, c: Ctx): Draft {
  const { words, sents, inline } = J.T;
  const found = c.s.criteria.find((x) => x.id === k);
  const cr = found ?? { id: k, grade: 'Not decided', ink: 'hollow', step: '', ask: '', reason: null, name: '' };
  const d = J.D.criteria[k] ?? { lead: '', grades: {} };
  const why = d.grades[cr.grade];
  const ask = (found ? cardAsk(cr) : '') || cardAsk({ id: k, ask: J.IP.criteria_asks[k] ?? '' });
  return {
    ...empty,
    call: [
      { k: 'say', r: textOf(ask) },
      { k: 'track', track: trackOf(J, c, cr) },
    ],
    mean: [words(sents(d.lead).slice(1).join(' '))],
    rule:
      why || cr.reason
        ? {
            k: 'grade',
            label: `Why ${cr.grade}`,
            grade: why ? words(why) : null,
            reason: cr.reason ? { name: c.name, r: inline(cr.reason) } : null,
          }
        : null,
    deep: [
      deepProver(c, 'criteria', 'Criteria'),
      { label: `Rules: ${J.IP.criteria_names[k] ?? k}`, to: rule('criteria', k) },
    ],
  };
}

/* the five criteria in their own order, each with its step, its grade and its ink, as the card prints them */
export function critFive(J: Judge, c: Ctx): FiveRow[] {
  const stepOf = (k: string): string => J.S.list.find((s) => s.crit === k)?.id ?? 'criteria';
  return J.S.CR.map((id) => c.s.criteria.find((x) => x.id === id))
    .filter((k): k is Criterion => !!k)
    .map((k) => ({
      id: k.id,
      name: k.name,
      to: stepHref(stepOf(k.id), { prover: c.s.id }),
      grade: k.grade,
      ink: gradeInk(k),
      reading: reading(J.w, c.s, k.id),
    }));
}
