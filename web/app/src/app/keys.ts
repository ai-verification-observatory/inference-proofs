/* Keys of the mounted view: useKeys({f: fn, ArrowRight: fn}) while the view is mounted; not heard while typing or
   while the finder is open (the frame's keys, frame/listeners.ts, decide). A function that returns false lets the key
   do what it does by default. The maps live in the store, the latest mounted last. */
import { useEffect } from 'react';
import { frame, type KeyMap, useFrame } from './store';

export type KeyFn = (e: KeyboardEvent) => boolean | undefined;

export function useKeys(map: KeyMap): void {
  useEffect(() => {
    useFrame.setState((s) => ({ keys: [...s.keys, map] }));
    return () => useFrame.setState((s) => ({ keys: s.keys.filter((m) => m !== map) }));
  }, [map]);
}

/* the function for a key, the latest view's first */
export function keyFn(key: string): KeyFn | null {
  const maps = frame().keys;
  for (let i = maps.length - 1; i >= 0; i--) {
    const m = maps[i];
    const fn = m?.[key] ?? m?.[key.toLowerCase()];
    if (fn) return fn;
  }
  return null;
}
