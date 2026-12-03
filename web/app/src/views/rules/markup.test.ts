/* The site's text as Who runs it and the glossary draw it: the links it holds lead here or, to a rule, nowhere (its
   words stay); the names it holds are linked once; the cards a text names come in its order. */
import { describe, expect, it } from 'vitest';
import { theBoard, words } from './fixture.test-util';
import { ctxOf, markup } from './markup';
import { reference } from './reference';

const ref = reference(words, theBoard.ip.grades);
const M = markup(theBoard, ref);

describe('the links of the site text', () => {
  it('a link to a rule leads nowhere: its words stay, its tags go', () => {
    expect(M.target('rule', 'fidelity')).toEqual({ t: 'none' });
    const t = M.rich(
      'See <a data-t="rule" data-to="passed">the checks page</a>, then <a data-t="learn">Learn</a>.',
      ctxOf(null, false),
    );
    expect(t.html).toBe('See the checks page, then <a class="lnk" href="/learn">Learn</a>.');
  });
  it('a term link opens the term in place; one the glossary lacks leads to the glossary', () => {
    expect(M.target('term', 'commitment')).toEqual({ t: 'term', id: 'commitment', href: '/glossary/commitment' });
    expect(M.target('term', 'no-such-term')).toEqual({ t: 'link', href: '/glossary' });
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
  it('a term never links itself', () => {
    expect(M.rich('Soundness here.', ctxOf('soundness')).terms).toEqual([]);
  });
  it('names are left alone where the text says so', () => {
    expect(M.rich('Soundness and FlashProve.', ctxOf(null, false)).html).toBe('Soundness and FlashProve.');
  });
});

describe('a text cut short', () => {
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
