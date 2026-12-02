/* The page's state, step by step: an address the router hands over, a link to the address shown, the reader's gestures,
   and the rail. */
import { describe, expect, it } from 'vitest';
import type { ProverParams } from './def';
import {
  addrOf,
  again,
  arrive,
  follows,
  initial,
  keptSection,
  railAt,
  railMove,
  read,
  toggleCrit,
  toggleFold,
  turn,
  written,
} from './state';

const at = (p: Partial<ProverParams> = {}): ProverParams => ({
  id: 'sash',
  section: null,
  item: null,
  back: false,
  ...p,
});
const LINK = { pop: false, still: false };
const BACK = { pop: true, still: true };

describe('an address the router hands over', () => {
  it('drawn first: what it names is open and still, and the page lands on it', () => {
    const st = initial(at({ section: 'statement', item: 'claim-card' }), 0);
    expect(st.folds).toEqual({ 'statement/claim-card': { open: true, still: true } });
    expect(st.landing).toEqual({ kind: 'first', to: { section: 'statement', item: 'claim-card' } });
    expect(initial(at({ section: 'criteria', item: 'integrity-why' }), 0).crit).toEqual({
      slug: 'integrity',
      play: false,
    });
  });
  it('the same address again changes nothing', () => {
    const st = initial(at(), 0);
    expect(arrive(st, at(), LINK)).toBe(st);
  });
  it('an address the page wrote is met once, and the ones written before it are past', () => {
    let st = initial(at(), 0);
    st = read(st, 'cost');
    st = written(st, addrOf(st.params));
    st = read(st, 'fidelity');
    st = written(st, addrOf(st.params));
    /* the first handed back: the page stands where the reader is, nothing travels */
    const a = arrive(st, at({ section: 'cost' }), LINK);
    expect(a.params.section).toBe('fidelity');
    expect(a.wrote).toEqual(['/p/sash/fidelity']);
    const b = arrive(a, at({ section: 'fidelity' }), LINK);
    expect(b.wrote).toEqual([]);
    expect(b.landing.kind).toBe('write');
  });
  it('a link inside the page: the page travels to what it names, smoothly; the card keeps its side', () => {
    const st = turn(initial(at(), 0));
    const next = arrive(st, at({ section: 'criteria', item: 'integrity-evidence' }), LINK);
    expect(next.back).toBe(true);
    expect(next.params.back).toBe(true);
    expect(next.crit).toEqual({ slug: 'integrity', play: true });
    expect(next.folds['criteria/integrity-evidence']).toEqual({ open: true, still: true });
    expect(next.landing).toEqual({
      kind: 'move',
      to: { section: 'criteria', item: 'integrity-evidence' },
      smooth: true,
      write: true,
    });
  });
  it('Back puts the card on the side the address names, and nothing plays', () => {
    const st = turn(initial(at({ section: 'criteria', item: 'integrity' }), 0));
    const next = arrive(st, at({ section: 'criteria', item: 'fidelity' }), BACK);
    expect(next.back).toBe(false);
    expect(next.crit).toEqual({ slug: 'fidelity', play: false });
    expect(next.landing).toEqual({
      kind: 'move',
      to: { section: 'criteria', item: 'fidelity' },
      smooth: false,
      write: false,
    });
  });
  it('another prover: the page is drawn afresh from its address', () => {
    const st = toggleFold(initial(at(), 0), 'cost/hardware', true, 'cost', 'hardware');
    const next = arrive(st, at({ id: 'flashprove', section: 'cost' }), LINK);
    expect(next.folds).toEqual({});
    expect(next.landing).toEqual({ kind: 'prover', to: { section: 'cost', item: null } });
  });
  it('a link to the address shown brings its place back in sight', () => {
    const st = initial(at({ section: 'cost' }), 3);
    expect(again(st, 3)).toBe(st);
    expect(again(st, 4).landing).toEqual({
      kind: 'move',
      to: { section: 'cost', item: null },
      smooth: true,
      write: false,
    });
  });
});

describe('the reader’s gestures', () => {
  it('a fold opened then closed: the address names it, then its section alone', () => {
    const open = toggleFold(
      initial(at({ section: 'statement' }), 0),
      'statement/claim-card',
      true,
      'statement',
      'claim-card',
    );
    expect(addrOf(open.params)).toBe('/p/sash/statement/claim-card');
    expect(toggleFold(open, 'statement/claim-card', true, 'statement', 'claim-card')).toBe(open);
    const shut = toggleFold(open, 'statement/claim-card', false, 'statement', 'claim-card');
    expect(addrOf(shut.params)).toBe('/p/sash/statement');
    expect(shut.folds['statement/claim-card']).toEqual({ open: false, still: false });
  });
  it('a criterion opened plays, unless the screen is put back; the card’s side stays in the address', () => {
    const st = turn(initial(at(), 0));
    const open = toggleCrit(st, 'integrity', true, false);
    expect(open.crit).toEqual({ slug: 'integrity', play: true });
    expect(addrOf(open.params)).toBe('/p/sash/criteria/integrity?back=1');
    expect(toggleCrit(st, 'integrity', true, true).crit?.play).toBe(false);
    expect(addrOf(toggleCrit(open, 'integrity', false, false).params)).toBe('/p/sash/criteria?back=1');
  });
  it('the address follows the section read, but not to the top while it names an item', () => {
    expect(follows(at({ section: 'cost' }), 'fidelity')).toBe(true);
    expect(follows(at({ section: 'cost' }), 'cost')).toBe(false);
    expect(follows(at({ section: 'statement', item: 'claim-card' }), null)).toBe(false);
    expect(follows(at({ section: 'statement' }), null)).toBe(true);
  });
});

describe('the rail', () => {
  const params = at({ section: 'cost' });
  it('says the address before the page lands, where it travels while it does, the section read after', () => {
    expect(railAt({ kind: 'address' }, 'fidelity', params)).toBe('cost');
    expect(railAt({ kind: 'travel', to: 'sessions', glide: true }, 'fidelity', params)).toBe('sessions');
    expect(railAt({ kind: 'reading', glide: true, follow: false }, 'fidelity', params)).toBe('fidelity');
    expect(railAt({ kind: 'reading', glide: true, follow: false }, undefined, params)).toBe('cost');
  });
  it('its line glides only for a move of the reader', () => {
    expect(railMove({ kind: 'address' })).toBe('jump');
    expect(railMove({ kind: 'travel', to: 'cost', glide: false })).toBe('jump');
    expect(railMove({ kind: 'reading', glide: true, follow: false })).toBe('glide');
  });
  it('another prover opens at the section read, never at Criteria', () => {
    expect(keptSection('cost')).toBe('cost');
    expect(keptSection('criteria')).toBeNull();
    expect(keptSection(null)).toBeNull();
  });
});
