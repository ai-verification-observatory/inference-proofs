/* An address the prerender did not write as it is shown: one with a query (?prover=, ?back=1, ?term=...), an address
   of the hash-routed app (#/p/flashprove), or an address nothing answers (the host serves 404.html, which the prerender
   marks with data-fresh on <html>). A static host serves a page that is not the state the address names, so nothing of it is painted until the client has drawn the address (entry-client.tsx, in one
   task): src/boot.ts marks <html> before the body is drawn, base.css keeps #root unseen while the mark is on, and
   the client takes it off in the frame it draws. The hand-written app painted nothing before its script had drawn
   either. With scripts off the mark is never set, and the page reads as its path.

   If the client cannot draw (its bundle does not load, or it throws), the mark comes off and the page of the path is
   shown: boot.ts listens for an error before anything else runs. */
export const DRAWING_ATTR = 'data-drawing';
/* the client runs: what it alone places for the window (the axes' plots) waits for it, unseen (provers.css) */
export const CLIENT_ATTR = 'data-client';

/* on <html>: the page is not the page of any address (404.html) */
export const FRESH_ATTR = 'data-fresh';

export const notWritten = (doc: Document, loc: Pick<Location, 'search' | 'hash'>): boolean =>
  loc.search !== '' || loc.hash.startsWith('#/') || doc.documentElement.hasAttribute(FRESH_ATTR);

export function unmark(doc: Document): void {
  doc.documentElement.removeAttribute(DRAWING_ATTR);
}

/* run before the body is drawn */
export function markDrawing(doc: Document, win: Window): void {
  doc.documentElement.setAttribute(CLIENT_ATTR, '');
  if (notWritten(doc, win.location)) doc.documentElement.setAttribute(DRAWING_ATTR, '');
  /* a script that does not load (an error on its element, heard in the capture phase), a throw, a promise rejected;
     not an image or a face that fails to load */
  const off = (e: Event): void => {
    if (e.type === 'error' && e.target !== win && !(e.target instanceof HTMLScriptElement)) return;
    unmark(doc);
    doc.documentElement.removeAttribute(CLIENT_ATTR);
    win.removeEventListener('error', off, true);
    win.removeEventListener('unhandledrejection', off);
  };
  win.addEventListener('error', off, true);
  win.addEventListener('unhandledrejection', off);
}
