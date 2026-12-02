/* How a prover on the board stands on a rule: the states, the grades, the figures, the place in the order. */
import { describe, expect, it } from 'vitest';
import type { BoardSystem } from '../../app/board';
import { theBoard, view, words } from './fixture.test-util';
import { reference } from './reference';
import type { Item, SecId } from './sections';
import { stands } from './stands';

const ref = reference(theBoard.ip, words);
const stand = stands(view, theBoard.ip.usd_per_gpu_hour);
const sys = (id: string): BoardSystem => {
  const s = theBoard.system(id);
  if (!s) throw new Error(id);
  return s;
};
const rule = (sec: SecId, id: string): Item => {
  const i = ref.findItem(ref.sec(sec), id);
  if (!i) throw new Error(`${sec}/${id}`);
  return i;
};

describe('a check', () => {
  it('passed', () => {
    expect(stand(rule('checks', 'run'), sys('flashprove'))).toMatchObject({
      how: { t: 'mark', word: 'Passed', ink: 'is-green', note: null },
      group: 'Passed',
      to: '/p/flashprove/checks',
    });
  });
  it('not decided, with why', () => {
    expect(stand(rule('checks', 'model'), sys('sash'))?.how).toEqual({
      t: 'mark',
      word: 'Not decided',
      ink: 'is-hollow',
      note: 'not run yet',
    });
  });
  it('the checks not decided, counted', () => {
    const s = stand(rule('checks', 'undecided'), sys('sash'));
    expect(s?.how).toEqual({ t: 'count', n: '4', of: '6' });
    expect(s?.more).toHaveLength(4);
  });
});

it('a criterion: its grade, in the cards ink', () => {
  expect(stand(rule('criteria', 'weights_hidden'), sys('sash'))).toMatchObject({
    how: { t: 'mark', word: 'Not stated', ink: 'is-red is-open' },
    grade: 'Not stated',
    group: 'Not stated',
    to: '/p/sash/criteria',
  });
});

describe('a figure', () => {
  it('the rate: its range in bare numbers, the unit once on the figure', () => {
    const s = stand(rule('figures', 'rate'), sys('flashprove'));
    expect(s?.how).toEqual({ t: 'figU', num: '2.153', unit: 'tokens/s per H200' });
    expect(s?.more[0]).toBe('2.128 to 2.169, n = 3');
    expect(s?.to).toBe('/p/flashprove/cost');
  });
  it('the multiple: its range ends with its unit', () => {
    expect(stand(rule('figures', 'proving'), sys('flashprove'))?.more[0]).toMatch(/^40\.69 to 41\.11\s?×, n = 3$/);
  });
  it('a figure of the fidelity says so on its page', () => {
    expect(stand(rule('figures', 'kl'), sys('flashprove'))?.to).toBe('/p/flashprove/fidelity');
  });
});

describe('the order', () => {
  it('a passed prover: its place among the passed of its model', () => {
    expect(stand(rule('order', 'position'), sys('flashprove'))?.how).toEqual({ t: 'count', n: '1', of: '1' });
  });
  it('a prover not passed has no position', () => {
    const s = stand(rule('order', 'position'), sys('sash'));
    expect(s?.how).toEqual({ t: 'nil', text: 'No position' });
    expect(s?.more).toEqual(['not passed yet']);
  });
});

it('a rule no prover stands on', () => {
  expect(stand(rule('compare', 'the-checks'), sys('flashprove'))).toBeNull();
});
