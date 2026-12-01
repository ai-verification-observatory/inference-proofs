/* The drawing laid out without the DOM, against the old app: cases recorded from js/learn.js in Chrome (draw.cases.json:
   the window, the width of the reading column, and what learn.js laid out there). The height of the times under the
   parts is the browser's in both apps (measured after drawing): the cases give it as learn.js measured it. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { board } from '../../app/board';
import { words } from '../../app/words';
import { world } from '../../card';
import { type DataName, parse } from '../../data/load';
import { sig } from '../../lib/format';
import { type Env, fitName, fx, geometry, hubHeight, labFoot, lightOf, tokenLines } from './draw';
import recorded from './draw.cases.json';

const cases = recorded.cases;

import { learnModel } from './model';
import { CHECK_DRAW, ctx, steps } from './steps';
import { texts } from './text';

const dir = path.resolve(__dirname, '..', '..', '..', 'data');
const read = <K extends DataName>(name: K) => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'));
const B = board(read('ip'));
const V = read('view');
const S = steps(B.ip);
const M = learnModel(
  B,
  V,
  texts(B, V),
  S,
  read('learn'),
  read('prover'),
  read('rules'),
  world({ ip: B.ip, view: V, words }),
);

describe('the drawing, as learn.js laid it out', () => {
  for (const k of cases) {
    it(`${k.a} in a column of ${k.env.W} px`, () => {
      const u = new URL(`http://x${k.a}`);
      const hub = u.pathname === '/learn';
      const s = B.system(u.searchParams.get('prover') ?? 'flashprove');
      if (!s) throw new Error('no prover');
      const c = ctx(s);
      const env: Env = { ...k.env, room: k.env.phone ? 24 : 46 };
      const g = geometry(env, hub, c, M.NP, M.NR);
      expect([g.W, g.bh]).toEqual([k.W, k.bh]);
      expect([g.it.model.x, g.it.model.w]).toEqual(k.model);
      expect(g.under).toBe(k.under);
      expect(g.nameFs).toBe(k.nameFs);
      if (hub) {
        expect(`${hubHeight(g)}px`).toBe(k.height);
        return;
      }
      const st = S.list[S.index(u.pathname.split('/')[2])];
      if (!st) throw new Error('no step');
      expect(st.lit.includes('model') || !g.named ? 'Model' : c.model).toBe(k.named);
      if (k.foot != null) expect(labFoot(g, lightOf(g, st))).toBe(k.foot);
      const ck = st.check ? c.s.checks.find((x) => x.id === st.check) : undefined;
      const dr = st.check ? CHECK_DRAW[st.check] : undefined;
      const f = fx(
        g,
        env,
        st,
        c,
        M.body(st, c).places ?? null,
        {
          verdict: (ck && dr?.verdict[ck.state]) || null,
          check: st.check ?? null,
          alt: dr?.alt ?? null,
          strike: !!dr?.strike,
          mlt: c.s.fidelity.matched_leading_tokens,
          NP: M.NP,
          NR: M.NR,
          sig,
        },
        k.bottom != null && k.foot != null ? { foot: k.foot, list: k.list, bottom: k.bottom } : null,
      );
      expect(`${f.height}px`).toBe(k.height);
      expect(f.marginTop == null ? '' : `${f.marginTop}px`).toBe(k.marginTop);
      expect(!!f.list).toBe(k.list);
      if (k.brk) expect(`${f.brk[0]?.top}px`).toBe(k.brk);
    });
  }
});

describe('the pieces', () => {
  it('a text of n tokens draws n bars', () => {
    expect(tokenLines(512, 170, 190, 11).rects).toHaveLength(512);
  });
  it("the model's name is set on two lines at most, or not at all", () => {
    expect(fitName('Llama 4 Maverick', 146, 166, 26)).toBe(26);
    expect(fitName('Llama 4 Maverick', 20, 100, 15)).toBeNull();
  });
});
