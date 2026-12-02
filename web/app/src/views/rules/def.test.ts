/* Rules, Who runs it, the glossary and Autoresearch as the frame knows them, against the old app: the title of every
   address (e2e/titles.ts, read from the old app), the address written one way (the rewrites of e2e/addresses.ts), the
   way back, the place lit, the finder's entries and the addresses written for the prerender. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TITLES } from '../../../e2e/titles';
import { parse as parseAddr } from '../../app/addr';
import { board } from '../../app/board';
import { type DataName, parse } from '../../data/load';
import { addresses, autoresearchMeta, canon, finder, meta, params, type RulesParams } from './def';

const dir = path.resolve(__dirname, '..', '..', '..', 'data');
const read = <K extends DataName>(name: K) => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'));
const W = read('rules');
const d = { board: board(read('ip')), view: read('view'), note: read('note') };

const OURS = /^\/(rules|about|glossary)(\/|\?|$)/;
/* an address as the router hands it to the loader: the path's parts and the query */
function paramsOf(address: string): RulesParams | null {
  const r = parseAddr(address);
  const q: { term?: string; at?: string } = {};
  const t = r.q.get('term');
  const a = r.q.get('at');
  if (t != null) q.term = t;
  if (a != null) q.at = a;
  return params(d, W, r.path, q);
}
const canonOf = (address: string): string | null => {
  const p = paramsOf(address);
  return p ? canon(d, W, p) : null;
};

describe('every address of these views, as the old app titled it', () => {
  const list = Object.entries(TITLES).filter(([a]) => OURS.test(a));
  it('covers the chapters, the rules, the parts and the terms', () => {
    expect(list.length).toBeGreaterThan(150);
  });
  for (const [address, title] of list) {
    it(address, () => {
      const p = paramsOf(address);
      if (title === 'Nothing here, Inference Proofs') {
        expect(p).toBeNull();
        return;
      }
      expect(p).not.toBeNull();
      if (!p) return;
      expect(canon(d, W, p)).toBe(address);
      expect(`${meta(d, W, p).title}, Inference Proofs`).toBe(title);
    });
  }
  it('Autoresearch', () => {
    expect(`${autoresearchMeta(W).title}, Inference Proofs`).toBe(TITLES['/autoresearch']);
    expect(autoresearchMeta(W).place).toBeNull();
  });
});

describe('an address written one way', () => {
  const REWRITES: [string, string][] = [
    ['/rules/glyph', '/rules/criteria'],
    ['/rules/about', '/about'],
    ['/rules/glossary', '/glossary'],
    ['/rules/checks/nope', '/rules/checks'],
    ['/rules/checks/verify-without-weights', '/rules/checks/no_weight_file'],
    ['/about/nope', '/about'],
    ['/glossary/nope', '/glossary'],
    ['/glossary?at=a', '/glossary?at=A'],
    ['/glossary?at=Y', '/glossary'],
    ['/rules/checks?term=nope', '/rules/checks'],
    /* a term kept only where the page links it: the rule of the model check does, the closed chapter does not */
    ['/rules/checks?term=commitment', '/rules/checks'],
    ['/rules/checks/model?term=commitment', '/rules/checks/model?term=commitment'],
    ['/rules/figures/once', '/rules/figures/one-time'],
    ['/rules/criteria/integrity', '/rules/criteria/unforgeable'],
    ['/rules/not-run/nr-licence', '/rules/not-run/licence'],
    ['/glossary/adapter?at=A', '/glossary/adapter'],
    ['/rules?at=A', '/rules'],
    ['/about?at=A&term=pinned-commit', '/about?term=pinned-commit'],
    ['/rules/figures?term=m', '/rules/figures'],
  ];
  for (const [from, to] of REWRITES) it(`${from} -> ${to}`, () => expect(canonOf(from)).toBe(to));
});

describe('the way back and the place lit', () => {
  const upOf = (a: string): string | null => {
    const p = paramsOf(a);
    return p ? meta(d, W, p).up : null;
  };
  it('goes up one level', () => {
    expect(upOf('/rules')).toBe('/');
    expect(upOf('/rules/checks')).toBe('/rules');
    expect(upOf('/rules/checks/model')).toBe('/rules/checks');
    expect(upOf('/rules/checks/nope')).toBe('/rules');
    expect(upOf('/glossary')).toBe('/rules');
    expect(upOf('/glossary/adapter')).toBe('/glossary');
    expect(upOf('/about')).toBe('/');
    expect(upOf('/about/ties')).toBe('/');
  });
  it('lights Who runs it on its own page only', () => {
    const placeOf = (a: string) => {
      const p = paramsOf(a);
      return p ? meta(d, W, p).place : null;
    };
    expect(placeOf('/about')).toBe('about');
    expect(placeOf('/about/ties')).toBe('about');
    expect(placeOf('/rules/checks')).toBe('rules');
    expect(placeOf('/glossary/adapter')).toBe('rules');
  });
});

describe('the finder', () => {
  const list = finder(d, W);
  it('lists the chapters, every rule but the first part of Who runs it, and every term', () => {
    const terms = W.glossary.terms.length;
    expect(list.filter((e) => e.kind === 'term')).toHaveLength(terms);
    expect(list.filter((e) => e.kind === 'check').map((e) => e.label)).toEqual([
      'Run check',
      'Model check',
      'Prompt check',
      'Reply check',
      'Verify without weights check',
      'Fidelity check',
    ]);
    expect(list.filter((e) => e.kind === 'criterion').map((e) => e.href)).toEqual([
      '/rules/criteria/unforgeable',
      '/rules/criteria/weights_hidden',
      '/rules/criteria/faithful_model',
      '/rules/criteria/machine_checked',
      '/rules/criteria/no_trusted_party',
    ]);
    expect(list.some((e) => e.href === '/about/who-runs-it')).toBe(false);
    expect(list.find((e) => e.href === '/rules/not-run')?.label).toBe('Why a system is not run');
  });
  it('tags a rule with its chapter alone, and nothing else', () => {
    expect(list.find((e) => e.href === '/rules/figures/fidelity-figure')?.sub).toBe('Figures');
    expect(list.find((e) => e.href === '/rules/checks/fidelity')?.sub).toBe('');
    expect(list.filter((e) => e.kind === 'term').every((e) => e.sub === undefined)).toBe(true);
  });
  it('finds a criterion by the question the card asks', () => {
    expect(list.find((e) => e.href === '/rules/criteria/unforgeable')?.keys).toContain('Are fake replies ruled out?');
  });
});

describe('the addresses written for the prerender', () => {
  const list = addresses(d, W);
  it('are each written once, in the form the view writes', () => {
    expect(new Set(list).size).toBe(list.length);
    for (const a of list) if (a !== '/autoresearch') expect(canonOf(a)).toBe(a);
  });
  it('hold every address of the old app without a query', () => {
    for (const a of Object.keys(TITLES))
      if (OURS.test(a) && !a.includes('?') && TITLES[a] !== 'Nothing here, Inference Proofs') expect(list).toContain(a);
    expect(list).toContain('/autoresearch');
  });
});
