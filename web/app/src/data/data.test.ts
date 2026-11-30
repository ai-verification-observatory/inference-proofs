/* The committed data (web/app/data/) against the schemas: what a preview deployment serves is what the app reads. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAMES, parse } from './load';

const dir = path.resolve(__dirname, '..', '..', 'data');

describe('the committed data', () => {
  for (const name of NAMES) {
    it(`data/${name}.json fits its schema`, () => {
      expect(() => parse(name, readFileSync(path.join(dir, `${name}.json`), 'utf8'))).not.toThrow();
    });
  }
});
