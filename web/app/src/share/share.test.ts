/* The share pictures committed under public/og/p/ are the ones the data draws: one a prover, each carrying the stamp
   of its document as it is drawn now (draw.tsx), at the size the pages say. A picture that fails here is painted
   again by `npm run cards:og` (make.ts). */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FOLDER, pictures, SIZE } from './draw';
import { sizeOf, stamped, stampOf } from './png';

const app = path.resolve(__dirname, '..', '..');
const list = pictures(path.join(app, 'data'));
const AGAIN = 'paint it again: npm run cards:og';

describe('the share pictures of the provers’ pages', () => {
  it('one a prover of the board, and no other', () => {
    expect(list.length).toBeGreaterThan(0);
    const files = readdirSync(path.join(app, 'public', FOLDER)).map((f) => `${FOLDER}/${f}`);
    expect(files.sort(), AGAIN).toEqual(list.map((p) => p.file).sort());
  });
  for (const p of list) {
    const file = path.join(app, 'public', p.file);
    it(`${p.file} is drawn from the data as it is`, () => {
      expect(existsSync(file), `${p.file} is missing, ${AGAIN}`).toBe(true);
      const png = readFileSync(file);
      expect(sizeOf(png)).toEqual({ width: SIZE.width * SIZE.scale, height: SIZE.height * SIZE.scale });
      expect(stampOf(png), `${p.file} was painted from other words, figures or styles, ${AGAIN}`).toBe(p.stamp);
    });
    it(`${p.file} is said in words a share card reads whole`, () => {
      /* X reads 420 characters of an image's description */
      expect(p.alt.length).toBeLessThanOrEqual(420);
      expect(p.alt).not.toMatch(/undefined|null|NaN/);
    });
  }
  it('a picture is drawn the same every time, and another prover’s is another', () => {
    const again = pictures(path.join(app, 'data'));
    expect(again.map((p) => p.stamp)).toEqual(list.map((p) => p.stamp));
    expect(new Set(list.map((p) => p.stamp)).size).toBe(list.length);
  });
  it('carries no script and no style of the site: its one sheet, the faces, the markup', () => {
    for (const p of list) {
      expect(p.html).not.toMatch(/<script/);
      expect(p.html.match(/<link /g)).toHaveLength(1);
    }
  });
});

describe('the colours the picture shares with the site', () => {
  const read = (f: string): string => readFileSync(path.join(app, 'src', 'styles', f), 'utf8');
  const sheet = readFileSync(path.join(__dirname, 'share.css'), 'utf8');
  const own = (name: string): string | undefined => new RegExp(`--${name}: (#[0-9a-f]+);`).exec(sheet)?.[1];
  it('are the theme’s', () => {
    const theme = read('app.css');
    for (const name of ['night', 'white', 'soft', 'blue', 'green', 'amber', 'red', 'stock']) {
      const at = new RegExp(`--color-${name}: (#[0-9a-f]+);`).exec(theme)?.[1];
      expect(at, name).toBeDefined();
      expect(own(name), name).toBe(at);
    }
  });
  it('are the card’s', () => {
    const card = read('card.css');
    for (const name of ['ink', 'side', 'side2']) {
      const at = new RegExp(`--${name}: (#[0-9a-f]+);`).exec(card)?.[1];
      expect(at, name).toBeDefined();
      expect(own(name), name).toBe(at);
    }
  });
});

describe('a picture’s stamp', () => {
  /* the smallest PNG there is: a header and an end */
  const bare = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('0000000d49484452000000030000000208020000001216f14d', 'hex'),
    Buffer.from('0000000049454e44ae426082', 'hex'),
  ]);
  it('is none on a picture that carries none', () => {
    expect(stampOf(bare)).toBeNull();
    expect(sizeOf(bare)).toEqual({ width: 3, height: 2 });
  });
  it('is read back as written, and written in place of the one before', () => {
    const one = stamped(bare, 'sha256:aa');
    expect(stampOf(one)).toBe('sha256:aa');
    const two = stamped(one, 'sha256:bb');
    expect(stampOf(two)).toBe('sha256:bb');
    expect(two.length).toBe(one.length);
    expect(sizeOf(two)).toEqual({ width: 3, height: 2 });
    /* the end is still the last chunk */
    expect(two.subarray(-12).equals(bare.subarray(-12))).toBe(true);
  });
  it('is not read from a file that is not a PNG', () => {
    expect(() => stampOf(Buffer.from('<svg/>'))).toThrow(/not a PNG/);
  });
});
