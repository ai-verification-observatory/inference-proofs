/* The app on the server, for the prerender only (build/prerender.ts): the data read from the build's folder, every
   address listed, each drawn to a string. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';
import { createAppRouter } from './app/router';
import { type DataName, held, parse, type Source } from './data/load';

export { varsCss } from './lib/vars';

const base = import.meta.env.BASE_URL;
export const LOST = '/404';

export function loadData(dir: string): Source {
  const read = <K extends DataName>(name: K) => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  return held({
    ip: read('ip'),
    view: read('view'),
    prover: read('prover'),
    learn: read('learn'),
    rules: read('rules'),
    note: read('note'),
  });
}

function isSource(x: unknown): x is Source {
  return typeof x === 'object' && x !== null && 'get' in x;
}

export function addresses(_data: unknown): string[] {
  return [
    '/',
    '/axes/size/proving',
    '/p/flashprove',
    '/p/flashprove/cost',
    '/learn',
    '/rules',
    '/about',
    '/glossary',
    '/autoresearch',
  ];
}

export async function render(
  address: string,
  data: unknown,
): Promise<{ html: string; title: string; description: string }> {
  if (!isSource(data)) throw new Error('render needs the data loadData read');
  const history = createMemoryHistory({ initialEntries: [`${base}${address.replace(/^\//, '')}`] });
  const router = createAppRouter({ history, source: data, isServer: true, base });
  await router.load();
  const html = renderToString(<RouterProvider router={router} />);
  const leaf = router.state.matches[router.state.matches.length - 1];
  const loaded: unknown = leaf?.loaderData;
  const meta = loaded && typeof loaded === 'object' && 'meta' in loaded ? loaded.meta : null;
  const title = meta && typeof meta === 'object' && 'title' in meta && typeof meta.title === 'string' ? meta.title : '';
  const description =
    meta && typeof meta === 'object' && 'description' in meta && typeof meta.description === 'string'
      ? meta.description
      : '';
  const at = router.state.location.pathname + router.state.location.searchStr;
  if (at !== address) throw new Error(`${address} is written ${at} by the app`);
  return { html, title: `${title ? `${title}, ` : ''}Inference Proofs`, description };
}
