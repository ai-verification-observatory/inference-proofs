import { describe, expect, it } from 'vitest';
import type { FinderEntry } from '../app/views';
import { find, score, tagOf } from './find';

const e = (label: string, kind: string, extra: Partial<FinderEntry> = {}): FinderEntry => ({
  label,
  kind,
  href: '/',
  ...extra,
});

describe('the finder', () => {
  it('scores a word where it begins, inside a name from four letters, then in the keys', () => {
    const fp = e('FlashProve', 'prover', { keys: 'Llama 4 Maverick', sub: 'on Llama 4 Maverick' });
    expect(score(fp, ['flash'])).toBe(0);
    expect(score(fp, ['prove'])).toBe(2);
    expect(score(fp, ['pro'])).toBe(4); // the kind, 'prover'
    expect(score(fp, ['maverick'])).toBe(4);
    expect(score(e('Time to check', 'rule'), ['check'])).toBe(1);
    expect(score(fp, ['flash', 'llama'])).toBe(4);
    expect(score(fp, ['zz'])).toBe(-1);
  });
  it('puts the group of the best match first and caps each group', () => {
    const index = [
      e('Cost', 'prover page'),
      e('FlashProve', 'prover', { card: { kind: 'prover', id: 'flashprove' } }),
      e('Checks', 'place'),
    ];
    const g = find(index, 'c');
    expect(g.map((x) => x.kind)).toEqual(['prover page', 'place']);
    const all = find(index, '');
    expect(all.map((x) => x.kind)).toEqual(['prover', 'place']);
    expect(all[0]?.cards).toBe(true);
  });
  it('hides prover sections, terms, checks, criteria and systems not run at rest', () => {
    const index = [
      e('FlashProve: Cost', 'prover page'),
      e('Soundness', 'term'),
      e('Run', 'check'),
      e('EZKL', 'not run'),
      e('Integrity', 'criterion'),
    ];
    expect(find(index, '')).toEqual([]);
    expect(find(index, 'sound').map((x) => x.kind)).toEqual(['term']);
    expect(find(index, 'cost').map((x) => x.kind)).toEqual(['prover page']);
  });
  it('caps a group at 8 rows at rest and 6 when typed, and counts the rest', () => {
    const index = Array.from({ length: 10 }, (_, i) => e(`Rule ${i}`, 'rule'));
    expect(find(index, '')[0]?.entries.length).toBe(8);
    expect(find(index, '')[0]?.more).toBe(2);
    expect(find(index, 'rule')[0]?.entries.length).toBe(6);
  });
  it('tags a row with what its group does not say', () => {
    expect(tagOf(e('x', 'rule', { sub: 'Checks' }), 'Rules')).toBe('Checks');
    expect(tagOf(e('x', 'rule', { sub: 'Rules' }), 'Rules')).toBe('');
  });
});
