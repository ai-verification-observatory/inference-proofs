/* What the steps of the cost say (Draft, lines.ts): proving one reply (the headline, the figure the order ranks by,
   STANDARD.md §4.2 #5, §9), generating and proving one reply (#4), the one-time work (#7), each in USD. Pure; figures
   through lib/format.ts. */
import { causeOf } from '../../card/model';
import type { Figure } from '../../data/ip';
import type { LearnWords } from '../../data/learn';
import type { ProverWords } from '../../data/prover';
import { fmt } from '../../lib/format';
import { deepProver } from './judge';
import { type Ctx, has, whole } from './kinds';
import { type Draft, empty, figure, hero, type Line, nil, post, pre, shown } from './lines';
import type { Steps } from './steps';

export type Words = { D: LearnWords; PW: ProverWords };
export type Env = { S: Steps; W: Words; NP: number; NR: number };

/* the model's cost to serve one reply */
export const serveOf = (c: Ctx): string | null => shown(c.sv.usd_per_reply, fmt.usd);
/* the cause of a missing figure, as a card prints it: the model's serving cause where the serving is what is
   missing, else the figure's own reason in the site's words */
export const whyNot = (c: Ctx, f: Figure | null): string => causeOf(f, has(c.sv.usd_per_reply) ? null : c.sv.cause);

/* the share of one proof a reply is, under the proving cost */
function share(proved: string | null, rp: number | null): string {
  if (proved == null || !rp) return '';
  return rp === 1 ? 'one proof' : `1/${rp} of one proof`;
}

export function costBodies(_E: Env): Readonly<Record<string, (c: Ctx) => Draft>> {
  return {
    writing: (c) => {
      const total = shown(c.s.total_x, fmt.x);
      const usd = shown(c.s.usd_per_reply, fmt.usd);
      const sv = serveOf(c);
      const call: Line[] =
        whole(c) && total != null && usd != null && sv != null
          ? [
              ...pre('Generating and proving one reply costs'),
              ...hero(total),
              ...post('plain serving'),
              { k: 'sum', total: usd, serve: sv },
            ]
          : [...pre('Generating and proving one reply, relative to serving'), ...nil, ...post(whyNot(c, c.s.total_x))];
      return {
        ...empty,
        places: [
          { at: 'model', fig: shown(c.s.generation_usd, fmt.usd), lab: 'to generate it', lab2: '' },
          { at: 'proof', fig: shown(c.s.proving_usd, fmt.usd), lab: 'to prove it', lab2: '' },
        ],
        call,
        terms: ['Cost vs serving', 'Generation'],
        deep: [deepProver(c, 'cost', 'Cost')],
      };
    },
    proving: (c) => {
      const proved = shown(c.s.proving_usd, fmt.usd);
      return {
        ...empty,
        places: [
          { at: 'prompt', fig: serveOf(c), lab: 'to serve it', lab2: '' },
          { at: 'proof', fig: proved, lab: 'to prove it', lab2: share(proved, c.s.replies_per_proof) },
        ],
        call: figure(
          'Proving one reply costs',
          shown(c.s.proving_x, fmt.x),
          'plain serving',
          'Proving cost relative to serving',
          whyNot(c, c.s.proving_x),
        ),
        terms: ['Proving vs serving'],
        deep: [deepProver(c, 'cost', 'Cost')],
      };
    },
    'one-time-work': (c) => ({
      ...empty,
      call: figure(
        'Before proving any replies, the prover spends',
        shown(c.s.once.usd, fmt.usd),
        'on one-time setup',
        'One-time setup cost',
        causeOf(c.s.once.usd, null),
      ),
      terms: ['One-time work'],
      deep: [deepProver(c, 'cost', 'Cost')],
    }),
  };
}
