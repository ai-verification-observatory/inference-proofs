/* The steps of Learn (js/learn.js STEPS, without their bodies): 25 steps in 6 chapters, one request followed until the
   card is whole. What each step lights in the drawing, the part of the card it prints and the side it prints on, the
   names other places give a step (ALIAS), and which steps a prover has no figure for (nil: its tab stays, Next and
   Previous pass over it). Pure: read by the route (def.ts) and by the view. */
import type { BoardSystem } from '../../app/board';
import type { Figure, IP, Rung } from '../../data/ip';

export type It = 'once' | 'prompt' | 'model' | 'reply' | 'proof' | 'verifier';
export const ALLP: readonly It[] = ['once', 'prompt', 'model', 'reply', 'proof', 'verifier'];
export type Span = readonly [It, It];

/* the chapters: their name, and the short name of the rail */
export const CH: readonly (readonly [string, string])[] = [
  ['The request', 'Request'],
  ['The cost', 'Cost'],
  ['The proof', 'Proof'],
  ['Our six checks', 'Checks'],
  ['Trust in a proof', 'Trust'],
  ['The card', 'Card'],
];

/* a prover on its model: what a step reads */
export type Ctx = { s: BoardSystem; r: Rung; sv: Rung['serving']; name: string; model: string };
export const shortModel = (m: string): string => String(m).split(' ').slice(0, 3).join(' ');
export const ctx = (s: BoardSystem): Ctx => ({
  s,
  r: s.rungRef,
  sv: s.rungRef.serving,
  name: s.name,
  model: shortModel(s.rungRef.model),
});

export const val = (o: Figure | number | null | undefined): number | null =>
  o != null && typeof o === 'object' ? o.v : (o ?? null);
export const has = (o: Figure | number | null | undefined): boolean => val(o) != null;

/* the figures a step needs: by side, and of the whole */
export function bySide(c: Ctx): boolean {
  const sd = c.s.sides;
  return !!(
    sd &&
    has(sd.prompt.proving_x) &&
    has(sd.reply.proving_x) &&
    has(sd.prompt.serving_gpu_s) &&
    has(sd.reply.serving_gpu_s)
  );
}
export const whole = (c: Ctx): boolean => has(c.s.total_x) && has(c.s.total_gpu_s) && has(c.sv.gpu_s);
export const perProof = (n: number): string => (n === 1 ? '1 reply' : `${n} replies`);

export type Draw = {
  lit: readonly It[];
  at: Span;
  alt?: 'model' | 'prompt' | 'reply';
  strike?: boolean;
  verdict: Readonly<Record<string, string>>;
};
const REJ = { held: 'Rejected', failed: 'Accepted' };
export const CHECK_DRAW: Readonly<Record<string, Draw>> = {
  run: {
    lit: ['prompt', 'model', 'reply', 'proof', 'verifier'],
    at: ['prompt', 'verifier'],
    verdict: { held: 'Accepted' },
  },
  model: { lit: ['model', 'proof', 'verifier'], at: ['model', 'model'], alt: 'model', verdict: REJ },
  prompt: { lit: ['prompt', 'proof', 'verifier'], at: ['prompt', 'prompt'], alt: 'prompt', verdict: REJ },
  reply: { lit: ['reply', 'proof', 'verifier'], at: ['reply', 'reply'], alt: 'reply', verdict: REJ },
  no_weight_file: {
    lit: ['prompt', 'reply', 'proof', 'verifier'],
    at: ['verifier', 'verifier'],
    strike: true,
    verdict: { held: 'Verdict reached' },
  },
  fidelity: { lit: ['model', 'reply'], at: ['model', 'reply'], verdict: {} },
};
const CRIT_DRAW: Readonly<Record<string, { lit: readonly It[]; at: Span }>> = {
  unforgeable: { lit: ['proof', 'verifier'], at: ['proof', 'proof'] },
  weights_hidden: { lit: ['model', 'proof'], at: ['model', 'proof'] },
  faithful_model: { lit: ['model', 'reply'], at: ['model', 'reply'] },
  machine_checked: { lit: ['proof', 'verifier'], at: ['verifier', 'verifier'] },
  no_trusted_party: { lit: ['once', 'verifier'], at: ['once', 'once'] },
};
export const CHECK_STEP: Readonly<Record<string, string>> = {
  run: 'run-check',
  model: 'model-check',
  prompt: 'prompt-check',
  reply: 'reply-check',
  no_weight_file: 'verify-check',
  fidelity: 'fidelity-check',
};
export const CRIT_STEP: Readonly<Record<string, string>> = {
  unforgeable: 'integrity',
  weights_hidden: 'confidentiality',
  faithful_model: 'fidelity-criterion',
  machine_checked: 'formally-verified',
  no_trusted_party: 'trust-assumptions',
};

export type Step = {
  id: string;
  ch: number;
  title: string;
  /* the name in the row of tabs and the hub's list, when it is not the title */
  tab?: string;
  check?: string;
  crit?: string;
  /* the part of the card the step prints, and the parts printed with it */
  part?: string;
  also?: readonly string[];
  /* the part pointed at, when the step prints none */
  mark?: string;
  /* the side of the card the step prints on */
  side?: 'front' | 'back';
  lit: readonly It[];
  brk: readonly Span[];
  born?: readonly It[];
  play?: 'both' | 'write';
  scan?: boolean;
  fid?: boolean;
  subs?: boolean;
  labels?: false;
  final?: boolean;
  /* the step has no figure for this prover */
  nil?: (c: Ctx) => boolean;
  /* the tag on the proof: the replies one proof covers */
  ptag?: (c: Ctx) => string;
};

const ALIAS0: Readonly<Record<string, string>> = {
  proof: 'statement',
  once: 'one-time-work',
  'one-time': 'one-time-work',
  total: 'writing',
  cost: 'proving',
  sides: 'two-sides',
  'prompt-side': 'two-sides',
  'reply-side': 'two-sides',
  size: 'proof-size',
  verify: 'checking',
  'verify-time': 'checking',
  'check-time': 'checking',
  checks: 'run-check',
  check: 'run-check',
  passed: 'standing',
  trust: 'criteria',
  glyph: 'criteria',
  model: 'models',
  position: 'models',
  sessions: 'proving',
  'fidelity-figure': 'fidelity',
  multiple: 'proving',
  'replies-per-proof': 'proving',
  name: 'request',
  imprint: 'card',
  pin: 'card',
  order: 'models',
  'the-card': 'card',
};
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
  const ALLP_ = ALLP;
  const list: Step[] = [
    {
      id: 'request',
      ch: 0,
      title: 'One request',
      lit: ['prompt', 'model', 'reply'],
      brk: [['prompt', 'reply']],
      subs: true,
      play: 'both',
    },
    {
      id: 'serving',
      ch: 0,
      title: 'Serving',
      lit: ['prompt', 'model', 'reply'],
      brk: [['prompt', 'reply']],
      mark: 'model',
      nil: (c) => !has(c.sv.gpu_s),
    },
    {
      id: 'statement',
      ch: 0,
      title: 'What a proof shows',
      lit: ['prompt', 'model', 'reply', 'proof', 'verifier'],
      brk: [['prompt', 'proof']],
      born: ['proof', 'verifier'],
    },
    {
      id: 'proving',
      ch: 1,
      title: 'Proving one reply',
      part: 'proving',
      also: ['replies-per-proof'],
      side: 'front',
      lit: ['prompt', 'model', 'reply', 'proof'],
      brk: [
        ['prompt', 'reply'],
        ['proof', 'proof'],
      ],
      nil: (c) => !has(c.s.proving_x),
      ptag: (c) => (c.s.replies_per_proof ? perProof(c.s.replies_per_proof) : ''),
    },
    {
      id: 'two-sides',
      ch: 1,
      title: 'Reading, writing',
      mark: 'proving',
      lit: ['prompt', 'reply'],
      brk: [
        ['prompt', 'prompt'],
        ['reply', 'reply'],
      ],
      nil: (c) => !bySide(c),
    },
    {
      id: 'writing',
      ch: 1,
      title: 'Writing, then proving',
      part: 'total',
      side: 'back',
      lit: ['prompt', 'model', 'reply', 'proof'],
      brk: [
        ['model', 'reply'],
        ['proof', 'proof'],
      ],
      play: 'write',
      nil: (c) => !whole(c),
    },
    {
      id: 'one-time-work',
      ch: 1,
      title: 'One-time work',
      part: 'one-time',
      side: 'back',
      lit: ['once', 'model'],
      brk: [['once', 'once']],
      born: ['once'],
      nil: (c) => !has(c.s.once.gpu_s),
    },
    {
      id: 'proof-size',
      ch: 2,
      title: 'Proof size',
      part: 'proof-size',
      side: 'front',
      lit: ['proof'],
      brk: [['proof', 'proof']],
      nil: (c) => !has(c.s.proof_bytes),
    },
    {
      id: 'checking',
      ch: 2,
      title: 'Checking the proof',
      part: 'verify-time',
      side: 'front',
      lit: ['prompt', 'reply', 'proof', 'verifier'],
      brk: [['verifier', 'verifier']],
      scan: true,
      nil: (c) => !has(c.s.verify_s),
    },
    {
      id: 'fidelity',
      ch: 2,
      title: 'The proved copy',
      part: 'fidelity',
      side: 'front',
      lit: ['model', 'reply'],
      brk: [['model', 'reply']],
      fid: true,
      nil: (c) => c.s.fidelity.percent == null,
    },
    ...CK.map((k): Step => {
      const d = CHECK_DRAW[k] ?? { lit: [], at: ['model', 'model'] as const, verdict: {} };
      const name = ip.check_names[k] ?? k;
      return {
        id: CHECK_STEP[k] ?? `${k}-check`,
        ch: 3,
        title: `${name} check`,
        /* the sixth check is named apart from the criterion Fidelity, wherever its step is listed */
        tab: k === 'fidelity' ? `${name} check` : name,
        check: k,
        part: `check:${k}`,
        side: 'back',
        lit: d.lit,
        brk: [d.at],
        scan: k !== 'fidelity',
      };
    }),
    {
      id: 'standing',
      ch: 3,
      title: 'Passed, or not yet',
      part: 'standing',
      also: ['position'],
      side: 'front',
      lit: ALLP_,
      brk: [],
      labels: false,
    },
    { id: 'criteria', ch: 4, title: 'Five criteria', lit: ALLP_, brk: [], labels: false },
    ...CR.map((k): Step => {
      const d = CRIT_DRAW[k] ?? { lit: [], at: ['model', 'model'] as const };
      return {
        id: CRIT_STEP[k] ?? k,
        ch: 4,
        title: ip.criteria_names[k] ?? k,
        crit: k,
        part: `criterion:${k}`,
        side: 'front',
        lit: d.lit,
        brk: [d.at],
      };
    }),
    {
      id: 'models',
      ch: 5,
      title: 'One model at a time',
      mark: 'model',
      lit: ['model'],
      brk: [['model', 'model']],
      nil: (c) => !has(c.sv.gpu_s),
    },
    { id: 'card', ch: 5, title: 'The card', final: true, lit: [], brk: [] },
  ];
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
  ALIAS.fidelity = 'fidelity';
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
      return p === 'model' ? 'models' : p === 'name' ? 'request' : null;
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
