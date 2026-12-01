import { describe, expect, it } from 'vitest';
import { assertNever } from './assert';

type Shape = { kind: 'dot' } | { kind: 'line'; length: number };
const size = (s: Shape): number => {
  switch (s.kind) {
    case 'dot':
      return 0;
    case 'line':
      return s.length;
    default:
      return assertNever(s);
  }
};

describe('assertNever', () => {
  it('closes a switch that covers every case', () => {
    expect(size({ kind: 'line', length: 3 })).toBe(3);
  });
  it('throws on a value the types did not allow', () => {
    const escaped: Shape = JSON.parse('{"kind":"arc"}');
    expect(() => size(escaped)).toThrow(/"kind":"arc"/);
  });
});
