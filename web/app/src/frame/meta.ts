/* The leaf route: its view and its Meta, read from the router's matches (the same on the server and in the browser). */
import { useMatches } from '@tanstack/react-router';
import { type Meta, metaOf, type ViewName } from '../app/views';

const lost = (data: unknown): boolean => !!data && typeof data === 'object' && 'lost' in data && data.lost === true;

export type Leaf = { view: ViewName; meta: Meta; key: string; path: string };

export function useLeaf(): Leaf {
  return useMatches({
    select: (ms) => {
      const leaf = ms.at(-1);
      return {
        /* a view that does not know the thing asked for answers with the lost page (its loader says lost) */
        view: lost(leaf?.loaderData) ? 'lost' : (leaf?.staticData.view ?? 'lost'),
        meta: metaOf(leaf?.loaderData),
        key: leaf ? leaf.pathname + JSON.stringify(leaf.search) : '',
        path: leaf?.pathname ?? '/',
      };
    },
    structuralSharing: true,
  });
}
