/* data/rules.json: the site's own sentences for Rules, Who runs it, the glossary and Autoresearch, read from the pages
   the site build wrote (web/draw/app_rules.py). */
import { z } from 'zod/mini';

export const RulesWords = z.object({ pages: z.array(z.string()) });
export type RulesWords = z.infer<typeof RulesWords>;
