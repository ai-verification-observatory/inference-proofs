/* The committed data, read as the build reads it, for the unit tests of Who runs it and the glossary. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type Board, board } from '../../app/board';
import type { IP } from '../../data/ip';
import { type DataName, parse } from '../../data/load';

const dir = path.resolve(__dirname, '..', '..', '..', 'data');
const read = <K extends DataName>(name: K) => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'));

export const words = read('rules');
export const ip: IP = read('ip');
export const theBoard: Board = board(ip);
