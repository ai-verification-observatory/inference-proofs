/* data/learn.json: what Learn prints from the Checks page (web/draw/app.py `learn_words`, old window.LearnData). The
   schema names what Learn reads of it: three passages, each check's three sentences, the lead and causes of a check not
   decided, three figures' definitions, each criterion's lead and the rule of each grade. */
import { z } from 'zod/mini';

const str = z.string();

export const LearnWords = z.object({
  passages: z.object({ passed: str, not_tested: str, binding: str }),
  checks: z.record(str, z.object({ says: str, passes: str, fails: str })),
  undecided: z.object({ lead: str, causes: z.record(str, str) }),
  figures: z.record(str, str),
  criteria: z.record(str, z.object({ lead: str, grades: z.record(str, str) })),
});
export type LearnWords = z.infer<typeof LearnWords>;
