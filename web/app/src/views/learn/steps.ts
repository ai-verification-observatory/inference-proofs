/* The steps of Learn (list.ts) as the route and the view read them: a step by its id, a number or another name, the
   step a part of the card leads to, what the card has printed at a step and on which side, the step a move lands on
   for a prover (passing over a step it has no figure for). Pure: read by the route (def.ts) and by the view. */
import type { IP } from '../../data/ip';
import { ALIAS0, CHECK_STEP, CRIT_STEP, type Ctx, type Step } from './kinds';
import { stepList } from './list';

const BASE = ['name', 'model', 'imprint', 'pin'] as const;

export type Steps = {
  list: readonly Step[];
  LAST: number;
  CK: readonly string[];
  CR: readonly string[];
  /* the index of a step by its id, a number from 1, or another name; -1 when none */
  index(id: string | null | undefined): number;
  /* the step a part of the card leads to */
  partStep(part: string): string | null;
  /* the parts printed once step i is reached */
  printedAt(i: number): string[];
  /* the side the card shows at step i */
  sideAt(i: number): 'front' | 'back';
  isNil(i: number, c: Ctx): boolean;
  /* the step d steps from i, passing over a step this prover has no figure for */
  from(i: number, d: number, c: Ctx): number;
  /* the first step of a chapter this prover has a figure for */
  chapterStart(ch: number, c: Ctx): number;
};

const made = new WeakMap<IP, Steps>();

export function steps(ip: IP): Steps {
  const was = made.get(ip);
  if (was) return was;
  const CK = Object.keys(ip.check_names);
  const CR = Object.keys(ip.criteria_names);
  const list = stepList(ip);
  const LAST = list.length - 1;
  const si = (id: string): number => list.findIndex((s) => s.id === id);
  const ALIAS: Record<string, string> = { ...ALIAS0 };
  for (const k of CK) {
    const to = CHECK_STEP[k];
    if (to) {
      ALIAS[k] = to;
      ALIAS[`check:${k}`] = to;
    }
  }
  Object.assign(ALIAS, { fidelity: 'fidelity' });
  for (const k of CR) {
    const to = CRIT_STEP[k];
    if (to) {
      ALIAS[k] = to;
      ALIAS[`criterion:${k}`] = to;
    }
  }
  const isNil = (i: number, c: Ctx): boolean => !!list[i]?.nil?.(c);
  const out: Steps = {
    list,
    LAST,
    CK,
    CR,
    index(id) {
      const t = String(id ?? '').toLowerCase();
      if (/^\d+$/.test(t)) return Math.max(0, Math.min(LAST, +t - 1));
      let i = si(t);
      const a = Object.hasOwn(ALIAS, t) ? ALIAS[t] : undefined;
      if (i < 0 && a) i = si(a);
      return i;
    },
    partStep(p) {
      if (p === 'criteria') return 'criteria';
      if (p === 'checks') return 'run-check';
      const s = list.find((x) => x.part === p || (x.also ?? []).includes(p));
      if (s) return s.id;
      if (p === 'model') return 'models';
      return p === 'name' ? 'request' : null;
    },
    printedAt(i) {
      const o = new Set<string>(BASE);
      for (const s of list.slice(0, i + 1)) {
        if (s.part) o.add(s.part);
        for (const p of s.also ?? []) o.add(p);
      }
      return [...o];
    },
    sideAt(i) {
      for (let k = i; k >= 0; k--) {
        const sd = list[k]?.side;
        if (sd) return sd;
      }
      return 'front';
    },
    isNil,
    from(i, d, c) {
      let n = i + d;
      while (n > 0 && n < LAST && isNil(n, c)) n += d;
      return n;
    },
    chapterStart(ch, c) {
      const ks = list.map((_s, k) => k).filter((k) => list[k]?.ch === ch);
      const k = ks.find((x) => !isNil(x, c));
      return k ?? ks[0] ?? 0;
    },
  };
  made.set(ip, out);
  return out;
}
