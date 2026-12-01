/* The app on the server, for the prerender only (vite/prerender.ts): the data read from the build's folder, every
   address listed, each drawn to a string. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';
import { board } from './app/board';
import { createAppRouter } from './app/router';
import { words } from './app/words';
import { Card, CardWorld, type Item, world } from './card';
import { type DataName, held, parse, type Source } from './data/load';
import { widened } from './lib/measure';
import * as learnDef from './views/learn/def';
import * as proverDef from './views/prover/def';
import * as proversDef from './views/provers/def';
import * as rulesDef from './views/rules/def';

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

/* every address of the app, as the views write them; the prerender writes each as its own page */
export async function addresses(data: unknown): Promise<string[]> {
  if (!isSource(data)) throw new Error('addresses needs the data loadData read');
  const [ip, view, note, rules] = await Promise.all([
    data.get('ip'),
    data.get('view'),
    data.get('note'),
    data.get('rules'),
  ]);
  const d = { board: board(ip), view, note };
  return [
    ...proversDef.addresses(d.board),
    ...proverDef.addresses(d.board),
    ...learnDef.addresses(d),
    ...rulesDef.addresses(d, rules),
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

/* Every card of the board at every size and side, drawn as it is and drawn with the type set a little wider
   (lib/measure.ts widened): the cards whose words or line breaks would change where an engine's canvas sets the faces
   wider than the table. A page carries one choice for every engine: the prerender stops on any. The markup is compared
   without its classes (a fitted size is a class of vars.css). */
export async function unstable(data: unknown): Promise<string[]> {
  if (!isSource(data)) throw new Error('unstable needs the data loadData read');
  const [ip, view, note] = await Promise.all([data.get('ip'), data.get('view'), data.get('note')]);
  const b = board(ip);
  const items: Item[] = [
    ...b.systems.map((d): Item => ({ kind: 'prover', data: d })),
    ...b.rungs.map((d): Item => ({ kind: 'model', data: d })),
    ...b.notRun.map((d): Item => ({ kind: 'notrun', data: d })),
    { kind: 'pile', data: { count: b.notRun.length, label: 'systems not run' } },
  ];
  const draw = (): string[] => {
    const w = world({ ip: b.ip, view, note, words });
    return items.flatMap((it) =>
      (['hand', 'table', 'mini', 'plate'] as const).flatMap((size) =>
        (['front', 'back'] as const).map((side) =>
          renderToString(
            <CardWorld value={w}>
              <Card {...it} size={size} side={side} />
            </CardWorld>,
          ).replace(/ class="[^"]*"/g, ''),
        ),
      ),
    );
  };
  const at = draw();
  const wide = widened(draw);
  const names = items.flatMap((it) =>
    (['hand', 'table', 'mini', 'plate'] as const).flatMap((size) =>
      (['front', 'back'] as const).map(
        (side) => `${it.kind === 'pile' ? 'pile' : `${it.kind} ${it.data.id}`} ${size} ${side}`,
      ),
    ),
  );
  return names.filter((_, k) => at[k] !== wide[k]);
}
