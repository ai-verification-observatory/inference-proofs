/* Two pictures compared as a reader would see them (the suite's visual gate: playwright.config.ts says the rule). A
   PNG as Playwright writes it (8 bits a channel, RGB or RGBA, not interlaced) is read and written with node:zlib; two
   colours differ when they are further apart than a threshold on pixelmatch's perceptual scale (YIQ, 0 to 1). */
import { deflateSync, inflateSync } from 'node:zlib';

export type Picture = { width: number; height: number; rgba: Uint8Array };

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export function decode(png: Buffer): Picture {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const depth = body[8];
      const colour = body[9];
      const interlace = body[12];
      if (depth !== 8 || interlace !== 0 || (colour !== 2 && colour !== 6))
        throw new Error(`a PNG of a form Playwright does not write (depth ${depth}, colour ${colour})`);
      channels = colour === 6 ? 4 : 3;
    } else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const out = new Uint8Array(width * height * 4);
  const prev = new Uint8Array(stride);
  const line = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? (line[i - channels] ?? 0) : 0;
      const b = prev[i] ?? 0;
      const c = i >= channels ? (prev[i - channels] ?? 0) : 0;
      const x = src[i] ?? 0;
      switch (filter) {
        case 0:
          line[i] = x;
          break;
        case 1:
          line[i] = x + a;
          break;
        case 2:
          line[i] = x + b;
          break;
        case 3:
          line[i] = x + ((a + b) >> 1);
          break;
        case 4:
          line[i] = x + paeth(a, b, c);
          break;
        default:
          throw new Error(`a PNG line with filter ${filter}`);
      }
    }
    for (let p = 0; p < width; p++) {
      const o = (y * width + p) * 4;
      out[o] = line[p * channels] ?? 0;
      out[o + 1] = line[p * channels + 1] ?? 0;
      out[o + 2] = line[p * channels + 2] ?? 0;
      out[o + 3] = channels === 4 ? (line[p * channels + 3] ?? 0) : 255;
    }
    prev.set(line);
  }
  return { width, height, rgba: out };
}

/* the colour difference pixelmatch uses: YIQ, blended on white, squared and weighted; 35215 is its largest value */
const MAX_DELTA = 35215;
function delta(a: Uint8Array, i: number, b: Uint8Array, j: number): number {
  const blend = (c: number, alpha: number): number => 255 + ((c - 255) * alpha) / 255;
  const aa = a[i + 3] ?? 255;
  const ba = b[j + 3] ?? 255;
  const r1 = blend(a[i] ?? 0, aa);
  const g1 = blend(a[i + 1] ?? 0, aa);
  const b1 = blend(a[i + 2] ?? 0, aa);
  const r2 = blend(b[j] ?? 0, ba);
  const g2 = blend(b[j + 1] ?? 0, ba);
  const b2 = blend(b[j + 2] ?? 0, ba);
  const y = (r1 - r2) * 0.29889531 + (g1 - g2) * 0.58662247 + (b1 - b2) * 0.11448223;
  const ii = (r1 - r2) * 0.59597799 - (g1 - g2) * 0.2741761 - (b1 - b2) * 0.32180189;
  const q = (r1 - r2) * 0.21147017 - (g1 - g2) * 0.52261711 + (b1 - b2) * 0.31114694;
  return 0.5053 * y * y + 0.299 * ii * ii + 0.1957 * q * q;
}

export type Difference = { sameSize: boolean; pixels: number; ratio: number };

/* the pixels whose colours differ by more than `threshold` (0 to 1); pictures of two sizes differ wholly */
export function difference(a: Buffer, b: Buffer, threshold: number): Difference {
  const pa = decode(a);
  const pb = decode(b);
  if (pa.width !== pb.width || pa.height !== pb.height) return { sameSize: false, pixels: Infinity, ratio: 1 };
  const limit = MAX_DELTA * threshold * threshold;
  let pixels = 0;
  for (let i = 0; i < pa.rgba.length; i += 4) if (delta(pa.rgba, i, pb.rgba, i) > limit) pixels++;
  return { sameSize: true, pixels, ratio: pixels / (pa.width * pa.height) };
}

/* What a reader would see move at hydration: more than a few pixels whose colour changed by more than 0.4 on that
   scale. A glyph, a rule or a card's edge that moves by a whole px changes the pixels along it by 0.6 to 1 against its
   ground; what no one sees changes them by less: a glyph rasterized a level apart by 0.05, a card's edge whose
   sub-pixel coverage is drawn again on another layer by 0.26 at most (Chrome, Learn's card at 1024 by 649). */
export const STILL = { threshold: 0.4, pixels: 16 } as const;

/* two pictures a reader would not tell apart at hydration, or what sets them apart */
export function moved(a: Buffer, b: Buffer): string | null {
  const d = difference(a, b, STILL.threshold);
  if (!d.sameSize) return 'pictures of two sizes';
  return d.pixels > STILL.pixels ? `${d.pixels} pixels apart (${(d.ratio * 100).toFixed(3)}%)` : null;
}

/* ---------- the visual gate: a picture looks as its reference ----------
   A pixel is out of place when no pixel within REACH px of it in the other picture has its colour (within THRESHOLD),
   both ways: what moved by a px or less (a block a browser snaps to the pixel row above, a glyph rasterized a level
   apart) is in place; what moved further, changed colour, came or went is not. A picture looks as its reference
   while at most a share SHARE of its pixels (never fewer than PIXELS) are out of place: glyphs rasterized a level
   apart leave up to 39 at 1440 by 900 (Chrome), figures Firefox sets a thousandth larger than the table (the faces'
   one table is Chrome's) 175 at 1024 by 768 (0.022%); a label of a card painted out leaves 377, a block of text moved
   by 2 px thousands. */
export const LOOK = { threshold: 0.2, reach: 1, share: 0.0003, pixels: 64 } as const;
/* the pixels a picture of `n` pixels may have out of place */
export const allowed = (n: number): number => Math.max(LOOK.pixels, Math.floor(LOOK.share * n));

/* the pixels of `a` with no pixel of their colour within `reach` px in `b` */
function outOf(a: Picture, b: Picture, limit: number, reach: number, out: Uint8Array): void {
  const { width: w, height: h } = a;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (delta(a.rgba, i, b.rgba, i) <= limit) continue;
      let found = false;
      for (let dy = -reach; dy <= reach && !found; dy++)
        for (let dx = -reach; dx <= reach && !found; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy < 0 || yy >= h || xx < 0 || xx >= w) continue;
          if (delta(a.rgba, i, b.rgba, (yy * w + xx) * 4) <= limit) found = true;
        }
      if (!found) out[y * w + x] = 1;
    }
}
export type Look = { sameSize: boolean; pixels: number; allowed: number; diff: Buffer | null };
/* how far a picture is from its reference, with a picture of what is out of place (red on the reference, faded) */
export function look(reference: Buffer, actual: Buffer): Look {
  const a = decode(reference);
  const b = decode(actual);
  if (a.width !== b.width || a.height !== b.height)
    return { sameSize: false, pixels: Infinity, allowed: 0, diff: null };
  const most = allowed(a.width * a.height);
  const limit = MAX_DELTA * LOOK.threshold * LOOK.threshold;
  const out = new Uint8Array(a.width * a.height);
  outOf(a, b, limit, LOOK.reach, out);
  outOf(b, a, limit, LOOK.reach, out);
  let pixels = 0;
  for (const o of out) pixels += o;
  if (!pixels) return { sameSize: true, pixels, allowed: most, diff: null };
  const rgba = new Uint8Array(a.rgba.length);
  for (let p = 0; p < out.length; p++) {
    const i = p * 4;
    const grey = 255 - ((255 - (a.rgba[i + 1] ?? 0)) >> 2);
    rgba[i] = out[p] ? 255 : grey;
    rgba[i + 1] = out[p] ? 0 : grey;
    rgba[i + 2] = out[p] ? 0 : grey;
    rgba[i + 3] = 255;
  }
  return { sameSize: true, pixels, allowed: most, diff: encode({ width: a.width, height: a.height, rgba }) };
}

/* a picture as a PNG (RGBA, no filter) */
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, body: Uint8Array): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}
export function encode(p: Picture): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(p.width, 0);
  ihdr.writeUInt32BE(p.height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((p.width * 4 + 1) * p.height);
  for (let y = 0; y < p.height; y++)
    raw.set(p.rgba.subarray(y * p.width * 4, (y + 1) * p.width * 4), y * (p.width * 4 + 1) + 1);
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
  ]);
}
