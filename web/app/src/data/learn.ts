/* data/learn.json: what Learn prints from the Checks page (web/draw/app.py `learn_words`). */
import { z } from 'zod/mini';

export const LearnWords = z.object({ source: z.string() });
export type LearnWords = z.infer<typeof LearnWords>;
