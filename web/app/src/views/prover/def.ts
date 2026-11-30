/* A prover's page as the frame knows it (js/prover.js, App.view('prover')). */
import { href } from '../../app/addr';
import type { Board } from '../../app/board';
import type { Meta } from '../../app/views';

export const SECTIONS = [
  ['criteria', 'Criteria'],
  ['statement', 'Statement'],
  ['checks', 'Checks'],
  ['cost', 'Cost'],
  ['fidelity', 'Fidelity'],
  ['sessions', 'Sessions'],
] as const;
export type Section = (typeof SECTIONS)[number][0];
const isSection = (s: string | undefined): s is Section => SECTIONS.some((x) => x[0] === s);

export type ProverParams = { id: string; section: Section | null; item: string | null; back: boolean };

/* an item a section has (itemOk of js/prover.js): ported with the view */
export function itemOk(_b: Board, _id: string, _section: Section, _item: string): boolean {
  return true;
}

export function params(
  b: Board,
  p: { id?: string | undefined; section?: string | undefined; item?: string | undefined },
  q: { back?: string | undefined },
): ProverParams {
  const id = p.id ?? '';
  const s = b.system(id);
  const section = s && isSection(p.section) ? p.section : null;
  const item = section && p.item && itemOk(b, id, section, p.item) ? p.item : null;
  return { id, section, item, back: !!s && q.back === '1' };
}
export const canon = (b: Board, p: ProverParams): string | null =>
  b.system(p.id) ? href(['p', p.id, p.section, p.item], p.back ? { back: 1 } : undefined) : null;
export function meta(b: Board, p: ProverParams): Meta {
  const s = b.system(p.id);
  const sec = SECTIONS.find((x) => x[0] === p.section);
  return {
    title: s ? s.name + (sec ? `: ${sec[1]}` : '') : 'No such prover',
    description: '',
    place: 'provers',
    up: '/',
  };
}

/* every address of a prover's page, as it writes them, for the prerender: the page and each section (the items of a
   section are added with the view) */
export function addresses(b: Board): string[] {
  return b.systems.flatMap((s) => [href(['p', s.id]), ...SECTIONS.map(([sec]) => href(['p', s.id, sec]))]);
}
