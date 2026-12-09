/* A row of figures with a figure missing: the words that stand for it, the size that holds them in their column, and
   the line under the row that says why, as the record names it. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { board } from '../../app/board';
import { type Figure, IP } from '../../data/ip';
import { line } from './fit';
import { type Sys, world } from './index';
import { proverBack, proverFront } from './prover';

const dir = path.resolve(__dirname, '..', '..', '..', 'data');
const ip = IP.parse(JSON.parse(readFileSync(path.join(dir, 'ip.json'), 'utf8')));
const W = world({ ip });
const B = board(ip);
const stored = B.system('flashprove');
if (!stored) throw new Error('no flashprove');
/* flashprove with every figure of its rows there: its verify time and its top-token agreement are missing in the
   stored data, so they are given */
const fp: Sys = {
  ...stored,
  verify_s: { v: 17.83, unit: 's/request', n: 3, min: 17.66, max: 18.07 },
  fidelity: { ...stored.fidelity, percent: 86.4, interval: [85.9, 86.9], n: 360, definition: 'proved-reply' },
};

/* a figure missing for a reason, in the site's words (draw/words.py NULL_WORD) */
const none = (reason: string, why: string): Figure => ({
  v: null,
  unit: 's',
  n: null,
  min: null,
  max: null,
  reason,
  why,
});
const MISSING = 'a number it is calculated from is missing';
const FAILED = 'the step that records it failed';
const NA = 'does not apply';
/* the small size of a card in hand, in hundredths of its width (card.css --fd) */
const SMALL_HAND = 4.1;

describe('a row of figures with nothing missing', () => {
  it('prints no cause, on every card of the board whose figures are all there', () => {
    const all = [fp, ...B.ip.rungs.flatMap((r) => r.systems)].filter((s) =>
      [...proverFront(W, s, 'hand').figs.items, ...proverBack(W, s, 'table').figs.items].every(
        (f) => f.value.at !== 'nil' || f.value.words === 'not stated',
      ),
    );
    expect(all.length).toBeGreaterThan(1);
    for (const s of all) {
      expect(proverFront(W, s, 'hand').figs.cause, s.id).toBeNull();
      expect(proverBack(W, s, 'table').figs.cause, s.id).toBeNull();
    }
  });
});

describe('a row of figures with a figure missing', () => {
  it('prints not measured in its column and its cause under the row', () => {
    const s: Sys = { ...fp, proof_bytes: none('missing_input', MISSING) };
    const row = proverFront(W, s, 'hand').figs;
    expect(row.items[0]?.value).toMatchObject({ at: 'nil', words: 'not measured', cause: MISSING });
    expect(row.cause).toMatchObject({ parts: ['proof-size'], text: MISSING });
    /* the figures there keep the size they had */
    expect(row.size).toBe(proverFront(W, fp, 'hand').figs.size);
  });
  it('prints one cause once for the figures it is for', () => {
    const s: Sys = { ...fp, proof_bytes: none('step_failed', FAILED), verify_s: none('step_failed', FAILED) };
    expect(proverFront(W, s, 'table').figs.cause).toMatchObject({ parts: ['proof-size', 'verify-time'], text: FAILED });
  });
  it('names the figures where their causes differ', () => {
    const s: Sys = { ...fp, proof_bytes: none('not_applicable', NA), verify_s: none('step_failed', FAILED) };
    expect(proverFront(W, s, 'hand').figs.cause?.text).toBe(`Proof size: ${NA}; Verify time: ${FAILED}`);
  });
  it('prints no cause the record does not name', () => {
    const s: Sys = { ...fp, proof_bytes: null, fidelity: { ...fp.fidelity, percent: null } };
    const row = proverFront(W, s, 'hand').figs;
    expect(row.items.map((f) => f.value.at)).toEqual(['nil', 'figure', 'nil']);
    expect(row.cause).toBeNull();
  });
  it('on the back: the one-time work says why; replies per proof missing are not stated', () => {
    const s: Sys = { ...fp, replies_per_proof: null, once: { ...fp.once, usd: none('step_failed', FAILED) } };
    const row = proverBack(W, s, 'hand').figs;
    expect(row.items.map((f) => (f.value.at === 'nil' ? f.value.words : null))).toEqual(['not stated', 'not measured']);
    expect(row.cause).toMatchObject({ parts: ['one-time'], text: FAILED });
  });
});

describe('the fit of a row with a figure missing', () => {
  const causes = [
    MISSING,
    FAILED,
    NA,
    'not observable from outside the system',
    `Proof size: ${NA}; Verify time: ${FAILED}`,
  ];
  it('holds the cause on one line of the sheet, at the small size of a card in hand where it can', () => {
    for (const why of causes) {
      const s: Sys = { ...fp, proof_bytes: none('x', why) };
      const c = proverFront(W, s, 'hand').figs.cause;
      if (!c) throw new Error(why);
      expect(c.size * line(c.text, 800, 0.035), why).toBeLessThanOrEqual(87);
    }
    /* every single cause the site words is set at the small size on a card in hand */
    for (const why of causes.slice(0, 4))
      expect(proverFront(W, { ...fp, proof_bytes: none('x', why) }, 'hand').figs.cause?.size).toBeGreaterThan(
        SMALL_HAND,
      );
  });
  it('holds the words of a missing figure in their column, at the small size of a card in hand', () => {
    const s: Sys = { ...fp, proof_bytes: none('x', MISSING), once: { ...fp.once, usd: none('x', MISSING) } };
    const front = proverFront(W, s, 'hand').figs.items[0]?.value;
    const back = proverBack(W, s, 'hand').figs.items[1]?.value;
    if (front?.at !== 'nil' || back?.at !== 'nil') throw new Error('not missing');
    expect(front.size * line('not measured', 800, 0.035)).toBeLessThanOrEqual(24);
    expect(back.size * line('not measured', 800, 0.035)).toBeLessThanOrEqual(38);
    expect(Math.min(front.size, back.size)).toBeGreaterThan(SMALL_HAND);
  });
});
