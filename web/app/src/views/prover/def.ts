/* A prover's page as the frame knows it: what it reads of its address, the address written one way, its title, the place it lights and its way back, its entries in the finder, and every address it
   writes (for the prerender).

   Addresses: /p/<id>[/<section>[/<item>]], ?back=1 when the held card shows its back. A section is one of SECTIONS; an
   item is a fold of its section (ITEMS), or on Criteria a criterion's slug, alone or with -evidence or -why, or scope. */
import { href, prover, slug } from '../../app/addr';
import type { Board, BoardSystem } from '../../app/board';
import { type FinderEntry, type Meta, NOTHING_HERE } from '../../app/views';

export const SECTIONS = [
  ['criteria', 'Criteria'],
  ['statement', 'Statement'],
  ['checks', 'Checks'],
  ['cost', 'Cost'],
  ['fidelity', 'Fidelity'],
  ['sessions', 'Sessions'],
] as const;
export type Section = (typeof SECTIONS)[number][0];
export const isSection = (s: string | null | undefined): s is Section => SECTIONS.some((x) => x[0] === s);

/* what opens in each section: its state rides in the address. A criterion is its own slug, with -evidence or -why. */
export const ITEMS: Readonly<Record<Section, readonly string[]>> = {
  criteria: [],
  statement: ['claim-card'],
  checks: ['records'],
  cost: ['hardware'],
  fidelity: ['copies'],
  sessions: [],
};
/* the criterion an item of Criteria names ('integrity-evidence' -> 'integrity') */
export const critSlug = (item: string): string => item.replace(/-(evidence|why)$/, '');

export type ProverParams = { id: string; section: Section | null; item: string | null; back: boolean };

/* an item a section has */
export function itemOk(s: Pick<BoardSystem, 'criteria'>, section: Section, item: string): boolean {
  return section === 'criteria'
    ? item === 'scope' || s.criteria.some((c) => slug(c.name) === critSlug(item))
    : ITEMS[section].includes(item);
}

export function params(
  b: Board,
  p: { id?: string | undefined; section?: string | undefined; item?: string | undefined },
  q: { back?: string | undefined },
): ProverParams {
  const id = p.id ?? '';
  const s = b.system(id);
  const section = s && isSection(p.section) ? p.section : null;
  const item = s && section && p.item && itemOk(s, section, p.item) ? p.item : null;
  return { id, section, item, back: !!s && q.back === '1' };
}
/* the address as the page reads it: an unknown section or item is dropped, and so is any other key of the query. An
   unknown prover keeps the address as typed. */
export const canon = (b: Board, p: ProverParams): string | null =>
  b.system(p.id) ? href(['p', p.id, p.section, p.item], p.back ? { back: 1 } : undefined) : null;

/* the h1 and the title of the page of an id the board does not hold */
export const NO_PROVER = 'No prover at this address';

/* the title of a page: the prover and its section; an unknown prover; /p alone is no prover's page, the frame's page
   of nothing */
function titleOf(s: BoardSystem | null, p: ProverParams): string {
  const sec = SECTIONS.find((x) => x[0] === p.section);
  if (s) return s.name + (sec ? `: ${sec[1]}` : '');
  return p.id ? NO_PROVER : NOTHING_HERE;
}

export function meta(b: Board, p: ProverParams): Meta {
  const s = b.system(p.id);
  return {
    title: titleOf(s, p),
    description: '',
    place: s || p.id ? 'provers' : null,
    up: '/',
  };
}

/* a row's name says the prover and the section; the prover's card, with its model, stands in the group above. The
   keys are one string, the words joined by a comma. */
export function finder(b: Board): FinderEntry[] {
  return b.systems.flatMap((s) =>
    SECTIONS.map(([id, name]) => ({
      label: `${s.name}: ${name}`,
      kind: 'prover page',
      keys: [s.name, name].join(','),
      href: prover(s.id, id),
    })),
  );
}

/* every path of a prover's page, as it writes them, for the prerender: the page, each section, and what opens in each
   section (?back=1 is a query: the client draws it afresh) */
export function addresses(b: Board): string[] {
  return b.systems.flatMap((s) => [
    href(['p', s.id]),
    ...SECTIONS.flatMap(([sec]) => [
      href(['p', s.id, sec]),
      ...(sec === 'criteria'
        ? ['scope', ...s.criteria.flatMap((c) => ['', '-evidence', '-why'].map((end) => slug(c.name) + end))]
        : ITEMS[sec]
      ).map((item) => href(['p', s.id, sec, item])),
    ]),
  ]);
}
