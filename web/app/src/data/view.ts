/* data/view.json: the view the site's pages are drawn from, whole (iproofs.site.view). The schema names what the cards
   read of it; what it does not name is dropped when the file is read. */
import { z } from 'zod/mini';

export const View = z.object({
  repository: z.string(),
  link_ref: z.string(),
  licence: z.string(),
});
export type View = z.infer<typeof View>;
