/* What the card of a system not run prints, and the front of a pile. The unprinted side of a card faces up: the word
   that matters is its texture. */
import type { NotRun } from '../../data/ip';
import { fitTwo, type Two } from './fit';
import { backName, type FittedName } from './prover';
import { type Cited, notRunSource, texture } from './read';
import type { Pile, World } from './types';

type NotRunFrontView = { texture: string; name: Two };
export const notRunFront = (d: NotRun): NotRunFrontView => ({
  texture: texture('Not run'),
  name: fitTwo(d.name, 13, 88, 7),
});

/* the back: why, how many share the reason, then the cited fact (when the site's view is loaded) or the others not run
   for the same reason, five at most (four and a count) */
export type NotRunBackView = {
  name: FittedName;
  why: Two;
  count: string;
  told: { at: 'cited'; cited: Cited } | { at: 'others'; names: { id: string; name: string }[]; more: string | null };
};
export function notRunBack(w: World, d: NotRun): NotRunBackView {
  const all = w.ip.not_run;
  const same = all.filter((n) => n.reason === d.reason);
  const others = same.filter((n) => n !== d && n.id !== d.id);
  const shown = others.slice(0, others.length > 5 ? 4 : 5);
  const cited = notRunSource(w, d);
  return {
    name: backName(d.name),
    why: fitTwo(d.reason, 13, 87, 7),
    count: `${same.length} of the ${all.length} not run`,
    told: cited
      ? { at: 'cited', cited }
      : {
          at: 'others',
          names: shown.map((n) => ({ id: n.id, name: n.name })),
          more: others.length > shown.length ? `and ${others.length - shown.length} more` : null,
        },
  };
}

/* the word of a pile: what its cards have in common ("19 systems not run": NOT RUN; "32 more provers": MORE PROVERS) */
type PileFrontView = { texture: string; count: number; label: string };
export const pileFront = (d: Pile): PileFrontView => ({
  texture: texture(/not run/i.test(d.label) ? 'Not run' : d.label),
  count: d.count,
  label: d.label,
});
