/* The site's inline marks read as nodes: each mark, marks inside marks, and the text a reader sees. */
import { describe, expect, it } from 'vitest';
import { type Inline, plain, type Rich, rich, unlinked } from './marks';

const route = (link: string): string | null => (link === '/checks#model' ? '/rules/checks/model' : null);
/* the nodes without their keys */
const shape = (r: Rich): unknown[] =>
  r.map((n: Inline) => {
    const { key: _key, ...rest } = n;
    return 'kids' in rest ? { ...rest, kids: shape(rest.kids) } : rest;
  });

describe('the marks', () => {
  it('leave plain text as it is', () => {
    expect(shape(rich('A reply, & a <proof>.', route))).toEqual([{ k: 'text', t: 'A reply, & a <proof>.' }]);
  });
  it('read a term, and a term with its own label', () => {
    expect(shape(rich('See [[Prover]] and [[Verifier|the checker]].', route))).toEqual([
      { k: 'text', t: 'See ' },
      { k: 'term', name: 'Prover', kids: [{ k: 'text', t: 'Prover' }] },
      { k: 'text', t: ' and ' },
      { k: 'term', name: 'Verifier', kids: [{ k: 'text', t: 'the checker' }] },
      { k: 'text', t: '.' },
    ]);
  });
  it('read a link of the site as an address of the app, one that leaves it as it is, one to nowhere as its words', () => {
    expect(shape(rich('[rule](/checks#model) [site](https://example.org) [gone](/nowhere)', route))).toEqual([
      { k: 'link', to: '/rules/checks/model', kids: [{ k: 'text', t: 'rule' }] },
      { k: 'text', t: ' ' },
      { k: 'out', to: 'https://example.org', kids: [{ k: 'text', t: 'site' }] },
      { k: 'text', t: ' gone' },
    ]);
  });
  it('hold a mark read before inside a later one', () => {
    expect(shape(rich('**a [[Proof]] b**', route))).toEqual([
      {
        k: 'b',
        kids: [
          { k: 'text', t: 'a ' },
          { k: 'term', name: 'Proof', kids: [{ k: 'text', t: 'Proof' }] },
          { k: 'text', t: ' b' },
        ],
      },
    ]);
  });
  it('read *em* between words only, `code` and a power of two', () => {
    expect(shape(rich('x *one* a*b*c `k` 2^-128', route))).toEqual([
      { k: 'text', t: 'x ' },
      { k: 'em', kids: [{ k: 'text', t: 'one' }] },
      { k: 'text', t: ' a*b*c ' },
      { k: 'code', kids: [{ k: 'text', t: 'k' }] },
      { k: 'text', t: ' 2' },
      { k: 'sup', kids: [{ k: 'text', t: '−128' }] },
    ]);
  });
  it('give the words a reader sees, and the same without links', () => {
    const r = rich('A [[Proof]] **is** [here](/checks#model).', route);
    expect(plain(r)).toBe('A Proof is here.');
    expect(unlinked(r).some((n) => n.k === 'term' || n.k === 'link')).toBe(false);
    expect(plain(unlinked(r))).toBe('A Proof is here.');
  });
});
