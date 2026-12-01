import { describe, expect, it } from 'vitest';
import { vars, varsCss, varsWhen } from './vars';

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
  it('sets an engine its own value where it is not Blink’s', () => {
    const c = vars({ '--fs': { blink: 8.54, webkit: 8.54, gecko: 8.55 }, '--m': '#fff' });
    expect(varsCss()).toContain(`.${c}{--fs:8.54;--m:#fff}`);
    expect(varsCss()).toContain(`:root[data-engine="gecko"] .${c}{--fs:8.55}`);
    expect(varsCss()).not.toContain(`:root[data-engine="webkit"] .${c}`);
    /* the same for every engine: the class of the one value */
    expect(vars({ '--fs': { blink: 8.6, webkit: 8.6, gecko: 8.6 } })).toBe(vars({ '--fs': 8.6 }));
  });
  it('writes a rule under a container query once', () => {
    varsWhen('.learn-on', 'ltk (height >= 64px) and (height < 66px)', { '--cap': 76 });
    varsWhen('.learn-on', 'ltk (height >= 64px) and (height < 66px)', { '--cap': 76 });
    varsWhen('.learn-tr', 'style(--tkw: 45) and style(--cap: 76)', { '--t1': 38 });
    const css = varsCss();
    expect(css.split('@container ltk (height >= 64px) and (height < 66px){.learn-on{--cap:76}}').length).toBe(2);
    expect(css).toContain('@container style(--tkw: 45) and style(--cap: 76){.learn-tr{--t1:38}}');
  });
  it('refuses a query or a class that is not the code’s', () => {
    expect(() => varsWhen('.a', 'x (height >= 1px){} body', { '--a': 1 })).toThrow();
    expect(() => varsWhen('.a b', 'x (height >= 1px)', { '--a': 1 })).toThrow();
    expect(() => varsWhen('.a', 'x (color: red)', { '--a': 1 })).toThrow();
  });
});
