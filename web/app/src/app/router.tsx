/* The routes of the app. Every state a visitor can link to or go Back to is in the address: a path under the base and
   its query. One route per shape of address, its params typed (optional segments `{-$x}`), its query checked by a zod
   schema; each names the view of the old app that draws it (staticData.view), so that a change of address inside one
   view updates it and a change to another mounts that one (frame/Stage.tsx).

   Each loader reads the data its view draws from (once: data/load.ts keeps every file it read), writes the address the
   view reads (an unknown section, step, prover... is dropped: a redirect that replaces the entry), and returns the
   view's Meta (title, description, place, way back) beside its data. */
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  type RouterHistory,
  redirect,
} from '@tanstack/react-router';
import { z } from 'zod/mini';
import type { Source } from '../data/load';
import { Frame } from '../frame/Frame';
import * as proversDef from '../views/provers/def';
import { preload } from '../views/registry';
import { canonical } from './addr';
import { board } from './board';
import type { Meta } from './views';

export type RouterContext = { source: Source };

/* a view's definition, read by its route when asked for (its own chunk), and held once read: a later move to the view
   does not wait for a task of its own (an import() resolves in a later task even when its module is in). A read that
   fails is not held: the next one asks again. */
function held<T>(load: () => Promise<T>): () => T | Promise<T> {
  let value: T | null = null;
  let loading: Promise<T> | null = null;
  return () => {
    if (value) return value;
    loading ??= load().then(
      (m) => {
        value = m;
        return m;
      },
      (e: unknown) => {
        loading = null;
        throw e;
      },
    );
    return loading;
  };
}
const defs = {
  prover: held(() => import('../views/prover/def')),
  learn: held(() => import('../views/learn/def')),
  rules: held(() => import('../views/rules/def')),
};
/* the definitions read ahead, once the first page is drawn. A read ahead that fails (the reader leaves the page and
   the request is cut) is not an error of the page: the route reads the definition again when it is asked for. */
export const preloadDefs = (): void => {
  for (const read of [defs.prover, defs.learn, defs.rules]) Promise.resolve(read()).catch(() => undefined);
};

/* the query as the address writes it: every value a string, nothing parsed as JSON */
function parseSearch(s: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(s.startsWith('?') ? s.slice(1) : s));
}
function stringifySearch(o: Record<string, unknown>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (typeof v === 'string' && v !== '') q.set(k, v);
  const t = q.toString();
  return t ? `?${t}` : '';
}
const str = z.optional(z.string());
const HomeSearch = z.object({ order: str, open: str });
const BackSearch = z.object({ back: str });
const NotRunSearch = z.object({ s: str });
const LearnSearch = z.object({ prover: str, side: str, open: str, from: str });
const RulesSearch = z.object({ term: str, at: str });

/* the address the visitor asked for, as a path with its query (lower case or not, as typed) */
type Loc = { pathname: string; searchStr: string };
const shown = (l: Loc): string => l.pathname + l.searchStr;

/* the address a view reads differs from the one shown: replace it (the history keeps one entry) */
function written(shown: string, want: string | null): void {
  if (want != null && want !== shown) throw redirect({ href: want, replace: true });
}

export const rootRoute = createRootRouteWithContext<RouterContext>()({
  /* the path is written in lower case (/P/FlashProve is /p/flashprove); the query keeps its own */
  beforeLoad: ({ location }: { location: Loc }) => {
    if (location.pathname !== location.pathname.toLowerCase()) {
      throw redirect({ href: canonical(location.pathname + location.searchStr), replace: true });
    }
  },
  loader: async ({ context }) => {
    const [ip, view, note] = await Promise.all([
      context.source.get('ip'),
      context.source.get('view'),
      context.source.get('note'),
    ]);
    return { board: board(ip), view, note };
  },
  component: Frame,
});

const shared = async (context: RouterContext) => {
  const [ip, view, note] = await Promise.all([
    context.source.get('ip'),
    context.source.get('view'),
    context.source.get('note'),
  ]);
  return { board: board(ip), view, note };
};

/* ---------------- Provers ---------------- */
const home = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  staticData: { view: 'provers' },
  beforeLoad: () => preload('provers'),
  validateSearch: (s: Record<string, unknown>): z.infer<typeof HomeSearch> => HomeSearch.parse(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ context, deps: { search }, location }) => {
    const d = await shared(context);
    const p = proversDef.homeParams(d.board, search);
    written(shown(location), proversDef.homeCanon(p));
    return { meta: proversDef.homeMeta(p), p };
  },
});

const axes = createRoute({
  getParentRoute: () => rootRoute,
  path: '/axes/{-$x}/{-$y}',
  staticData: { view: 'provers-axes' },
  beforeLoad: () => preload('provers-axes'),
  loader: async ({ context, params, location }) => {
    await shared(context);
    const p = proversDef.axesParams(params.x, params.y);
    written(shown(location), proversDef.axesCanon(p));
    return { meta: proversDef.axesMeta(p), p };
  },
});

const side = createRoute({
  getParentRoute: () => rootRoute,
  path: '/side/{-$a}/{-$b}',
  staticData: { view: 'provers-side' },
  beforeLoad: () => preload('provers-side'),
  validateSearch: (s: Record<string, unknown>): z.infer<typeof BackSearch> => BackSearch.parse(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ context, params, deps: { search }, location }) => {
    const d = await shared(context);
    const p = proversDef.sideParams(d.board, params.a, params.b, search.back);
    written(shown(location), proversDef.sideCanon(p));
    return { meta: proversDef.sideMeta(d.board, p), p };
  },
});

const notRun = createRoute({
  getParentRoute: () => rootRoute,
  path: '/not-run/{-$reason}',
  staticData: { view: 'provers-not-run' },
  beforeLoad: () => preload('provers-not-run'),
  validateSearch: (s: Record<string, unknown>): z.infer<typeof NotRunSearch> => NotRunSearch.parse(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ context, params, deps: { search }, location }) => {
    const d = await shared(context);
    const p = proversDef.notRunParams(d.board, params.reason, search.s);
    written(shown(location), proversDef.notRunCanon(p));
    return { meta: proversDef.notRunMeta(d.board, p), p };
  },
});

const model = createRoute({
  getParentRoute: () => rootRoute,
  path: '/m/{-$id}',
  staticData: { view: 'provers-model' },
  beforeLoad: () => preload('provers-model'),
  loader: async ({ context, params }) => {
    const d = await shared(context);
    const p = { id: params.id ?? '' };
    return { meta: proversDef.modelMeta(d.board, p), p };
  },
});

/* ---------------- a prover's page ---------------- */
const prover = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/{-$id}/{-$section}/{-$item}',
  staticData: { view: 'prover' },
  beforeLoad: () => preload('prover'),
  validateSearch: (s: Record<string, unknown>): z.infer<typeof BackSearch> => BackSearch.parse(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ context, params, deps: { search }, location }) => {
    const [d, words, proverDef] = await Promise.all([shared(context), context.source.get('prover'), defs.prover()]);
    const p = proverDef.params(d.board, params, search);
    written(shown(location), proverDef.canon(d.board, p));
    return { meta: proverDef.meta(d.board, p), p, words };
  },
});

/* ---------------- Learn ---------------- */
const learn = createRoute({
  getParentRoute: () => rootRoute,
  /* more parts of the path are dropped (match of learn.js reads two) */
  path: '/learn/{-$a}/{-$b}/$',
  staticData: { view: 'learn' },
  beforeLoad: () => preload('learn'),
  validateSearch: (s: Record<string, unknown>): z.infer<typeof LearnSearch> => LearnSearch.parse(s),
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ context, params, deps: { search }, location }) => {
    /* the rules: the line on figures by side that a step quotes (learn.js notBySide) */
    const [d, words, proverWords, rules, learnDef] = await Promise.all([
      shared(context),
      context.source.get('learn'),
      context.source.get('prover'),
      context.source.get('rules'),
      defs.learn(),
    ]);
    const p = learnDef.params(d, params, search);
    written(shown(location), learnDef.canon(d, p, search));
    return { meta: learnDef.meta(d, p, search), p, search, words, proverWords, rules };
  },
});

/* ---------------- Rules, Who runs it, the glossary ---------------- */
const rulesLoader = async (
  context: RouterContext,
  path: ReadonlyArray<string | undefined>,
  search: { term?: string | undefined; at?: string | undefined },
  shown: string,
) => {
  const [d, words, rulesDef] = await Promise.all([shared(context), context.source.get('rules'), defs.rules()]);
  const p = rulesDef.params(d, words, path, search);
  if (!p) return { meta: lostMeta(shown), p: null, words, lost: true };
  written(shown, rulesDef.canon(d, words, p));
  return { meta: rulesDef.meta(d, words, p), p, words };
};
const rulesSearch = (s: Record<string, unknown>): z.infer<typeof RulesSearch> => RulesSearch.parse(s);
const rules = createRoute({
  getParentRoute: () => rootRoute,
  /* more parts of the path are dropped (read() of rules.js takes three) */
  path: '/rules/{-$a}/{-$b}/$',
  staticData: { view: 'rules' },
  beforeLoad: () => preload('rules'),
  validateSearch: rulesSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, params, deps: { search }, location }) =>
    rulesLoader(context, ['rules', params.a, params.b], search, shown(location)),
});
const about = createRoute({
  getParentRoute: () => rootRoute,
  path: '/about/{-$a}/$',
  staticData: { view: 'rules' },
  beforeLoad: () => preload('rules'),
  validateSearch: rulesSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, params, deps: { search }, location }) =>
    rulesLoader(context, ['about', params.a], search, shown(location)),
});
const glossary = createRoute({
  getParentRoute: () => rootRoute,
  path: '/glossary/{-$a}/$',
  staticData: { view: 'rules' },
  beforeLoad: () => preload('rules'),
  validateSearch: rulesSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, params, deps: { search }, location }) =>
    rulesLoader(context, ['glossary', params.a], search, shown(location)),
});
const autoresearch = createRoute({
  getParentRoute: () => rootRoute,
  /* more parts of the path are dropped (canon of rules.js: #/autoresearch/x is #/autoresearch) */
  path: '/autoresearch/$',
  staticData: { view: 'autoresearch' },
  beforeLoad: () => preload('autoresearch'),
  loader: async ({ context, location }) => {
    const [, words, rulesDef] = await Promise.all([shared(context), context.source.get('rules'), defs.rules()]);
    written(shown(location), '/autoresearch');
    return { meta: rulesDef.autoresearchMeta(words), words };
  },
});

/* ---------------- an address nothing answers ---------------- */
function lostMeta(address: string): Meta {
  void address;
  return { title: 'Nothing here', description: '', place: null, up: '/' };
}
const lost = createRoute({
  getParentRoute: () => rootRoute,
  path: '$',
  staticData: { view: 'lost' },
  beforeLoad: () => preload('lost'),
  loader: async ({ context, location }) => {
    await shared(context);
    return { meta: lostMeta(shown(location)), address: location.href };
  },
});

export const routeTree = rootRoute.addChildren([
  home,
  axes,
  side,
  notRun,
  model,
  prover,
  learn,
  rules,
  about,
  glossary,
  autoresearch,
  lost,
]);

export function createAppRouter(o: { history: RouterHistory; source: Source; isServer: boolean; base: string }) {
  return createRouter({
    routeTree,
    history: o.history,
    context: { source: o.source },
    basepath: o.base,
    isServer: o.isServer,
    parseSearch,
    stringifySearch,
    defaultPreload: false,
    /* the frame keeps and puts back the scroll position (app/nav.ts): the router never moves it */
    scrollRestoration: () => false,
    trailingSlash: 'never',
  });
}
export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
