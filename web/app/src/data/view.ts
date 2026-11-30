/* data/view.json: the view the site's pages are drawn from, whole (iproofs.site.view). The schema names what the cards
   read of it; what it does not name is dropped when the file is read. */
import { z } from 'zod/mini';

export const View = z.object({
  repository: z.string(),
  link_ref: z.string(),
  licence: z.string(),
  /* the card (src/card): whether a criterion's grade rests on our reading of the publisher's words */
  rungs: z.array(
    z.object({
      id: z.string(),
      rows: z.array(
        z.object({
          system: z.string(),
          glyph: z.array(z.object({ id: z.string(), reading: z.optional(z.nullable(z.boolean())) })),
          /* Rules (views/rules): a figure the rule defines beside the card's, its scope, its value or its reason */
          figures: z.optional(
            z.record(
              z.string(),
              z.object({
                scope: z.optional(z.nullable(z.string())),
                value: z.optional(z.nullable(z.number())),
                null_reason: z.optional(z.nullable(z.string())),
              }),
            ),
          ),
          /* Rules: the KL figure of the fidelity rule, or why it is not measured */
          fidelity: z.optional(
            z.nullable(
              z.object({
                kl: z.optional(z.nullable(z.union([z.number(), z.object({ v: z.nullable(z.number()) })]))),
                kl_note: z.optional(z.nullable(z.string())),
              }),
            ),
          ),
        }),
      ),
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
          }),
        ),
      ),
    }),
  ),
  /* the card: the cited fact of a system not run, and where it is */
  not_run: z.array(
    z.object({
      id: z.string(),
      source: z.optional(
        z.nullable(z.object({ words: z.optional(z.nullable(z.string())), url: z.optional(z.nullable(z.string())) })),
      ),
    }),
  ),
});
export type View = z.infer<typeof View>;
