/* A page of these places, as it is drawn: Who runs it (its head, then its parts) or the glossary (its head, its letters
   and terms); and a definition opened in place, under the first text of the page that links it. */
import { href } from '../../app/addr';
import { words } from '../../app/words';
import { assertNever } from '../../lib/assert';
import type { SafeHtml } from '../../lib/safe-html';
import { type ItemDeps, type ItemVM, itemVM } from './item';
import { type CardRef, ctxOf, GRADE_INK } from './markup';
import type { Para, Row } from './rows';
import type { Item, Sec } from './sections';
import { letterKey, type TermX } from './terms';

export type Grade = { name: string; ink: string };
/* a letter of the glossary, and the address that brings the page to it */
export type Letter = { letter: string; href: string };
const lettersOf = (d: PageDeps): Letter[] =>
  d.ref.terms.letters.map((letter) => ({ letter, href: href(['glossary'], { at: letter }) }));
/* the grades in one order on every screen: the scale, then the ones off it */
export type Scale = { on: Grade[]; off: Grade[] };

export type HeadVM = { title: string; lead: Para[]; letters: Letter[] | null };
export type TermVM = { id: string; dn: string; href: string; at: boolean; scale: Scale | null; p: Para; on: CardRef[] };
export type Entry = { t: 'item'; vm: ItemVM } | { t: 'letter'; letter: string } | { t: 'term'; vm: TermVM };

export type SecVM = { head: HeadVM; list: Entry[] };

export type DefVM = {
  id: string;
  dn: string;
  body: { t: 'text'; text: string } | { t: 'html'; html: SafeHtml };
  link: { href: string; text: string };
};

const ON_SCALE = ['Met', 'Mostly met', 'Partly met', 'Not met'];
const OFF_SCALE = ['Not stated', 'Failed', 'Not decided'];
/* the term of the grades shows the scale over its text */
const GRADES_TERM = 'met-mostly-met-partly-met';

export function scaleOf(list: readonly string[]): Scale {
  const g = (name: string): Grade => ({ name, ink: GRADE_INK[name] ?? 'is-hollow' });
  return {
    on: ON_SCALE.filter((n) => list.includes(n)).map(g),
    off: [
      ...OFF_SCALE.filter((n) => list.includes(n)),
      ...list.filter((n) => !ON_SCALE.includes(n) && !OFF_SCALE.includes(n)),
    ].map(g),
  };
}

export type PageDeps = ItemDeps;

export function headVM(d: PageDeps, sec: Sec): HeadVM {
  const ctx = ctxOf();
  return {
    title: sec.title,
    lead: sec.lead.map((l, i) => ({ ...d.M.rich(l, ctx), slot: `head/${i}` })),
    letters: sec.id === 'glossary' ? lettersOf(d) : null,
  };
}

function termVM(d: PageDeps, t: TermX, at: boolean): TermVM {
  const ctx = ctxOf(t.id);
  const scale = d.ref.grades;
  return {
    id: t.id,
    dn: t.dn,
    href: href(['glossary', t.id]),
    at,
    scale: t.id === GRADES_TERM && scale ? scaleOf(scale) : null,
    p: { ...d.M.rich(t.h, ctx), slot: `t/${t.id}` },
    on: d.M.namedIn(t.h),
  };
}

/* Who runs it: its head, then its parts (the one the address names); or the glossary's terms */
export function secVM(d: PageDeps, sec: Sec, at: Item | null, atTerm: TermX | null): SecVM {
  const list: Entry[] = [];
  if (sec.id === 'glossary') {
    let last = '';
    for (const t of d.ref.terms.sorted) {
      const L = letterKey(t);
      if (L !== last) {
        list.push({ t: 'letter', letter: L });
        last = L;
      }
      list.push({ t: 'term', vm: termVM(d, t, atTerm === t) });
    }
  } else for (const item of sec.items) list.push({ t: 'item', vm: itemVM(d, item, at === item) });
  return { head: headVM(d, sec), list };
}

export function defVM(d: PageDeps, id: string | null): DefVM | null {
  const t = d.ref.def(id);
  if (!t) return null;
  return {
    id: t.id,
    dn: t.dn,
    body: t.short ? { t: 'text', text: words(t.short) } : { t: 'html', html: d.M.bare(t.h, 'first') },
    link: { href: href(['glossary', t.id]), text: `Glossary: ${t.dn.toLowerCase()}` },
  };
}

/* ---------------- where a definition opens ---------------- */
/* the place a term opens under, for each text that links it: a paragraph, a list (under the list), a cell */
export type Spot = { slot: string; terms: readonly string[] };
const spot = (p: Para): Spot => ({ slot: p.slot, terms: p.terms });
function rowSpots(r: Row): Spot[] {
  switch (r.t) {
    case 'text':
      return [
        ...(r.p ? [spot(r.p)] : []),
        ...(r.list ? [{ slot: r.list.slot, terms: r.list.items.flatMap((p) => p.terms) }] : []),
      ];
    case 'p':
    case 'step':
      return [spot(r.p)];
    case 'ul':
      return [{ slot: r.slot, terms: r.items.flatMap((p) => p.terms) }];
    case 'note':
      return r.ps.map(spot);
    default:
      return assertNever(r);
  }
}
export function itemSpots(vm: ItemVM): Spot[] {
  return vm.rest.flatMap((p) => (p.t === 'row' ? rowSpots(p.row) : []));
}
/* the texts of a page in the order it reads them */
export type Spots = Spot[];
export function secSpots(vm: SecVM): Spots {
  const all: Spot[] = vm.head.lead.map(spot);
  for (const e of vm.list) {
    if (e.t === 'term') all.push(spot(e.vm.p));
    if (e.t === 'item') all.push(...itemSpots(e.vm));
  }
  return all;
}
/* where a term the address names opens: under the first text that links it */
export function firstSpot(spots: Spots, term: string): string | null {
  return spots.find((s) => s.terms.includes(term))?.slot ?? null;
}
