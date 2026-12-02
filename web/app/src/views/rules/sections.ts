/* The reference as these places draw it, read from the source (source.ts): Who runs it and the glossary, each a list
   of items. Text fields keep the site's markup; markup.ts draws it. */
import type { AboutRow, Block, Source } from './source';
import { esc, shown } from './text';

export type SecId = 'about' | 'glossary';

export type Item = {
  id: string;
  sec: SecId;
  /* the name shown */
  name: string;
  rows: readonly AboutRow[];
  blocks: readonly Block[];
  /* the first part of Who runs it: headed by the page's h1, no name of its own, no small cards */
  bare: boolean;
};

export type Sec = {
  id: SecId;
  title: string;
  /* paragraphs of the site's markup */
  lead: string[];
  items: Item[];
};

export function sections(S: Source): Sec[] {
  return [
    {
      id: 'about',
      title: S.about.title,
      lead: [esc(S.about.belief)],
      items: S.about.parts.map((p, i) => ({
        id: p.id,
        sec: 'about',
        name: shown(p.title),
        rows: p.rows,
        blocks: [],
        bare: i === 0,
      })),
    },
    { id: 'glossary', title: S.glossary.title, lead: [esc(S.glossary.summary)], items: [] },
  ];
}
