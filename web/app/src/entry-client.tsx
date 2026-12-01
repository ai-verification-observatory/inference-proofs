/* The app in the browser. A page written by the prerender is hydrated when the address shown is the one it was written
   for (<meta name="at">), or a query of its path that has no page of its own (<meta name="variants"> lists those that
   have one: such a query is drawn as its path is); else (the 404 page, a query that names its state another way) it
   is drawn afresh, in one task. A page that hop.js is leaving for the page of its query (html.is-hop) is not started. */
import './styles/app.css';
import { createBrowserHistory, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createAppRouter } from './app/router';
import { setPrerendered } from './app/store';
import { fetched } from './data/load';

const base = import.meta.env.BASE_URL;
const root = document.getElementById('root');
if (!root) throw new Error('no #root');
const meta = (name: string): string | null =>
  document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null;

/* the page as written: the address, and the queries of its path with a page of their own */
function written(at: string, address: string): boolean {
  if (address === at) return true;
  const i = address.indexOf('?');
  return i >= 0 && address.slice(0, i) === at && !(meta('variants') ?? '').split(' ').includes(address.slice(i + 1));
}

async function start(host: HTMLElement): Promise<void> {
  /* an address of the hash-routed app ('#/p/flashprove'), where hop.js did not run: the path it names */
  if (location.hash.startsWith('#/')) history.replaceState(null, '', base + location.hash.slice(2));
  const router = createAppRouter({ history: createBrowserHistory(), source: fetched(base), isServer: false, base });
  await router.load();
  const app = (
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  );
  const at = meta('at');
  const shown = router.state.location.pathname + router.state.location.searchStr;
  const hydrate = at !== null && !!host.firstChild && !host.hasAttribute('data-fresh') && written(at, shown);
  setPrerendered(hydrate);
  if (hydrate) {
    /* drawn as the server drew it: TanStack Router renders its matches without the Suspense it adds for a client-only
       start (the same markup as renderToString wrote) */
    router.ssr = { manifest: undefined };
    hydrateRoot(host, app);
  } else {
    host.removeAttribute('data-fresh');
    const r = createRoot(host);
    flushSync(() => r.render(app));
  }
}

if (!document.documentElement.classList.contains('is-hop')) await start(root);
