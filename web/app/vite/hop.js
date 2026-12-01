/* hop.js: the first script of every page the prerender writes (vite/prerender.ts), run before the page is drawn.

   A static host serves one file a path, the page of the address without its query. An address whose query is drawn
   otherwise (?prover=sash on a step of Learn, ?back=1 on a prover's page...) has its own page, written beside it
   (learn/proving/@prover=sash.html), and listed on the page of its path (<meta name="variants">). Here, before anything
   of the page of the path is painted, the browser is sent to that page in place of this one (location.replace: the
   history keeps one entry), and that page shows the address it was written for. So the first frame shows the state the
   address names, and the page is hydrated as it is; with scripts off a page reads as the address without its query.

   An address of the hash-routed app ('#/p/flashprove?back=1') is sent to the page of the path it names. */
(() => {
  const here = document.currentScript;
  if (!(here instanceof HTMLScriptElement)) return;
  const base = new URL('.', here.src).pathname;
  const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null;
  const at = meta('at');
  if (at === null) return;
  /* this page is left before it is drawn: nothing of it is shown, and entry-client.tsx does not start. The entry's
     state (the place a reload puts back, the router's place in the history) goes with it: a new page starts with none */
  const hop = (to) => {
    document.documentElement.classList.add('is-hop');
    try {
      sessionStorage.setItem('hop', JSON.stringify({ to, state: history.state }));
    } catch {
      /* no storage: the page of the query starts at its top */
    }
    location.replace(to);
  };
  if (location.hash.startsWith('#/')) {
    const [path, query] = location.hash.slice(2).split(/(?=\?)/);
    hop(base + (path ?? '').toLowerCase() + (query ?? ''));
    return;
  }
  const q = at.indexOf('?');
  if (q >= 0) {
    /* the page of an address with a query, reached by its file: the address shows as it was written, with the state of
       the entry it was sent from */
    let state = history.state;
    try {
      const sent = JSON.parse(sessionStorage.getItem('hop') ?? 'null');
      sessionStorage.removeItem('hop');
      if (sent && new URL(sent.to, location.href).pathname === location.pathname) state = sent.state;
    } catch {
      /* no storage: the entry's own state */
    }
    history.replaceState(state, '', base + at.slice(1));
    return;
  }
  /* the query asked for, its pairs in any order, against those that have a page of their own */
  const pairs = (s) =>
    [...new URLSearchParams(s)]
      .map(([k, v]) => `${k}=${v}`)
      .sort()
      .join('&');
  const want = pairs(location.search);
  if (!want) return;
  const list = (meta('variants') ?? '').split(' ').filter(Boolean);
  const found = list.find((v) => pairs(v) === want);
  if (found) hop(`${base}${at.slice(1)}${at === '/' ? '' : '/'}@${found}.html`);
})();
