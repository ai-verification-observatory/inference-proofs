/* Markup the app may write into the page as it is: a string branded SafeHtml. The one component that writes markup,
   <Html> (frame/Html.tsx), takes nothing else.

   Its producers are the data boundary alone: a schema of src/data that reads a field of the site's own markup through
   SafeHtml, and retireHtml (app/words.ts), which retires the words of markup the code assembled from the data and the
   code's own strings. Nothing else calls SafeHtml.parse: a string a reader typed never becomes one. */
import { z } from 'zod/mini';

export const SafeHtml = z.string().brand<'SafeHtml'>();
export type SafeHtml = z.infer<typeof SafeHtml>;
