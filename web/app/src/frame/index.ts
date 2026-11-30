/* What the finder knows (core.js `own`): every prover (on its model), every model, every system not run, the places.
   The views add their own entries (each def's finder()), gathered once the finder first opens. */
import { href, model, notRun, prover } from '../app/addr';
import type { Board } from '../app/board';
import type { FinderEntry } from '../app/views';
import { params } from '../lib/format';

const cache = new WeakMap<Board, FinderEntry[]>();

export function ownEntries(b: Board): FinderEntry[] {
  const was = cache.get(b);
  if (was) return was;
  const out: FinderEntry[] = [];
  for (const s of b.systems)
    out.push({
      label: s.name,
      kind: 'prover',
      href: prover(s.id),
      sub: `on ${s.rungRef.model}`,
      keys: s.rungRef.model,
      card: { kind: 'prover', id: s.id },
    });
  for (const r of b.rungs)
    out.push({
      label: r.model,
      kind: 'model',
      href: model(r.id),
      sub: `${params(r.parameters_total)} parameters`,
      keys: `${r.publisher} ${r.id}`,
      card: { kind: 'model', id: r.id },
    });
  for (const n of b.notRun)
    out.push({ label: n.name, kind: 'not run', href: notRun(n.reason), sub: n.reason, keys: `not run ${n.reason}` });
  const places: ReadonlyArray<readonly [string, string, string?]> = [
    ['Provers', ''],
    ['Learn', 'learn'],
    ['Rules', 'rules'],
    ['Who runs it', 'about', 'about who contact contest correction ties mandate run by built by partners'],
    ['Glossary', 'glossary'],
    ['Autoresearch', 'autoresearch'],
    ['Systems not run', 'not-run'],
  ];
  for (const [label, path, keys] of places)
    out.push({ label, kind: 'place', href: href(path), ...(keys ? { keys } : {}) });
  cache.set(b, out);
  return out;
}
