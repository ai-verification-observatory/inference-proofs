/* What the steps of the cost say (Draft, lines.ts): proving one reply, the two sides of the request, writing then
   proving, the one-time work. Pure; figures through lib/format.ts. */
import { rule } from '../../app/addr';
import { causeOf, val } from '../../card/model';
import type { Figure } from '../../data/ip';
import type { LearnWords } from '../../data/learn';
import type { ProverWords } from '../../data/prover';
import type { RulesWords } from '../../data/rules';
import { fmt } from '../../lib/format';
import { cap } from '../../lib/text';
import { retire } from './def';
import { deepProver } from './judge';
import { type Ctx, has } from './kinds';
import { type Draft, empty, figure, hero, type Line, nil, post, pre, type Side, shown } from './lines';
import { textOf } from './marks';
import type { Steps } from './steps';

export type Words = { D: LearnWords; PW: ProverWords; rules: RulesWords };
export type Env = { S: Steps; W: Words; NP: number; NR: number };

/* the model's time to serve one reply */
export const serveOf = (c: Ctx): string | null => shown(c.sv.gpu_s, fmt.gpus);
/* the cause of a missing figure, as a card prints it: the model's serving cause where the serving is what is
   missing, else the figure's own reason in the site's words */
export const whyNot = (c: Ctx, f: Figure | null): string => causeOf(f, has(c.sv.gpu_s) ? null : c.sv.cause);

/* each side as a division: its proving time over its own serving time */
function sides(c: Ctx): readonly [Side, Side] | null {
  const sd = c.s.sides;
  if (!sd) return null;
  const mx = Math.max(val(sd.prompt.serving_gpu_s) ?? 0, val(sd.reply.serving_gpu_s) ?? 0);
  const one = (id: 'prompt' | 'reply'): Side => {
    const o = sd[id];
    const sv = val(o.serving_gpu_s) ?? 0;
    return {
      id,
      prove: shown(o.proving_gpu_s, fmt.gpus),
      serve: fmt.gpus(sv),
      len: mx > 0 ? sv / mx : 0,
      x: shown(o.proving_x, fmt.x),
    };
  };
  return [one('prompt'), one('reply')];
}

/* how the split was taken, in the prover's page's line; built from the record in the same words when it holds none */
function sidesNote(E: Env, c: Ctx): string {
  const sd = c.s.sides;
  const np = sd?.positions?.prompt ?? E.NP;
  const nr = sd?.positions?.reply ?? E.NR;
  const how =
    sd?.proving_core === 'adapter_phases'
      ? 'proving of each side as the adapter reports it, the rest apportioned by position'
      : 'proving apportioned by position';
  const t = String(E.W.PW[c.s.id]?.cost?.sides_note ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\{prompt_positions\}/g, String(np))
    .replace(/\{reply_positions\}/g, String(nr));
  return cap(t && !/[{}]/.test(t) ? t : `${how}: ${np} prompt, ${nr} reply`);
}

/* why a board holds no figures by side, in the rules' sentence (Checks, under Tokens per second) */
function notBySide(E: Env): string {
  const sec = E.W.rules.checks.sections.find((x) => x.id === 'figures');
  const row = sec?.entries.flatMap((e) => e.rows).find((r) => /not timed separately/.test(r.h ?? ''));
  if (!row) return '';
  return retire(
    String(row.h)
      .replace(/<[^>]+>/g, '')
      .replace(/&#x27;/g, "'"),
  );
}

/* the share of one proof a reply is, under the proving time */
function share(proved: string | null, rp: number | null): string {
  if (proved == null || !rp) return '';
  return rp === 1 ? 'one proof' : `1/${rp} of one proof`;
}

export function costBodies(E: Env): Readonly<Record<string, (c: Ctx) => Draft>> {
  const bySide = (c: Ctx): boolean => !E.S.list.find((s) => s.id === 'two-sides')?.nil?.(c);
  const whole = (c: Ctx): boolean => has(c.s.total_x) && has(c.s.total_gpu_s) && has(c.sv.gpu_s);
  return {
    proving: (c) => {
      const proved = shown(c.s.proving_gpu_s, fmt.gpus);
      return {
        ...empty,
        places: [
          { at: 'prompt', fig: serveOf(c), lab: 'to serve it', lab2: '' },
          { at: 'proof', fig: proved, lab: 'to prove it', lab2: share(proved, c.s.replies_per_proof) },
        ],
        call: figure(
          'Proving one reply costs',
          shown(c.s.proving_x, fmt.x),
          'serving it',
          'Proving one reply, as a multiple of serving it',
          whyNot(c, c.s.proving_x),
        ),
        terms: ['Proving vs serving'],
        deep: [deepProver(c, 'cost', 'Cost'), { label: 'Rules: Proving vs serving', to: rule('figures', 'proving') }],
      };
    },
    'two-sides': (c) => {
      const sd = c.s.sides;
      const two = sides(c);
      const deep = [deepProver(c, 'cost', 'Cost')];
      if (!sd || !two || !bySide(c))
        return {
          ...empty,
          call: [...pre('Proving each side, as a multiple of serving that side'), ...nil, ...post(sd?.cause)],
          mean: sd ? [] : [textOf(notBySide(E))],
          deep,
        };
      const pp = val(sd.prompt.proving_x) ?? 0;
      const rp = val(sd.reply.proving_x) ?? 0;
      const ps = val(sd.prompt.serving_gpu_s) ?? 0;
      const rs = val(sd.reply.serving_gpu_s) ?? 0;
      const hi = pp > rp && ps < rs && (val(sd.prompt.proving_gpu_s) ?? 0) <= (val(sd.reply.proving_gpu_s) ?? 0) * 1.02;
      const say = hi
        ? 'The prompt side’s multiple is higher because a prompt is cheaper to serve, not costlier to prove.'
        : 'Each side has its own multiple: its proving time divided by its own serving time.';
      return {
        ...empty,
        call: [
          { k: 'say', r: textOf(say) },
          { k: 'sides', sides: two },
        ],
        note: sidesNote(E, c),
        deep,
      };
    },
    writing: (c) => {
      const total = shown(c.s.total_x, fmt.x);
      const gpu = shown(c.s.total_gpu_s, fmt.gpus);
      const sv = serveOf(c);
      const call: Line[] =
        whole(c) && total != null && gpu != null && sv != null
          ? [
              ...pre('Writing a reply this prover’s way, then proving it, costs'),
              ...hero(total),
              ...post('serving it'),
              { k: 'sum', total: gpu, serve: sv },
            ]
          : [
              ...pre('Writing a reply this prover’s way, then proving it, as a multiple of serving it'),
              ...nil,
              ...post(whyNot(c, c.s.total_x)),
            ];
      return {
        ...empty,
        places: [
          { at: 'model', fig: shown(c.s.generation_gpu_s, fmt.gpus), lab: 'for the prover to write it', lab2: '' },
          { at: 'proof', fig: shown(c.s.proving_gpu_s, fmt.gpus), lab: 'to prove it', lab2: '' },
        ],
        call,
        terms: ['Generation'],
        deep: [deepProver(c, 'cost', 'Cost'), { label: 'Rules: Cost vs serving', to: rule('figures', 'multiple') }],
      };
    },
    'one-time-work': (c) => ({
      ...empty,
      call: figure(
        'Before any reply, the prover spends',
        shown(c.s.once.gpu_s, fmt.gpuh),
        'once, whatever the request',
        'GPU time spent once, before any reply',
        causeOf(c.s.once.gpu_s, null),
      ),
      terms: ['One-time work'],
      deep: [deepProver(c, 'cost', 'Cost'), { label: 'Rules: One-time work', to: rule('figures', 'one-time') }],
    }),
  };
}
