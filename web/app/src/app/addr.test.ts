import { describe, expect, it } from 'vitest';
import { canonical, href, learn, model, notRun, parse, prover, rule, side, slug, term } from './addr';

describe('addresses, as the old app wrote them without the #', () => {
  it('builds each kind', () => {
    expect(prover('flashprove')).toBe('/p/flashprove');
    expect(prover('flashprove', 'cost')).toBe('/p/flashprove/cost');
    expect(model('llama-3.1-8b')).toBe('/m/llama-3.1-8b');
    expect(side('flashprove', 'sash')).toBe('/side/flashprove/sash');
    expect(side()).toBe('/side');
    expect(notRun('no public verifier')).toBe('/not-run/no-public-verifier');
    expect(notRun()).toBe('/not-run');
    expect(learn('proof', 'sash')).toBe('/learn/proof?prover=sash');
    expect(learn()).toBe('/learn');
    expect(rule('checks', 'model')).toBe('/rules/checks/model');
    expect(rule('checks/model')).toBe('/rules/checks/model');
    expect(term('further reply')).toBe('/glossary/further-reply');
    expect(href('')).toBe('/');
    expect(href(['learn', 3], { prover: 'sash' })).toBe('/learn/3?prover=sash');
  });
  it('slugs as the old app did', () => {
    expect(slug('Verify without weights')).toBe('verify-without-weights');
    expect(slug('Llama 3.1 8B')).toBe('llama-3.1-8b');
    expect(slug('  Zéro ')).toBe('ze-ro');
  });
  it('writes a path in lower case and keeps the query', () => {
    expect(canonical('/P/FlashProve?back=1')).toBe('/p/flashprove?back=1');
    expect(parse('/learn/proof?prover=SASH').q.get('prover')).toBe('SASH');
    expect(parse('/').key).toBe('');
  });
});
