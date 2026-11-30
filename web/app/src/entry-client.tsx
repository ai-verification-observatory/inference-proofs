/* The app in the browser. A page written by the prerender is hydrated when the address shown is the one it was written
   for; else (an old #/ address, a query, the 404 page) it is drawn afresh, in one task, before the first paint. */
import './styles/app.css';
import { createBrowserHistory, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createAppRouter } from './app/router';
import { fetched } from './data/load';

const base = import.meta.env.BASE_URL;
const root = document.getElementById('root');
if (!root) throw new Error('no #root');

/* an address of the hash-routed app ('#/p/flashprove') is the path it names */
const old = location.hash.startsWith('#/');
if (old) history.replaceState(null, '', base + location.hash.slice(2));

const router = createAppRouter({ history: createBrowserHistory(), source: fetched(base), isServer: false, base });
await router.load();
const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);
const fresh = old || location.search !== '' || root.hasAttribute('data-fresh') || !root.firstChild;
if (fresh) {
  root.removeAttribute('data-fresh');
  const r = createRoot(root);
  flushSync(() => r.render(app));
} else {
  /* drawn as the server drew it: TanStack Router renders its matches without the Suspense it adds for a client-only
     start (the same markup as renderToString wrote) */
  router.ssr = { manifest: undefined };
  hydrateRoot(root, app);
}
