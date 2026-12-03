/* The definitions of the views that load with their own chunk (a prover's page, Learn, About and the glossary), read by their routes
   (app/router.tsx) when asked for, and held once read: a later move to the view does not wait for a task of its own
   (an import() resolves in a later task even when its module is in). A read that fails is not held: the next one asks
   again. */
import { ahead } from './ahead';

function held<T>(load: () => Promise<T>): () => T | Promise<T> {
  let value: T | null = null;
  let loading: Promise<T> | null = null;
  return () => {
    if (value) return value;
    loading ??= load().then(
      (m) => {
        value = m;
        return m;
      },
      (e: unknown) => {
        loading = null;
        throw e;
      },
    );
    return loading;
  };
}

export const defs = {
  prover: held(() => import('../views/prover/def')),
  learn: held(() => import('../views/learn/def')),
  rules: held(() => import('../views/rules/def')),
};

/* the definitions read ahead, once the first page is drawn */
export function preloadDefs(): void {
  for (const read of [defs.prover, defs.learn, defs.rules]) ahead(Promise.resolve(read()));
}
