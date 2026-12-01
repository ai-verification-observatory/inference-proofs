/* The component of each view, loaded with its own chunk. A route's loader waits for its view's chunk (preload), so the
   page is drawn whole on the first render, hydration included. */
import { lazyRouteComponent } from '@tanstack/react-router';
import type { ViewName } from '../app/views';

export const VIEWS = {
  provers: lazyRouteComponent(() => import('./provers/Home'), 'Home'),
  'provers-axes': lazyRouteComponent(() => import('./provers/Axes'), 'Axes'),
  'provers-side': lazyRouteComponent(() => import('./provers/Side'), 'Side'),
  'provers-not-run': lazyRouteComponent(() => import('./provers/NotRun'), 'NotRunView'),
  'provers-model': lazyRouteComponent(() => import('./provers/ModelView'), 'Model'),
  prover: lazyRouteComponent(() => import('./prover/View'), 'View'),
  learn: lazyRouteComponent(() => import('./learn/View'), 'View'),
  rules: lazyRouteComponent(() => import('./rules/View'), 'View'),
  autoresearch: lazyRouteComponent(() => import('./rules/View'), 'Autoresearch'),
  lost: lazyRouteComponent(() => import('../frame/LostView'), 'LostView'),
} satisfies Record<ViewName, unknown>;

export async function preload(name: ViewName): Promise<void> {
  await VIEWS[name].preload?.();
}

/* every view's chunk, once the first page is drawn: a move to another screen draws it in the same frame, as the
   hand-written app did (it held every view from the start), and the card flies at once */
export function preloadAll(): void {
  for (const v of Object.values(VIEWS)) {
    const p = v.preload?.();
    p?.catch(() => {});
  }
}
