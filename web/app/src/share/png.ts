/* A share picture's stamp: what the picture was drawn from (draw.tsx `stamp`), kept in the PNG itself as a text
   chunk, so a picture and its stamp are one file. The test (share.test.ts) and the build (vite/prerender.ts) read it
   to know that a committed picture is the one the data draws; make.ts writes it. Plain node, no dependency. */

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/* the keyword of the stamp's chunk (tEXt: a keyword, a zero byte, the text, both Latin-1) */
const KEY = 'drawn-from';

type Chunk = { type: string; body: Buffer; at: number; end: number };

function chunks(png: Buffer): Chunk[] {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  const out: Chunk[] = [];
  let at = 8;
  while (at + 12 <= png.length) {
    const len = png.readUInt32BE(at);
    const end = at + 12 + len;
    out.push({ type: png.toString('latin1', at + 4, at + 8), body: png.subarray(at + 8, at + 8 + len), at, end });
    at = end;
  }
  return out;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}

const isStamp = (c: Chunk): boolean => c.type === 'tEXt' && c.body.toString('latin1').startsWith(`${KEY}\0`);

/* the picture's size, in pixels */
export function sizeOf(png: Buffer): { width: number; height: number } {
  const head = chunks(png).find((c) => c.type === 'IHDR');
  if (!head) throw new Error('a PNG with no header');
  return { width: head.body.readUInt32BE(0), height: head.body.readUInt32BE(4) };
}

/* the stamp a picture carries, or null */
export function stampOf(png: Buffer): string | null {
  const c = chunks(png).find(isStamp);
  return c ? c.body.toString('latin1').slice(KEY.length + 1) : null;
}

/* the picture with this stamp, in place of the one it carried */
export function stamped(png: Buffer, stamp: string): Buffer {
  const all = chunks(png);
  const end = all.find((c) => c.type === 'IEND');
  if (!end) throw new Error('a PNG with no end');
  const kept = all.filter((c) => !isStamp(c) && c !== end).map((c) => png.subarray(c.at, c.end));
  const text = chunk('tEXt', Buffer.from(`${KEY}\0${stamp}`, 'latin1'));
  return Buffer.concat([SIGNATURE, ...kept, text, png.subarray(end.at, end.end)]);
}
