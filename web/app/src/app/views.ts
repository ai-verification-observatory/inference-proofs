/* What the frame knows of a view, whatever draws it. A route's loader returns its view's `Meta` beside the data the view
   draws from; the frame reads the leaf route's (frame/Frame.tsx) to light the bar, title the page, and know the way
   back. The old app's App.view(name, {place, title, up, canon, finder}) is this, split between the route table
   (app/router.tsx) and each view's def module. */

/* the one thing of the bar that is lit: a place, Who runs it ('about', no place lit), or nothing */
export type Place = 'provers' | 'learn' | 'rules' | 'about' | null;

/* the views of the old app; a change of address inside one view updates it, a change to another mounts that one */
export type ViewName =
  | 'provers'
  | 'provers-axes'
  | 'provers-side'
  | 'provers-not-run'
  | 'provers-model'
  | 'prover'
  | 'learn'
  | 'rules'
  | 'autoresearch'
  | 'lost';

export type Meta = {
  /* document.title is `${title}, Inference Proofs`, or the site's name alone when it is '' */
  title: string;
  /* the page's description (prerendered <meta name="description">), a sentence of the data */
  description: string;
  place: Place;
  /* where Esc and the way back lead, or null for the home's own */
  up: string | null;
};

/* an entry of the finder: a view's finder() gives a list of them */
export type FinderEntry = {
  label: string;
  /* the group it is listed under: 'prover' | 'prover page' | 'model' | 'check' | 'criterion' | 'rule' | 'learn' | 'term'
     | 'not run' | 'place', or a view's own */
  kind: string;
  href: string;
  sub?: string;
  keys?: string;
  card?: { kind: 'prover' | 'model'; id: string };
};

declare module '@tanstack/router-core' {
  interface StaticDataRouteOption {
    view?: ViewName;
  }
}
