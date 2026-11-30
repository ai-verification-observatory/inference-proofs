/* Keys of the mounted view (App.keys): useKeys({f: fn, ArrowRight: fn}) while the view is mounted; not heard while
   typing or while the finder is open. A function that returns false lets the key do what it does by default. */
import { useEffect, useRef } from 'react';

export type KeyFn = (e: KeyboardEvent) => boolean | undefined;
const maps = new Set<{ current: Readonly<Record<string, KeyFn>> }>();

export function useKeys(map: Readonly<Record<string, KeyFn>>): void {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    maps.add(ref);
    return () => {
      maps.delete(ref);
    };
  }, []);
}

/* the function for a key, the latest view's first */
export function keyFn(key: string): KeyFn | null {
  const all = [...maps].reverse();
  for (const m of all) {
    const fn = m.current[key] ?? m.current[key.toLowerCase()];
    if (fn) return fn;
  }
  return null;
}
