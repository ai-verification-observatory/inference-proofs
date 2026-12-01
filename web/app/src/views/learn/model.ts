/* What each step of Learn says (js/learn.js STEPS[].body), the article's body, the last step's lines: markup as
   learn.js wrote it, as strings (rendered where learn.js wrote innerHTML), with the app's hrefs. Every figure is read
   or computed from the board as learn.js read it; units are the card's (lib/format.ts fmt). Sentences written for
   Learn are learn.js's own (`own` there), copied as they are. */
import { href, model as modelAddr, prover as proverAddr, rule } from '../../app/addr';
import type { Board } from '../../app/board';
import { reading as cardReading, standing as cardStanding, type Standing, type World } from '../../card';
import { ask as cardAsk } from '../../card/model';
import type { Check, Criterion, Figure } from '../../data/ip';
import type { LearnWords } from '../../data/learn';
import type { ProverWords } from '../../data/prover';
import type { RulesWords } from '../../data/rules';
import type { View } from '../../data/view';
import { checkInk, gradeInk } from '../../frame/pieces';
import { fmt, sig } from '../../lib/format';
import { vars } from '../../lib/vars';
import { retire, stepHref } from './def';
import type { Place } from './draw';
import { CHECK_DRAW, type Ctx, has, perProof, type Step, type Steps, shortModel, val } from './steps';
import { ah, cap, esc, type Texts } from './text';

export const F = { ...fmt, gpus: (s: number): string => `${sig(s)} GPU-s` };

/* a figure with its unit, as learn.js printed it ('40.85×', '0.1918 GPU-s') */
export function figHTML(t: string): string {
  const m = /^(.*?)(×| (?:ms|s|MB|GPU-h|GPU-s|%))$/.exec(String(t));
  return m
    ? `<span class="fig"><b>${esc(m[1])}</b><i${m[2] === '×' ? ' class="x"' : ''}>${esc((m[2] ?? '').trim())}</i></span>`
    : `<span class="fig"><b>${esc(t)}</b></span>`;
}
const pre = (t: string | null | undefined): string => (t ? `<p class="learn-pre">${esc(t)}</p>` : '');
const post = (t: string | null | undefined): string => (t ? `<p class="learn-pre is-post">${esc(t)}</p>` : '');
const hero = (t: string): string => `<p class="learn-hero" data-fly>${figHTML(t)}</p>`;
const nilHero = (t: string): string => `<p class="learn-hero is-nil"><span class="fig"><b>${esc(t)}</b></span></p>`;
const say = (h: string): string => `<p class="learn-say">${h}</p>`;
const sub = (h: string): string => (h ? `<p class="learn-sub">${h}</p>` : '');
const cell = (cls: string): string => `<i class="cell ${cls || 'is-hollow'}" aria-hidden="true"></i>`;
const mark = (word: string, cls: string): string => `<span class="mark">${cell(cls)}<b>${esc(word)}</b></span>`;
/* learn.js's own inks of a state mark beside its words */
const lGradeInk = (c: Pick<Criterion, 'ink' | 'step'>): string =>
  c.ink === 'green'
    ? 'is-green'
    : c.ink === 'amber'
      ? `is-amber${c.step === 'amber_lower' ? ' is-lower' : ''}`
      : c.ink === 'red'
        ? 'is-red'
        : 'is-hollow';
const lCheckInk = (k: Pick<Check, 'state'>): string =>
  k.state === 'held' ? 'is-green' : k.state === 'failed' ? 'is-red' : 'is-hollow';

export { lCheckInk, lGradeInk };

/* where the prompt's side stands under the drawing: its left, its width, the bar of the longest serving time */
export type Align = { ml: number; w: number; bar: number };

export type Body = {
  call: string;
  places?: Place[];
  sides?: boolean;
  terms?: string[];
  mean?: string[];
  note?: string;
  rule?: { label: string; html: string } | null;
  deep: [string, string][];
};

export type Model = {
  T: Texts;
  S: Steps;
  b: Board;
  L: View['learn'];
  D: LearnWords;
  NP: number;
  NR: number;
  body(st: Step, c: Ctx): Body;
  sidesHTML(c: Ctx, al: Align | null): string;
  reading(c: Ctx, k: string): boolean;
  standing(c: Ctx): Standing;
  /* the last step: one row a thing printed on the card, on one side */
  sources(
    c: Ctx,
    side: 'front' | 'back',
    has: (part: string) => boolean,
  ): { part: string; label: string; h: string; step: string }[];
};

export function learnModel(
  b: Board,
  view: View,
  T: Texts,
  S: Steps,
  D: LearnWords,
  PW: ProverWords,
  rules: RulesWords,
  w: World,
): Model {
  const L = view.learn;
  const IP = b.ip;
  const NP = IP.request.prompt_tokens;
  const NR = IP.request.output_tokens;
  const { words, gtext, art, term: _term, page, sents, clip, inline, STATEMENT } = T;
  void _term;
  const deepProver = (c: Ctx, section: string, label: string): [string, string] => [
    `${c.name}: ${label}`,
    proverAddr(c.s.id, section),
  ];
  const copyPct = (c: Ctx, id: string): number | null => c.r.fidelity_copies.find((x) => x.id === id)?.percent ?? null;
  /* learn.js read a cause from the figure, which a figure of the board never holds: the model's cause alone */
  const whyNot = (_o: Figure | null, c: Ctx): string => (!has(c.sv.gpu_s) && c.sv.cause) || '';
  const reading = (c: Ctx, k: string): boolean => cardReading(w, c.s, k);
  const readingLink = (): string =>
    `<a class="term learn-reading" href="${ah(rule('criteria', 'reading'))}">our reading</a>`;

  /* a check's state for this prover, with whose move it is when it is not decided */
  function stateLine(c: Ctx, k: string): string {
    const st = c.s.checks.find((x) => x.id === k);
    if (!st) return '';
    let t: string;
    if (st.state === 'held') t = `Passed for ${c.name}`;
    else if (st.state === 'failed') t = `Failed for ${c.name}`;
    else if (st.cause === 'not run') t = `Not run yet for ${c.name}`;
    else {
      const known = st.cause ? D.undecided.causes[st.cause] : undefined;
      const cause = known ? known.replace(/\.$/, '').replace(/^./, (x) => x.toLowerCase()) : (st.cause ?? '');
      t = `Not decided for ${c.name}${cause ? `: ${cause}` : ''}`;
    }
    return `<p class="learn-state" data-fly>${cell(lCheckInk(st))}<span>${esc(t)}</span></p>`;
  }
  /* the five criteria in their own order, each with its cell and its grade, as the card prints them */
  function scaleHTML(c: Ctx): string {
    return `<ol class="learn-five">${S.CR.map((id) => c.s.criteria.find((x) => x.id === id))
      .filter((k): k is Criterion => !!k)
      .map(
        (k) =>
          `<li><a data-step href="${ah(stepHref(stepOfCrit(k.id), { prover: c.s.id }))}">${esc(k.name)}</a>${mark(k.grade, gradeInk(k))}${reading(c, k.id) ? readingLink() : ''}</li>`,
      )
      .join('')}</ol>`;
  }
  const stepOfCrit = (k: string): string => S.list.find((s) => s.crit === k)?.id ?? 'criteria';
  const SCALE = ['Not met', 'Partly met', 'Mostly met', 'Met'];
  function trackHTML(c: Ctx, cr: Pick<Criterion, 'grade' | 'ink' | 'step' | 'id'>): string {
    const at = SCALE.indexOf(cr.grade);
    const mine =
      `<b class="learn-grade" data-fly><i class="learn-cell ${lGradeInk(cr)}"></i>${esc(cr.grade)}</b>` +
      (reading(c, cr.id) ? readingLink() : '');
    return `<p class="learn-track">${at < 0 ? `${mine}<i class="learn-gap"></i>` : ''}${SCALE.map((g, i) =>
      at === i ? mine : `<span class="${i === 3 ? 'is-end' : ''}">${g}</span>`,
    ).join('<i class="learn-ln"></i>')}</p>`;
  }
  /* each side as a division: its proving time over its own serving time */
  function sidesHTML(c: Ctx, al: Align | null): string {
    const sd = c.s.sides;
    if (!sd) return '';
    const mx = Math.max(val(sd.prompt.serving_gpu_s) ?? 0, val(sd.reply.serving_gpu_s) ?? 0);
    const one = (id: 'prompt' | 'reply'): string => {
      const o = sd[id];
      const sv = val(o.serving_gpu_s) ?? 0;
      return `<div class="learn-side-${id}"><p><em></em>${has(o.proving_gpu_s) ? figHTML(F.gpus(val(o.proving_gpu_s) ?? 0)) : '<b>not measured</b>'}<span>to prove</span></p><p><em>÷</em>${figHTML(F.gpus(sv))}<span>to serve</span></p><i class="learn-len ${vars({ '--len': +(sv / mx).toFixed(4) })}"></i><p class="is-res"><em>=</em>${has(o.proving_x) ? figHTML(F.x(val(o.proving_x) ?? 0)) : '<b>not measured</b>'}</p></div>`;
    };
    /* the two sides stand under the parts of the drawing they measure */
    const pc = al ? ` ${vars({ '--al-ml': `${al.ml}px`, '--al-w': `${al.w}px` })}` : '';
    return `<div class="learn-sides${al ? ` ${vars({ '--bar': `${al.bar}px` })}` : ''}">${one('prompt').replace('class="learn-side-prompt"', `class="learn-side-prompt${pc}"`)}${one('reply')}</div>`;
  }
  /* how the split was taken, in the site's line (a prover's page, Cost); built from the record in the same words when
     the page holds none */
  function sidesNote(c: Ctx): string {
    const sd = c.s.sides;
    const pos = sd?.positions;
    const np = pos?.prompt ?? NP;
    const nr = pos?.reply ?? NR;
    const built = `${sd?.proving_core === 'adapter_phases' ? 'proving of each side as the adapter reports it, the rest apportioned by position' : 'proving apportioned by position'}: ${np} prompt, ${nr} reply`;
    const t = String(PW[c.s.id]?.cost?.sides_note ?? '')
      .replace(/<[^>]+>/g, '')
      .replace(/\{prompt_positions\}/g, String(np))
      .replace(/\{reply_positions\}/g, String(nr));
    return cap(t && !/[{}]/.test(t) ? t : built);
  }
  /* why a board holds no figures by side, in the site's sentence (the Checks page, under Tokens per second) */
  function notBySide(): string {
    const sec = rules.checks.sections.find((x) => x.id === 'figures');
    const row = sec?.entries.flatMap((e) => e.rows).find((r) => /not timed separately/.test(r.h ?? ''));
    return row
      ? esc(
          retire(
            String(row.h)
              .replace(/<[^>]+>/g, '')
              .replace(/&#x27;/g, "'"),
          ),
        )
      : '';
  }
  const bySide = (c: Ctx): boolean => !S.list.find((s) => s.id === 'two-sides')?.nil?.(c);
  const whole = (c: Ctx): boolean => has(c.s.total_x) && has(c.s.total_gpu_s) && has(c.sv.gpu_s);
  const passage = (k: keyof LearnWords['passages']): string => D.passages[k];

  const BODIES: Record<string, (c: Ctx) => Body> = {
    request: () => ({
      call:
        pre('Every prover receives the exact same request') +
        hero(`${NP} + ${NR}`) +
        post('tokens: a prompt read, a reply written'),
      terms: ['Prover', 'Token'],
      deep: [['Rules: the six checks', rule('checks')]],
    }),
    serving: (c) => ({
      call: has(c.sv.gpu_s)
        ? pre('Serving one reply takes') + hero(F.gpus(val(c.sv.gpu_s) ?? 0))
        : pre('Serving one reply, in GPU time') + nilHero('not measured') + post(c.sv.cause),
      terms: ['Serving baseline'],
      mean: ['Every multiple that follows is a cost divided by this time.'],
      deep: [
        [c.model, modelAddr(c.r.id)],
        ['Rules: Cost vs serving', rule('figures', 'multiple')],
      ],
    }),
    statement: (c) => ({
      call: pre('An accepted proof shows') + say(esc(STATEMENT)),
      terms: ['Commitment'],
      mean: [words(page('proof-of-inference')?.summary, [1])],
      deep: [
        [
          'Article: What a proof shows',
          href(['learn', 'read', 'proof-of-inference'], { from: 'statement', prover: c.s.id }),
        ],
        deepProver(c, 'statement', 'Statement'),
      ],
    }),
    proving: (c) => ({
      places: [
        { at: 'prompt', fig: has(c.sv.gpu_s) ? F.gpus(val(c.sv.gpu_s) ?? 0) : 'not measured', lab: 'to serve it' },
        {
          at: 'proof',
          fig: has(c.s.proving_gpu_s) ? F.gpus(val(c.s.proving_gpu_s) ?? 0) : 'not measured',
          lab: 'to prove it',
          lab2:
            !has(c.s.proving_gpu_s) || !c.s.replies_per_proof
              ? ''
              : c.s.replies_per_proof === 1
                ? 'one proof'
                : `1/${c.s.replies_per_proof} of one proof`,
        },
      ],
      call: has(c.s.proving_x)
        ? pre('Proving one reply costs') + hero(F.x(val(c.s.proving_x) ?? 0)) + post('serving it')
        : pre('Proving one reply, as a multiple of serving it') +
          nilHero('not measured') +
          post(whyNot(c.s.proving_x, c)),
      terms: ['Proving vs serving'],
      deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Proving vs serving', rule('figures', 'proving')]],
    }),
    'two-sides': (c) => {
      const sd = c.s.sides;
      const deep: [string, string][] = [deepProver(c, 'cost', 'Cost')];
      if (!sd || !bySide(c))
        return {
          call:
            pre('Proving each side, as a multiple of serving that side') + nilHero('not measured') + post(sd?.cause),
          mean: [sd ? '' : notBySide()],
          deep,
        };
      const pp = val(sd.prompt.proving_x) ?? 0;
      const rp = val(sd.reply.proving_x) ?? 0;
      const ps = val(sd.prompt.serving_gpu_s) ?? 0;
      const rs = val(sd.reply.serving_gpu_s) ?? 0;
      const hi = pp > rp && ps < rs && (val(sd.prompt.proving_gpu_s) ?? 0) <= (val(sd.reply.proving_gpu_s) ?? 0) * 1.02;
      return {
        call: say(
          esc(
            hi
              ? 'The prompt side’s multiple is higher because a prompt is cheaper to serve, not costlier to prove.'
              : 'Each side has its own multiple: its proving time divided by its own serving time.',
          ),
        ),
        sides: true,
        note: sidesNote(c),
        mean: [],
        deep,
      };
    },
    writing: (c) => {
      const ok = whole(c);
      return {
        places: [
          {
            at: 'model',
            fig: has(c.s.generation_gpu_s) ? F.gpus(val(c.s.generation_gpu_s) ?? 0) : 'not measured',
            lab: 'for the prover to write it',
          },
          {
            at: 'proof',
            fig: has(c.s.proving_gpu_s) ? F.gpus(val(c.s.proving_gpu_s) ?? 0) : 'not measured',
            lab: 'to prove it',
          },
        ],
        call: ok
          ? pre('Writing a reply this prover’s way, then proving it, costs') +
            hero(F.x(val(c.s.total_x) ?? 0)) +
            post('serving it') +
            `<p class="learn-sum">${figHTML(F.gpus(val(c.s.total_gpu_s) ?? 0))}<span>to write it and prove it</span><em>÷</em>${figHTML(F.gpus(val(c.sv.gpu_s) ?? 0))}<span>to serve it</span></p>`
          : pre('Writing a reply this prover’s way, then proving it, as a multiple of serving it') +
            nilHero('not measured') +
            post(whyNot(c.s.total_x, c)),
        terms: ['Generation'],
        deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Cost vs serving', rule('figures', 'multiple')]],
      };
    },
    'one-time-work': (c) => ({
      call: has(c.s.once.gpu_s)
        ? pre('Before any reply, the prover spends') +
          hero(F.gpuh(val(c.s.once.gpu_s) ?? 0)) +
          post('once, whatever the request')
        : pre('GPU time spent once, before any reply') + nilHero('not measured'),
      terms: ['One-time work'],
      deep: [deepProver(c, 'cost', 'Cost'), ['Rules: One-time work', rule('figures', 'one-time')]],
    }),
    'proof-size': (c) => ({
      call: has(c.s.proof_bytes)
        ? pre('The proof weighs') + hero(F.mb(val(c.s.proof_bytes) ?? 0)) + post('per reply')
        : pre('Proof size per reply') + nilHero('not measured'),
      terms: ['Proof'],
      mean: [words(clip(D.figures['proof-size'] ?? '', ' ('))],
      deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Proof size per reply', rule('figures', 'proof-size')]],
    }),
    checking: (c) => ({
      call: has(c.s.verify_s)
        ? pre('Checking the proof takes') + hero(F.s(val(c.s.verify_s) ?? 0)) + post('per reply')
        : pre('Time to check the proof, per reply') + nilHero('not measured'),
      terms: ['Verifier'],
      mean: [art('how-a-check-works', 'The [[verifier]] receives only')],
      deep: [deepProver(c, 'cost', 'Cost'), ['Rules: Verify time per reply', rule('figures', 'check-time')]],
    }),
    fidelity: (c) => {
      const f = c.s.fidelity.percent;
      const deep: [string, string][] = [
        deepProver(c, 'fidelity', 'Fidelity'),
        ['Rules: Fidelity figure', rule('figures', 'fidelity-figure')],
      ];
      if (f == null)
        return {
          call: pre('Reply positions where the proved copy picks the original model’s token') + nilHero('not measured'),
          terms: ['Quantization'],
          deep,
        };
      const q8 = copyPct(c, 'q8_0');
      const q4 = copyPct(c, 'q4_k_m');
      return {
        call:
          pre('The proved copy picks the original model’s token at') +
          hero(F.pct(f)) +
          post('of reply positions') +
          (q8 != null && q4 != null
            ? `<p class="learn-pair"><span>${figHTML(F.pct(q8))}<i>8-bit copy</i></span><span>${figHTML(F.pct(q4))}<i>4-bit copy</i></span></p>`
            : ''),
        terms: ['Quantization'],
        note: `Drawing: ${NR - Math.round((NR * f) / 100)} of ${NR} positions dimmed, not the real ones.`,
        deep,
      };
    },
    standing: (c) => ({
      call: `<p class="learn-hero is-word" data-fly><span class="fig"><b>${esc(c.s.standing)}</b></span></p>${post(cap(cardStanding(w, c.s).detail))}`,
      mean: [words(passage('passed'), [2]), c.s.passed ? '' : words(D.undecided.lead, [0, 1])],
      deep: [deepProver(c, 'checks', 'Checks'), ['Rules: the six checks', rule('checks')]],
    }),
    criteria: (c) => ({
      call: say(words(passage('not_tested'), [0])) + sub(words(passage('not_tested'), [1])) + scaleHTML(c),
      mean: [words(gtext('Glyph'), [2])],
      deep: [deepProver(c, 'criteria', 'Criteria'), ['Rules: Criteria and grades', rule('criteria')]],
    }),
    models: (c) => {
      const others = b.rungs
        .filter((r) => r.id !== c.r.id)
        .map(
          (r) =>
            `<span><b>${esc(shortModel(r.model))}</b>${has(r.serving.gpu_s) ? figHTML(F.gpus(val(r.serving.gpu_s) ?? 0)) : '<i>not measured</i>'}</span>`,
        )
        .join('');
      return {
        call: `${
          has(c.sv.gpu_s)
            ? pre(`${c.name}’s multiples are all divided by`) +
              hero(F.gpus(val(c.sv.gpu_s) ?? 0)) +
              post(`${c.model}’s serving time`)
            : pre(`${c.name}’s multiples would be divided by the time to serve one reply on ${c.model}`) +
              nilHero('not measured') +
              post(c.sv.cause)
        }<p class="learn-others">${others}</p>`,
        mean: [art('how-a-check-works', 'Systems on different models')],
        deep: [
          ['Rules: Order of the cards', rule('order')],
          [c.model, modelAddr(c.r.id)],
        ],
      };
    },
  };
  const CHECK_MEAN: Record<string, () => string> = {
    run: () => words(passage('binding'), [0]),
    model: () => art('how-a-check-works', 'Because each tampered test'),
    prompt: () => art('proof-of-inference', 'Passing these checks'),
    reply: () => words(gtext('Passed (check)'), [1]),
    no_weight_file: () => art('how-a-check-works', 'The [[verifier]] receives only'),
    fidelity: () => '',
  };
  const CHECK_TERM: Record<string, string> = { fidelity: 'Matched leading tokens' };
  function checkBody(k: string, c: Ctx): Body {
    const st = c.s.checks.find((x) => x.id === k);
    const d = D.checks[k] ?? { says: '', passes: '', fails: '' };
    const name = IP.check_names[k] ?? k;
    return {
      call: say(words(d.says)) + stateLine(c, k),
      terms: CHECK_TERM[k] ? [CHECK_TERM[k]] : [],
      mean: [
        CHECK_MEAN[k]?.() ?? '',
        st && st.state !== 'held' && st.state !== 'failed' ? words(D.undecided.lead, [0]) : '',
      ],
      rule: {
        label: 'The rule',
        html: `<dl class="learn-rule"><div><dt>Passes when</dt><dd>${words(d.passes)}</dd></div><div><dt>Fails when</dt><dd>${words(d.fails)}</dd></div></dl>`,
      },
      deep: [deepProver(c, 'checks', 'Checks'), [`Rules: ${name} check`, rule('checks', k)]],
    };
  }
  function critBody(k: string, c: Ctx): Body {
    const cr = c.s.criteria.find((x) => x.id === k) ?? {
      id: k,
      grade: 'Not decided',
      ink: 'hollow',
      step: '',
      ask: '',
      reason: null,
      name: '',
    };
    const d = D.criteria[k] ?? { lead: '', grades: {} };
    const r = d.grades[cr.grade];
    const askT =
      (c.s.criteria.find((x) => x.id === k) ? cardAsk(cr) : '') || cardAsk({ id: k, ask: IP.criteria_asks[k] ?? '' });
    return {
      call: say(esc(askT)) + trackHTML(c, cr),
      mean: [words(sents(d.lead).slice(1).join(' '))],
      rule:
        r || cr.reason
          ? {
              label: `Why ${cr.grade}`,
              html:
                (r ? `<p>${words(r)}</p>` : '') +
                (cr.reason ? `<p><b>${esc(c.name)}</b> ${inline(cr.reason)}</p>` : ''),
            }
          : null,
      deep: [deepProver(c, 'criteria', 'Criteria'), [`Rules: ${IP.criteria_names[k] ?? k}`, rule('criteria', k)]],
    };
  }
  function body(st: Step, c: Ctx): Body {
    if (st.check) return checkBody(st.check, c);
    if (st.crit) return critBody(st.crit, c);
    return BODIES[st.id]?.(c) ?? { call: '', deep: [] };
  }

  /* the last step: one row a thing printed on the card, each with where it comes from. A row is named as the card
     names that thing (its label, in capitals as the card prints it) */
  function sources(c: Ctx, side: 'front' | 'back', on: (part: string) => boolean) {
    const s = c.s;
    const st = cardStanding(w, s);
    const rows: { part: string; label: string; h: string; step: string }[] = [];
    const add = (part: string, label: string, h: string, step: string): void => {
      rows.push({ part, label, h, step });
    };
    if (side === 'back') {
      add(
        'total',
        'Writing, then proving',
        has(s.generation_gpu_s) && has(s.proving_gpu_s) && has(c.sv.gpu_s)
          ? `${F.gpus(val(s.generation_gpu_s) ?? 0)} to write, then ${F.gpus(val(s.proving_gpu_s) ?? 0)} to prove ÷ ${F.gpus(val(c.sv.gpu_s) ?? 0)} to serve`
          : 'Writing time and proving time ÷ serving time',
        'writing',
      );
      add(
        'replies-per-proof',
        s.replies_per_proof === 1 ? 'REPLY PER PROOF' : 'REPLIES PER PROOF',
        'The replies one proof covers',
        'proving',
      );
      add('one-time', 'ONE-TIME WORK', words(gtext('One-time work'), 1), 'one-time-work');
      add('checks', `Our ${s.checks.length} checks`, words(passage('binding'), [0]), 'run-check');
      add('standing', s.standing, words(passage('passed'), [2]), 'standing');
    } else {
      add('standing', s.standing, esc(cap(st.detail)), 'standing');
      add(
        'proving',
        'Proving one reply costs',
        has(s.proving_gpu_s) && has(c.sv.gpu_s)
          ? `${F.gpus(val(s.proving_gpu_s) ?? 0)} to prove ÷ ${F.gpus(val(c.sv.gpu_s) ?? 0)} to serve`
          : 'Proving time ÷ serving time',
        'proving',
      );
      add('proof-size', 'PROOF SIZE', words(clip(D.figures['proof-size'] ?? '', ' (')), 'proof-size');
      add('verify-time', 'TO CHECK IT', words(clip(D.figures['check-time'] ?? '', ', averaged')), 'checking');
      add('fidelity', 'SAME TOKENS', words(clip(D.figures['fidelity-figure'] ?? '', ' when fed')), 'fidelity');
      add(
        'criteria',
        `${s.criteria.length} criteria`,
        esc(cap(retire((sents(passage('not_tested'))[1] ?? '').replace(/^.*instead, /, '')))),
        'criteria',
      );
      add(
        'model',
        `On ${c.model}`,
        has(c.sv.gpu_s)
          ? `Serving one reply takes ${F.gpus(val(c.sv.gpu_s) ?? 0)}`
          : `Serving one reply: not measured${c.sv.cause ? `, ${esc(c.sv.cause)}` : ''}`,
        'models',
      );
    }
    return rows.filter((r) => on(r.part));
  }

  return {
    T,
    S,
    b,
    L,
    D,
    NP,
    NR,
    body,
    sidesHTML,
    reading,
    standing: (c) => cardStanding(w, c.s),
    sources,
  };
}

export { CHECK_DRAW, checkInk, perProof };

/* ---------------- an article: its section headings and the body under them ---------------- */
/* a section of an article and the step, or the run of steps, that shows the same thing */
export const HEAD_STEP: Readonly<Record<string, Readonly<Record<string, string | readonly string[]>>>> = {
  'how-a-check-works': {
    'The request': 'request',
    'Commit, prove, verify': 'statement',
    'Six checks': ['run-check', 'standing'],
    'The figure': 'proving',
  },
  'proof-of-inference': { Passed: 'standing' },
  method: { 'The checks': ['run-check', 'standing'], 'The figure': 'proving' },
};
const BLOCK: Readonly<Record<string, string>> = {
  figure: '',
  measured: 'Measured',
  note: 'Note',
  reading: 'Reading',
  explore: '',
  stage: '',
  quote: '',
};
export function articleBody(T: Texts, text: string): { intro: string; heads: string[]; sections: string[] } {
  const { inline } = T;
  const out: string[][] = [[]];
  const heads: string[] = [];
  let para: string[] = [];
  let list: string[] | null = null;
  let table: string[] | null = null;
  let block: { kind: string; arg: string; rest: string; items: string[] } | null = null;
  const tgt = (): string[] => {
    if (block) return block.items;
    const last = out[out.length - 1];
    if (last) return last;
    const n: string[] = [];
    out.push(n);
    return n;
  };
  const flush = (): void => {
    if (para.length) {
      tgt().push(`<p>${inline(retire(para.join(' ')))}</p>`);
      para = [];
    }
    if (list) {
      tgt().push(`<ul>${list.map((x) => `<li>${inline(retire(x))}</li>`).join('')}</ul>`);
      list = null;
    }
    if (table) {
      const rows = table
        .filter((r) => !/^\|[\s:|-]+\|$/.test(r))
        .map((r) =>
          r
            .replace(/\[\[([^\]|]+)\|/g, '[[$1\u0001')
            .replace(/^\||\|$/g, '')
            .split('|')
            // biome-ignore lint/suspicious/noControlCharactersInRegex: learn.js's own mark for a | inside a term
            .map((x) => x.replace(/\u0001/g, '|').trim()),
        );
      const head = rows[0] ?? [];
      tgt().push(
        `<div class="scroll"><table class="ledger"><thead><tr>${head.map((x) => `<th>${inline(retire(x))}</th>`).join('')}</tr></thead><tbody>${rows
          .slice(1)
          .map((r) => `<tr>${r.map((x) => `<td>${inline(retire(x))}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      table = null;
    }
  };
  for (const raw of String(text).split('\n')) {
    const ln = raw.trim();
    if (/^## /.test(ln)) {
      flush();
      heads.push(ln.slice(3).trim());
      out.push([]);
    } else if (/^:::\w/.test(ln)) {
      flush();
      const m = /^:::(\w+)\s*(\S*)\s*(.*)$/.exec(ln);
      block = { kind: m?.[1] ?? '', arg: m?.[2] ?? '', rest: m?.[3] ?? '', items: [] };
    } else if (ln === ':::') {
      flush();
      const b: { kind: string; arg: string; rest: string; items: string[] } | null = block;
      block = null;
      if (!b) continue;
      if (b.kind === 'quote')
        tgt().push(
          `<blockquote class="learn-quote">${b.items.join('')}<cite>${/^https?:/.test(b.arg) ? `<a class="lnk" href="${esc(b.arg)}" target="_blank" rel="noopener">${esc(b.rest || 'source')}</a>` : esc(`${b.arg} ${b.rest}`.trim())}</cite></blockquote>`,
        );
      else if (b.items.length) {
        const lab =
          b.kind === 'stage'
            ? cap(b.arg)
            : b.kind === 'note'
              ? retire(`${b.arg} ${b.rest}`.trim())
              : (BLOCK[b.kind] ?? '');
        tgt().push(
          `<div class="learn-block is-${esc(b.kind)}">${lab ? `<p class="label">${esc(lab)}</p>` : ''}${b.items.join('')}</div>`,
        );
      }
    } else if (/^- /.test(ln)) {
      if (para.length || table) flush();
      list = list ?? [];
      list.push(ln.slice(2));
    } else if (/^\|/.test(ln)) {
      if (para.length || list) flush();
      table = table ?? [];
      table.push(ln);
    } else if (!ln) flush();
    else if (list && !/^[-|#:]/.test(ln)) {
      const i = list.length - 1;
      list[i] = `${list[i] ?? ''} ${ln}`;
    } else para.push(ln);
  }
  flush();
  return { intro: (out[0] ?? []).join(''), heads, sections: out.slice(1).map((x) => x.join('')) };
}
