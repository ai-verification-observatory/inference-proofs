/* The app in the browser. A page written by the prerender is hydrated when the address shown is the one it was written
   for; else (an old #/ address, a query, the 404 page) it is drawn afresh, in one task. Until then nothing of the page
   of the path is painted (src/boot.ts marked it, app/fresh.ts): the mark comes off in the task that draws. */
import './styles/app.css';
import { createBrowserHistory, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { notWritten, unmark } from './app/fresh';
import { Navigator } from './app/navigator';
import { createAppRouter } from './app/router';
import { useFrame } from './app/store';
import { fetched } from './data/load';

const base = import.meta.env.BASE_URL;
const root = document.getElementById('root');
if (!root) throw new Error('no #root');

/* read before an address of the hash-routed app ('#/p/flashprove') is rewritten to the path it names */
const fresh = notWritten(document, location) || !root.firstChild;
const old = location.hash.startsWith('#/');
/* a static host may answer a folder's address with a slash added ('/p/sash/', the page of /p/sash): the app's
   addresses have none, and the router, which reads them without it, would otherwise redirect to the same address
   without end */
const slashed = !old && location.pathname.length > base.length && location.pathname.endsWith('/');
if (old) history.replaceState(null, '', base + location.hash.slice(2));
if (slashed) history.replaceState(null, '', location.pathname.replace(/\/+$/, '') + location.search + location.hash);

const nav = new Navigator(() =>
  createAppRouter({ history: createBrowserHistory(), source: fetched(base), isServer: false, base }),
);
useFrame.setState({ nav });
const { router } = nav;
await router.load();
const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);
if (fresh) {
  const r = createRoot(root);
  flushSync(() => r.render(app));
  unmark(document);
} else {
  /* drawn as the server drew it: TanStack Router renders its matches without the Suspense it adds for a client-only
     start (the same markup as renderToString wrote) */
  router.ssr = { manifest: undefined };
  hydrateRoot(root, app);
}
