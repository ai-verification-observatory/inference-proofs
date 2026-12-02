/* The site's text as the rules draw it: the links it holds lead here, the names it holds are linked once, a rule never
   links itself, the cards a text names come in its order. */
import { describe, expect, it } from 'vitest';
import { theBoard, words } from './fixture.test-util';
import { ctxOf, markup } from './markup';
import { reference } from './reference';

const ref = reference(theBoard.ip, words);
const M = markup(theBoard, ref);

describe('the links of the site text', () => {
  it('a rule link leads to the rule an anchor names, else to the rules', () => {
    expect(M.target('rule', 'fidelity')).toEqual({ t: 'link', href: '/rules/checks/fidelity' });
    expect(M.target('rule', 'no-such-anchor')).toEqual({ t: 'link', href: '/rules' });
  });
  it('a term link opens the term in place; one the glossary lacks leads to the glossary', () => {
    expect(M.target('term', 'commitment')).toEqual({ t: 'term', id: 'commitment', href: '/glossary/commitment' });
    expect(M.target('term', 'no-such-term')).toEqual({ t: 'link', href: '/glossary' });
  });
  it('a link to "the checks page" is named after what it opens', () => {
    const t = M.rich('See <a data-t="rule" data-to="passed">the checks page</a>.', ctxOf(null, false));
    expect(t.html).toContain('>Checks</a>');
  });
  it('a grade the text names is printed as the cards print it', () => {
    const t = M.rich('<span data-grade="Mostly met"></span>it holds', ctxOf(null, false));
    expect(t.html).toContain('<i class="cell is-amber" aria-hidden="true"></i><b>Mostly met</b>');
  });
});

describe('names linked in running text', () => {
  it('a term is linked once an item, and the terms it links are told', () => {
    const ctx = ctxOf('model');
    const a = M.rich('Soundness first.', ctx);
    const b = M.rich('Soundness again.', ctx);
    expect(a.terms).toEqual(['soundness']);
    expect(b.terms).toEqual([]);
    expect(b.html).not.toContain('data-term');
  });
  it('a term never links itself, a figure never its own rule', () => {
    expect(M.rich('Soundness here.', ctxOf('soundness')).terms).toEqual([]);
    expect(M.rich('Proving vs serving is a figure.', ctxOf('proving-vs-serving')).html).not.toContain('rules-ref');
    expect(M.rich('Proving vs serving is a figure.', ctxOf('cost')).html).toContain(
      'rules/figures/proving">Proving vs serving</a>',
    );
  });
  it('names are left alone where the text says so', () => {
    expect(M.rich('Soundness and FlashProve.', ctxOf(null, false)).html).toBe('Soundness and FlashProve.');
  });
});

describe('what a closed rule says', () => {
  it('a formula row says what it means', () => {
    expect(M.bare('Cost c over b: what one more proved reply costs. More.', 'half')).toBe(
      'What one more proved reply costs.',
    );
  });
  it('the first sentence, its links taken off', () => {
    expect(M.bare('A <a data-t="term" data-to="commitment">commitment</a> locks. Then.', 'first')).toBe(
      'A commitment locks.',
    );
  });
});

it('the cards a text names, in the order it names them', () => {
  expect(M.namedIn('SASH runs on Llama 3.1 8B, FlashProve on Llama 4 Maverick 17B-128E Instruct.')).toEqual([
    { kind: 'prover', id: 'sash' },
    { kind: 'model', id: 'llama-3.1-8b' },
    { kind: 'prover', id: 'flashprove' },
    { kind: 'model', id: 'llama-4-maverick' },
  ]);
});
