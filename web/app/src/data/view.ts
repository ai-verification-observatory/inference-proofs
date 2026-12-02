/* data/view.json: the view the site's pages are drawn from, whole (iproofs.site.view). The schema names what the cards
   read of it; what it does not name is dropped when the file is read. */
import { z } from 'zod/mini';
import {
  viewFigure,
  viewGlyph,
  viewKl,
  viewPin,
  viewRow,
  viewRowFidelity,
  viewRung,
  viewSystem,
  viewTop,
} from './prover';

export const View = z.object({
  repository: z.string(),
  link_ref: z.string(),
  licence: z.string(),
  /* Who runs it (views/rules/Partners.tsx): the partners, each with its mark */
  credit: z.object({
    members: z.array(z.object({ name: z.string(), url: z.string(), mark: z.optional(z.nullable(z.string())) })),
  }),
  /* the card (src/card): whether a criterion's grade rests on our reading of the publisher's words */
  rungs: z.array(
    z.object({
      id: z.string(),
      rows: z.array(
        z.object({
          system: z.string(),
          glyph: z.array(z.object({ id: z.string(), reading: z.optional(z.nullable(z.boolean())), ...viewGlyph })),
          /* Rules (views/rules): a figure the rule defines beside the card's, its scope, its value or its reason */
          figures: z.optional(
            z.record(
              z.string(),
              z.object({
                scope: z.optional(z.nullable(z.string())),
                value: z.optional(z.nullable(z.number())),
                null_reason: z.optional(z.nullable(z.string())),
                /* a prover's page (data/prover.ts) */
                ...viewFigure,
              }),
            ),
          ),
          /* Rules: the KL figure of the fidelity rule, or why it is not measured */
          fidelity: z.optional(
            z.nullable(
              z.object({
                kl: z.optional(z.nullable(z.union([z.number(), z.object({ v: z.nullable(z.number()), ...viewKl })]))),
                kl_note: z.optional(z.nullable(z.string())),
                ...viewRowFidelity,
              }),
            ),
          ),
          /* a prover's page (data/prover.ts) */
          ...viewRow,
        }),
      ),
      /* a prover's page (data/prover.ts) */
      ...viewRung,
    }),
  ),
  /* the card: the line on a changed pin */
  systems: z.record(
    z.string(),
    z.object({
      pin: z.optional(
        z.nullable(
          z.object({
            pull: z.nullable(z.number()),
            by_owner: z.optional(z.nullable(z.boolean())),
            merged: z.optional(z.nullable(z.boolean())),
            ...viewPin,
          }),
        ),
      ),
      ...viewSystem,
    }),
  ),
  /* Learn (views/learn): its title and lead, the articles by track (each with its text in the site's markup), the
     glossary's title and text (### a term). The home (views/provers) reads the lead too: the site's own opening, as
     the Learn hub prints it */
  learn: z.object({
    title: z.string(),
    lead: z.string(),
    tracks: z.array(
      z.object({
        name: z.string(),
        pages: z.array(
          z.object({ slug: z.string(), title: z.string(), summary: z.string(), path: z.string(), text: z.string() }),
        ),
      }),
    ),
    glossary: z.object({ title: z.string(), text: z.string() }),
  }),
  /* the card: the cited fact of a system not run, and where it is */
  not_run: z.array(
    z.object({
      id: z.string(),
      source: z.optional(
        z.nullable(z.object({ words: z.optional(z.nullable(z.string())), url: z.optional(z.nullable(z.string())) })),
      ),
    }),
  ),
  /* a prover's page (data/prover.ts) */
  ...viewTop,
});
export type View = z.infer<typeof View>;
