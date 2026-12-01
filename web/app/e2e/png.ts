/* Two pictures compared as a reader would see them, for the tests that take their own screenshots (hydration):
   Playwright's toHaveScreenshot compares against a stored reference only. A PNG as Playwright writes it (8 bits a
   channel, RGB or RGBA, not interlaced) is read with node:zlib; two pixels differ when their colours are further apart
   than THRESHOLD on pixelmatch's perceptual scale (YIQ, 0 to 1), the measure toHaveScreenshot uses with the same
   threshold (playwright.config.ts). */
import { inflateSync } from 'node:zlib';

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
function delta(a: Uint8Array, b: Uint8Array, i: number): number {
  const blend = (c: number, alpha: number): number => 255 + ((c - 255) * alpha) / 255;
  const aa = a[i + 3] ?? 255;
  const ba = b[i + 3] ?? 255;
  const r1 = blend(a[i] ?? 0, aa);
  const g1 = blend(a[i + 1] ?? 0, aa);
  const b1 = blend(a[i + 2] ?? 0, aa);
  const r2 = blend(b[i] ?? 0, ba);
  const g2 = blend(b[i + 1] ?? 0, ba);
  const b2 = blend(b[i + 2] ?? 0, ba);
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
  for (let i = 0; i < pa.rgba.length; i += 4) if (delta(pa.rgba, pb.rgba, i) > limit) pixels++;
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
