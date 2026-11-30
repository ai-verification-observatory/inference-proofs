/* data/prover.json: a prover's page's own sentences, read from the pages the site build wrote (web/draw/app_prover.py),
   by system id. */
import { z } from 'zod/mini';

export const ProverWords = z.record(z.string(), z.object({}));
export type ProverWords = z.infer<typeof ProverWords>;
