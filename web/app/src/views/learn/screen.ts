/* The walk's chrome as view models: the screen an address shows, the chapters with their steps (the hub's list, the
   rail's ticks, the row of tabs), Previous and Next, and the addresses of this screen for another prover, side or rule.
   Pure. */
import { href, prover as proverAddr } from '../../app/addr';
import type { Board, BoardSystem } from '../../app/board';
import { shortModel } from '../../card/model';
import { checkInk } from '../../frame/pieces';
import { stepHref } from './def';
import { learnGradeInk } from './judge';
import { CH, type Ctx, type Step } from './kinds';
import type { Steps } from './steps';

/* the screen: the hub, a step with its drawing, or the last step (the card whole) */
export type Screen = { k: 'hub'; i: -1 } | { k: 'step'; i: number; st: Step } | { k: 'final'; i: number; st: Step };

export function screenOf(S: Steps, at: 'hub' | 'step' | 'read', step: string | null): Screen {
  if (at === 'hub') return { k: 'hub', i: -1 };
  const i = Math.max(0, S.index(step));
  const st = S.list[i];
  if (!st) return { k: 'hub', i: -1 };
  return st.final ? { k: 'final', i, st } : { k: 'step', i, st };
}

export type Side = 'front' | 'back';
/* the side the step prints on: what the card shows unless the address names the other */
export const naturalSide = (S: Steps, sc: Screen): Side => (sc.k === 'step' ? S.sideAt(sc.i) : 'front');

/* the addresses of the walk for one prover */
export type Hrefs = {
  step(k: number): string;
  hub(): string;
  /* this very screen for a prover, a side of the card and the rule open or closed: the side only when it is not the
     one the step prints, the prover on the hub only when it is not the board's first */
  same(prover: string, side: Side, open: boolean): string;
};

export function hrefs(S: Steps, sc: Screen, sys: BoardSystem, first: BoardSystem): Hrefs {
  const natural = naturalSide(S, sc);
  return {
    step: (k) => stepHref(S.list[k]?.id ?? 'request', { prover: sys.id }),
    hub: () => href('learn', sys.id === first.id ? undefined : { prover: sys.id }),
    same: (id, side, open) => {
      const sd = side !== natural ? side : null;
      const op = open ? 'rule' : null;
      if (sc.k !== 'hub') return stepHref(S.list[sc.i]?.id ?? 'request', { prover: id, side: sd, open: op });
      return href('learn', { prover: id === first.id ? null : id, side: sd, open: op });
    },
  };
}

export type At = 'is-on' | 'is-done' | '';
const at = (k: number, i: number): At => {
  if (k === i) return 'is-on';
  return k < i ? 'is-done' : '';
};

/* a step as a link: its name in the list, whether this prover has no figure for it, the state mark of a check's or a
   criterion's step */
export type StepLink = {
  id: string;
  k: number;
  label: string;
  to: string;
  nil: boolean;
  at: At;
  mark: { shape: 'sq' | 'cell'; ink: string } | null;
};
export type Chapter = { n: number; name: string; short: string; to: string; at: At; steps: readonly StepLink[] };

function markOf(c: Ctx, s: Step): StepLink['mark'] {
  if (s.check) {
    const k = c.s.checks.find((x) => x.id === s.check);
    return k ? { shape: 'sq', ink: checkInk(k) } : null;
  }
  if (s.crit) {
    const k = c.s.criteria.find((x) => x.id === s.crit);
    return k ? { shape: 'cell', ink: learnGradeInk(k) } : null;
  }
  return null;
}

/* the six chapters, each with the step it opens on for this prover and its steps */
export function chapters(S: Steps, c: Ctx, i: number, H: Hrefs): Chapter[] {
  const cur = S.list[i]?.ch ?? 0;
  return CH.map(([name, short], ch) => ({
    n: ch,
    name,
    short,
    to: H.step(S.chapterStart(ch, c)),
    at: at(ch, cur),
    steps: S.list.flatMap((s, k) =>
      s.ch === ch
        ? [
            {
              id: s.id,
              k,
              label: s.tab ?? s.title,
              to: H.step(k),
              nil: S.isNil(k, c),
              at: at(k, i),
              mark: markOf(c, s),
            },
          ]
        : [],
    ),
  }));
}

/* Previous and Next pass over a step this prover has no figure for; after the last step, Next leads to the prover's
   page */
export type Nav = {
  prev: { to: string; label: string };
  next: { k: 'step'; to: string; title: string; chapter: string | null } | { k: 'end'; to: string; name: string };
};

export function nav(S: Steps, c: Ctx, sc: Screen, H: Hrefs, hubTitle: string): Nav | null {
  if (sc.k === 'hub') return null;
  const i = sc.i;
  const pv = i > 0 ? S.from(i, -1, c) : -1;
  const nx = i < S.LAST ? S.from(i, 1, c) : -1;
  const nxs = nx < 0 ? null : S.list[nx];
  return {
    prev: { to: pv < 0 ? H.hub() : H.step(pv), label: pv < 0 ? hubTitle : (S.list[pv]?.title ?? '') },
    next: nxs
      ? { k: 'step', to: H.step(nx), title: nxs.title, chapter: nxs.ch !== sc.st.ch ? (CH[nxs.ch]?.[0] ?? '') : null }
      : { k: 'end', to: proverAddr(c.s.id), name: c.name },
  };
}

/* the provers by model, for the prover field: each model with its ink */
export type Group = {
  id: string;
  model: string;
  ink: string;
  systems: readonly Pick<BoardSystem, 'id' | 'name' | 'passed' | 'standing'>[];
};

export function groups(b: Board, inkOf: (r: Board['rungs'][number]) => string): Group[] {
  return b.rungs
    .filter((r) => r.systems.length)
    .map((r) => ({ id: r.id, model: shortModel(r.model), ink: inkOf(r), systems: r.systems }));
}

/* what the card's small form prints on a phone: the parts printed at the step; on the last step, the band and the
   chip with the name */
export const stripParts = (S: Steps, sc: Screen): readonly string[] =>
  sc.k === 'final' ? ['name', 'model', 'imprint', 'pin', 'proving', 'standing'] : S.printedAt(sc.i);
