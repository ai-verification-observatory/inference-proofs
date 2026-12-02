/* The committed data, read as the build reads it, and the source of Who runs it, the glossary and Autoresearch drawn
   from it, for their unit tests. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type Board, board } from '../../app/board';
import type { IP } from '../../data/ip';
import { type DataName, parse } from '../../data/load';
import type { View } from '../../data/view';
import { type Source, source } from './source';

const dir = path.resolve(__dirname, '..', '..', '..', 'data');
const read = <K extends DataName>(name: K) => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'));

export const ip: IP = read('ip');
export const theBoard: Board = board(ip);
export const view: View = read('view');
export const words: Source = source(view, theBoard);
