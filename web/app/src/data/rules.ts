/* data/rules.json: the site's own sentences for Rules, Who runs it, the glossary and Autoresearch, read from the pages
   the site build wrote (web/draw/app_rules.py). Text fields hold the site's markup (links with data-t and data-to, a
   grade as <span data-grade>), drawn by views/rules/model.ts. */
import { z } from 'zod/mini';

const str = z.string();
const opt = <T extends z.ZodMiniType>(t: T) => z.optional(t);

/* a row of a rule, of a part of Who runs it: its key, its text, a list, the sources it cites */
export const RuleRow = z.object({
  k: opt(str),
  h: opt(str),
  id: opt(str),
  grade: opt(str),
  klink: opt(z.object({ t: str, to: opt(str) })),
  list: opt(z.array(str)),
  src: opt(z.array(z.object({ href: str, label: str }))),
});
export type RuleRow = z.infer<typeof RuleRow>;

/* a paragraph of a lead: the site's text, and the anchor it answers to */
const Lead = z.object({ h: str, id: opt(str) });

/* one rule of a section of the Checks page */
export const Entry = z.object({
  id: opt(str),
  name: str,
  lead: opt(str),
  term: opt(str),
  rows: z.array(RuleRow),
});
export type Entry = z.infer<typeof Entry>;

export const Section = z.object({
  id: str,
  title: str,
  lead: z.array(Lead),
  entries: z.array(Entry),
  rows: z.array(RuleRow),
  scale: opt(z.array(str)),
  table: opt(z.object({ id: str, title: str, head: z.array(str), rows: z.array(z.array(str)) })),
});
export type Section = z.infer<typeof Section>;

/* a block of an article part (How we compare, Autoresearch) */
const Cell = z.object({ n: str, name: str, h: str, id: opt(str) });
export const Block = z.object({
  t: str,
  h: opt(z.union([str, z.array(str)])),
  items: opt(z.array(z.union([str, Cell]))),
  title: opt(str),
  id: opt(str),
  cap: opt(str),
});
export type Block = z.infer<typeof Block>;
const Part = z.object({ id: str, name: str, blocks: z.array(Block) });

export const Term = z.object({ id: str, name: str, h: str, short: opt(str) });
export type Term = z.infer<typeof Term>;

export const RulesWords = z.object({
  checks: z.object({ sections: z.array(Section) }),
  method: z.object({
    title: str,
    summary: str,
    intro: z.array(z.object({ t: str, h: str })),
    parts: z.array(Part),
  }),
  mandate: z.object({
    belief: str,
    sections: z.array(z.object({ id: str, title: str, rows: z.array(RuleRow) })),
  }),
  glossary: z.object({ title: str, summary: str, terms: z.array(Term) }),
  autoresearch: z.object({
    title: str,
    soon: str,
    summary: str,
    mock: z.object({
      label: str,
      app: str,
      path: str,
      note: str,
      heads: z.array(str),
      statement: str,
      code: str,
      facts: z.array(z.object({ k: str, v: str })),
      cells: z.array(str),
      head: z.array(str),
      rows: z.array(
        z.object({
          state: str,
          n: str,
          variant: str,
          verdict: str,
          nil: z.array(z.boolean()),
          nil_words: str,
          kept: str,
        }),
      ),
    }),
    parts: z.array(Part),
  }),
});
export type RulesWords = z.infer<typeof RulesWords>;
