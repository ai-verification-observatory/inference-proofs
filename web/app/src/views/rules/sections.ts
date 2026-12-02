/* The reference as these places draw it, read from rules.json: Who runs it and the glossary, each a list of items.
   Text fields keep the site's markup; markup.ts draws it. */
import type { Block, RuleRow, RulesWords } from '../../data/rules';
import { esc, shown } from './text';

export type SecId = 'about' | 'glossary';

export type Item = {
  id: string;
  sec: SecId;
  /* the name shown */
  name: string;
  rows: RuleRow[];
  blocks: Block[];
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

const PART_NAME: Readonly<Record<string, string>> = { ties: 'Disclosures and ties' };

export function sections(R: RulesWords): Sec[] {
  return [
    {
      id: 'about',
      title: 'About',
      lead: [esc(R.mandate.belief)],
      items: R.mandate.sections.map((s) => ({
        id: s.id,
        sec: 'about',
        name: shown(PART_NAME[s.id] ?? s.title),
        rows: s.rows,
        blocks: [],
        bare: s.id === 'who-runs-it',
      })),
    },
    { id: 'glossary', title: R.glossary.title, lead: [esc(R.glossary.summary)], items: [] },
  ];
}

/* the grades in the order the glossary's term of the grades draws them over its text */
export const gradesOf = (R: RulesWords): string[] | null =>
  R.checks.sections.find((s) => s.id === 'glyph')?.scale ?? null;
