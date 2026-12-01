/* A delay owned by a component: set() replaces the delay pending, clear() drops it, and it is dropped on unmount. */
import { useEffect, useState } from 'react';

export type Timeout = { set: (fn: () => void, ms: number) => void; clear: () => void };

export function useTimeout(): Timeout {
  const [t] = useState<Timeout>(() => {
    let id: ReturnType<typeof setTimeout> | null = null;
    const clear = (): void => {
      if (id != null) clearTimeout(id);
      id = null;
    };
    return {
      clear,
      set: (fn, ms) => {
        clear();
        id = setTimeout(() => {
          id = null;
          fn();
        }, ms);
      },
    };
  });
  useEffect(() => t.clear, [t]);
  return t;
}
