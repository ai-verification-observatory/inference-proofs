/* The world every card below it is printed in: <CardWorld value={world({ ip, view, note, words })}>. */
import { createContext, useContext } from 'react';
import type { World } from './model';

const WorldContext = createContext<World | null>(null);
export const CardWorld = WorldContext.Provider;
export function useCardWorld(): World {
  const w = useContext(WorldContext);
  if (!w) throw new Error('a Card is drawn inside <CardWorld value={world(...)}>');
  return w;
}
