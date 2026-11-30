import { describe, expect, it } from 'vitest';
import { vars, varsCss } from './vars';

describe('vars', () => {
  it('gives one class for the same values, in any order', () => {
    expect(vars({ '--a': 1, '--m': '#9a7bff' })).toBe(vars({ '--m': '#9a7bff', '--a': 1 }));
    expect(vars({ '--a': 1 })).not.toBe(vars({ '--a': 2 }));
  });
  it('writes the rule once', () => {
    const c = vars({ '--ns': 0.8312345 });
    expect(varsCss()).toContain(`.${c}{--ns:0.8312}`);
    expect(varsCss().split(`.${c}{`).length).toBe(2);
  });
  it('refuses a value that is not one', () => {
    expect(() => vars({ '--a': 'red;} body{display:none' })).toThrow();
    expect(() => vars({ '--a': 'url(x)"' })).toThrow();
  });
  it('gives nothing for nothing', () => expect(vars({})).toBe(''));
});
