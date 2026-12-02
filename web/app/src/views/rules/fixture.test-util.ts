/* The fixture data (app/fixture/: the data the hand-written app was checked on), read as the build reads it, for the
   rules' unit tests. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type Board, board } from '../../app/board';
import type { IP } from '../../data/ip';
import { type DataName, parse } from '../../data/load';

const dir = path.resolve(__dirname, '..', '..', '..', 'fixture');
const read = <K extends DataName>(name: K) => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'));

export const words = read('rules');
export const view = read('view');
export const ip: IP = read('ip');
export const theBoard: Board = board(ip);

/* the board with `n` more provers on the first model (copies of its first, under other ids) */
export function crowded(n: number): Board {
  const [r0, ...rest] = ip.rungs;
  if (!r0) throw new Error('no model on the board');
  const first = r0.systems[0];
  if (!first) throw new Error('no prover on the first model');
  const more = Array.from({ length: n }, (_, i) => ({ ...first, id: `${first.id}-${i}`, name: `${first.name} ${i}` }));
  return board({ ...ip, rungs: [{ ...r0, systems: [...r0.systems, ...more] }, ...rest] });
}
