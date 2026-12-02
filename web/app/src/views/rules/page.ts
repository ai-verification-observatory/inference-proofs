/* A page of these places, as it is drawn: the contents of the rules, or a chapter (its head, then its rules, or the
   glossary's letters and terms); and a definition opened in place, under the first text of the page that links it
   (the opened rule's first). */
import { href } from '../../app/addr';
import type { BoardSystem } from '../../app/board';
import { words } from '../../app/words';
import { assertNever } from '../../lib/assert';
import type { SafeHtml } from '../../lib/safe-html';
import { type ItemDeps, type ItemVM, itemVM } from './item';
import { type CardRef, ctxOf, GRADE_INK } from './markup';
import type { Para, Row } from './rows';
import type { Item, Sec } from './sections';
import { letterKey, type TermX } from './terms';
import { esc } from './text';

export type Grade = { name: string; ink: string };
/* a letter of the glossary, and the address that brings the page to it */
export type Letter = { letter: string; href: string };
const lettersOf = (d: PageDeps): Letter[] =>
  d.ref.terms.letters.map((letter) => ({ letter, href: href(['glossary'], { at: letter }) }));
/* the grades in one order on every screen: the scale, then the ones off it */
export type Scale = { on: Grade[]; off: Grade[] };

export type HeadVM = {
  title: string;
  side: Array<{ href: string; text: string }>;
  lead: Para[];
  scale: Scale | null;
  letters: Letter[] | null;
  /* the margin's columns, headed in the band */
  heads: Array<{ col: number; ink: string }>;
  /* two provers of two models: the rule that they are never ranked across models */
  across: Para | null;
};
export type TermVM = { id: string; dn: string; href: string; at: boolean; scale: Scale | null; p: Para; on: CardRef[] };
export type Entry = { t: 'item'; vm: ItemVM } | { t: 'letter'; letter: string } | { t: 'term'; vm: TermVM };

export type IndexVM = {
  lead: Para;
  rows: Array<{
    id: string;
    title: string;
    href: string;
    letters: Letter[] | null;
    items: Array<{ href: string; name: string }>;
    n: string;
  }>;
};
export type SecVM = { head: HeadVM; margin: boolean; list: Entry[] };

export type DefVM = {
  id: string;
  dn: string;
  /* a letter of a formula, set as one */
  letter: boolean;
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

/* summary: the reference's summary (plain text); across: the rule that provers are never ranked across models */
export type PageDeps = ItemDeps & { summary: string; across: string | null };

export function headVM(d: PageDeps, sec: Sec): HeadVM {
  const ctx = ctxOf();
  const side = sec.side.flatMap((x) => {
    const m = /data-to="([^"]*)"[^>]*>([^<]*)</.exec(x);
    return m ? [{ href: href(['learn', 'read', m[1]]), text: `Learn: ${(m[2] ?? '').toLowerCase()}` }] : [];
  });
  const list: readonly BoardSystem[] = sec.stand ? d.cols : [];
  const [a, b] = list;
  const two = !!a && !!b && list.length === 2 && a.rung !== b.rung && (sec.id === 'figures' || sec.id === 'order');
  return {
    title: sec.title,
    side,
    lead: sec.lead.map((l, i) => ({ ...d.M.rich(l, ctx), slot: `head/${i}` })),
    scale: sec.scale ? scaleOf(sec.scale) : null,
    letters: sec.id === 'glossary' ? lettersOf(d) : null,
    heads: list.map((s, col) => ({ col, ink: d.ink(s) })),
    across: two && d.across ? { ...d.M.rich(d.across, ctxOf(null, false)), slot: 'across' } : null,
  };
}

function termVM(d: PageDeps, t: TermX, at: boolean): TermVM {
  const ctx = ctxOf(t.id);
  const scale = d.ref.sec('criteria').scale;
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

/* a chapter: its head, then its rules (the one the address opens, the part it names), or the glossary's terms */
export function secVM(d: PageDeps, sec: Sec, open: Item | null, at: Item | null, atTerm: TermX | null): SecVM {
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
  } else
    for (const item of sec.items)
      list.push({
        t: 'item',
        vm: itemVM(d, sec, item, open === item, sec.form === 'flat' && at === item && !item.bare),
      });
  return { head: headVM(d, sec), margin: sec.stand && d.cols.length > 0, list };
}

export function indexVM(d: PageDeps): IndexVM {
  return {
    lead: { ...d.M.rich(esc(d.summary), ctxOf(null, false)), slot: 'index' },
    rows: d.ref.row.map((s) => ({
      id: s.id,
      title: s.title,
      href: d.ref.secHref(s),
      letters: s.id === 'glossary' ? lettersOf(d) : null,
      items: s.items.map((i) => ({ href: d.ref.itemHref(i), name: i.name })),
      n: s.id === 'glossary' ? `${d.ref.terms.list.length} terms` : '',
    })),
  };
}

export function defVM(d: PageDeps, id: string | null): DefVM | null {
  const t = d.ref.def(id);
  if (!t) return null;
  return {
    id: t.id,
    dn: t.dn,
    letter: !!t.rule,
    body: t.short ? { t: 'text', text: words(t.short) } : { t: 'html', html: d.M.bare(t.h, 'first') },
    link: t.rule
      ? { href: d.ref.itemHref(t.rule), text: `Rules: ${t.rule.name.toLowerCase()}` }
      : { href: href(['glossary', t.id]), text: `Glossary: ${t.dn.toLowerCase()}` },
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
    case 'table':
      return r.rows.flatMap((tr) => tr.cells.map(spot));
    case 'p':
    case 'step':
      return [spot(r.p)];
    case 'ul':
      return [{ slot: r.slot, terms: r.items.flatMap((p) => p.terms) }];
    case 'note':
      return r.ps.map(spot);
    case 'board':
    case 'serving':
      return [];
    default:
      return assertNever(r);
  }
}
export function itemSpots(vm: ItemVM): Spot[] {
  return vm.rest.flatMap((p) => {
    if (p.t === 'row') return rowSpots(p.row);
    if (p.t === 'say' && p.say.t === 'html') return [spot(p.say.p)];
    return [];
  });
}
/* the texts of a page in the order it reads them, and those of its opened rule */
export type Spots = { all: Spot[]; open: Spot[] };
export function secSpots(vm: SecVM): Spots {
  const all: Spot[] = [...vm.head.lead.map(spot), ...(vm.head.across ? [spot(vm.head.across)] : [])];
  let open: Spot[] = [];
  for (const e of vm.list) {
    if (e.t === 'term') all.push(spot(e.vm.p));
    if (e.t !== 'item') continue;
    const s = itemSpots(e.vm);
    all.push(...s);
    if (e.vm.open) open = s;
  }
  return { all, open };
}
/* the contents: its one text */
export const indexSpots = (vm: IndexVM): Spots => ({ all: [spot(vm.lead)], open: [] });
/* where a term the address names opens: under the first text that links it, the opened rule's first */
export function firstSpot(spots: Spots, term: string): string | null {
  const has = (s: Spot): boolean => s.terms.includes(term);
  return (spots.open.find(has) ?? spots.all.find(has))?.slot ?? null;
}
