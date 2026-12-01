/* Keys of the mounted view: useKeys([['f', fn], ['ArrowRight', fn]]) while the view is mounted; not heard while typing
   or while the finder is open (the frame's keys, frame/listeners.ts, decide). A key's name is matched without case
   ('f' hears Shift+F too). A function that returns false lets the key do what it does by default. The maps live in
   the store, the latest mounted last. */
import { useEffect } from 'react';
import { frame, type KeyMap, useFrame } from './store';

export type KeyFn = (e: KeyboardEvent) => boolean | undefined;
/* a key's name (KeyboardEvent.key) and what it does */
export type KeyBinding = readonly [key: string, fn: KeyFn];

export function useKeys(bindings: readonly KeyBinding[]): void {
  useEffect(() => {
    const map: KeyMap = new Map(bindings.map(([k, fn]) => [k.toLowerCase(), fn]));
    useFrame.setState((s) => ({ keys: [...s.keys, map] }));
    return () => useFrame.setState((s) => ({ keys: s.keys.filter((m) => m !== map) }));
  }, [bindings]);
}

/* the function for a key, the latest view's first */
export function keyFn(key: string): KeyFn | null {
  const maps = frame().keys;
  const k = key.toLowerCase();
  for (let i = maps.length - 1; i >= 0; i--) {
    const fn = maps[i]?.get(k);
    if (fn) return fn;
  }
  return null;
}
