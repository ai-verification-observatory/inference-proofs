/* A read ahead: a chunk or a data file asked for before a screen needs it, so that it is in when the screen does. Its
   result is not used where it is asked, and its failure (the network, the reader leaving the page) is not the page's
   there: the read that needs it reports it. A view's chunk and a view's definition are asked again by the route that
   draws them (app/defs.ts, views/registry.ts); a data file gives the same failure to every read (data/load.ts keeps
   its promise). */
export function ahead(read: Promise<unknown> | undefined): void {
  void read?.then(undefined, () => undefined);
}
