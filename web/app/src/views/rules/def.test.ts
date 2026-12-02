/* Who runs it, the glossary and Autoresearch as the frame knows them, against the old app: the title of every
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
const d = { board: board(read('ip')) };

const OURS = /^\/(about|glossary)(\/|\?|$)/;
/* an address as the router hands it to the loader: the path's parts and the query */
function paramsOf(address: string): RulesParams {
  const r = parseAddr(address);
  const q: { term?: string; at?: string } = {};
  const t = r.q.get('term');
  const a = r.q.get('at');
  if (t != null) q.term = t;
  if (a != null) q.at = a;
  return params(W, r.path, q);
}
const canonOf = (address: string): string => canon(d, W, paramsOf(address));

describe('every address of these views, as the old app titled it', () => {
  const list = Object.entries(TITLES).filter(([a]) => OURS.test(a));
  it('covers the parts and the terms', () => {
    expect(list.length).toBeGreaterThan(100);
  });
  for (const [address, title] of list) {
    it(address, () => {
      const p = paramsOf(address);
      expect(canon(d, W, p)).toBe(address);
      expect(`${meta(W, p).title}, Inference Proofs`).toBe(title);
    });
  }
  it('Autoresearch', () => {
    expect(`${autoresearchMeta(W).title}, Inference Proofs`).toBe(TITLES['/autoresearch']);
    expect(autoresearchMeta(W).place).toBeNull();
  });
});

describe('an address written one way', () => {
  const REWRITES: [string, string][] = [
    ['/about/nope', '/about'],
    ['/glossary/nope', '/glossary'],
    ['/glossary?at=a', '/glossary?at=A'],
    ['/glossary?at=Y', '/glossary'],
    ['/glossary?term=nope', '/glossary'],
    ['/glossary/adapter?at=A', '/glossary/adapter'],
    ['/about?at=A&term=pinned-commit', '/about?term=pinned-commit'],
  ];
  for (const [from, to] of REWRITES) it(`${from} -> ${to}`, () => expect(canonOf(from)).toBe(to));
});

describe('the way back and the place lit', () => {
  it('leads back to the provers', () => {
    for (const a of ['/about', '/about/ties', '/glossary', '/glossary/adapter'])
      expect(meta(W, paramsOf(a)).up).toBe('/');
  });
  it('lights Who runs it on its own page only', () => {
    const placeOf = (a: string) => meta(W, paramsOf(a)).place;
    expect(placeOf('/about')).toBe('about');
    expect(placeOf('/about/ties')).toBe('about');
    expect(placeOf('/glossary/adapter')).toBeNull();
  });
});

describe('the finder', () => {
  const list = finder(W);
  it('lists every part of Who runs it but the first, and every term', () => {
    expect(list.filter((e) => e.kind === 'term')).toHaveLength(W.glossary.terms.length);
    expect(list.filter((e) => e.kind === 'rule').map((e) => e.href)).toEqual(
      W.mandate.sections.filter((s) => s.id !== 'who-runs-it').map((s) => `/about/${s.id}`),
    );
  });
});

describe('the addresses written for the prerender', () => {
  const list = addresses(W);
  it('are each written once, in the form the view writes', () => {
    expect(new Set(list).size).toBe(list.length);
    for (const a of list) if (a !== '/autoresearch') expect(canonOf(a)).toBe(a);
  });
  it('hold every address of the old app without a query', () => {
    for (const a of Object.keys(TITLES)) if (OURS.test(a) && !a.includes('?')) expect(list).toContain(a);
    expect(list).toContain('/autoresearch');
  });
});
