/* The leaf route: its view and its Meta, read from the router's matches (the same on the server and in the browser). */
import { useMatches } from '@tanstack/react-router';
import type { Meta, ViewName } from '../app/views';

const NONE: Meta = { title: '', description: '', place: null, up: null };

function metaOf(data: unknown): Meta {
  if (data && typeof data === 'object' && 'meta' in data) {
    const m = data.meta;
    if (m && typeof m === 'object' && 'title' in m && 'place' in m && 'up' in m && 'description' in m) {
      const { title, place, up, description } = m;
      if (
        typeof title === 'string' &&
        typeof description === 'string' &&
        (up === null || typeof up === 'string') &&
        (place === null || place === 'provers' || place === 'learn' || place === 'rules' || place === 'about')
      )
        return { title, description, place, up };
    }
  }
  return NONE;
}

export type Leaf = { view: ViewName; meta: Meta; key: string };

export function useLeaf(): Leaf {
  return useMatches({
    select: (ms) => {
      const leaf = ms[ms.length - 1];
      return {
        view: leaf?.staticData.view ?? 'lost',
        meta: metaOf(leaf?.loaderData),
        key: leaf ? leaf.pathname + JSON.stringify(leaf.search) : '',
      };
    },
    structuralSharing: true,
  });
}
export const useMeta = (): Meta => useLeaf().meta;
