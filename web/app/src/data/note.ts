/* data/note.json: what the build says about its own data. null on a release; on records that are not a release's
   (preview/build.py) a tag and a sentence, which the cards print. */
import { z } from 'zod/mini';

export const Note = z.nullable(z.object({ tag: z.string(), text: z.string() }));
export type Note = z.infer<typeof Note>;
