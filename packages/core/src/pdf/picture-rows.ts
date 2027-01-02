// STORY-126 (OD-058, ADR-015): a picture made smaller, a few rows at a time, so the whole of a large one never has to be in memory as plain numbers. Shared by the web worker and the tests; Android does the same
// in Kotlin inside its isolated service (apps/mobile/modules/fhr-pdf, PictureWork.kt). Samples in, samples out, no I/O.
import { Unzlib } from 'fflate';
import { writeJpeg } from './jpeg-write.ts';
import type { Pace } from './pace.ts';

/** One picture of a PDF to be written again as a JPEG. `jpeg`: the bytes are a JPEG with nothing but what draws it. `flate`: packed rows of 8-bit samples, with the row filters of PNG when `predictor` is 10 or more. */
export interface PictureJob { kind: 'jpeg' | 'flate'; bytes: Uint8Array; predictor: number; width: number; height: number; channels: 1 | 3; toWidth: number; toHeight: number; quality: number }
/** The new JPEG and how many channels it has; null: this picture cannot be done here, and stays as it is. */
export type PictureDone = { bytes: Uint8Array; channels: 1 | 3 } | null;
/** `keepsGrey`: a grey picture comes back with one channel. */
export interface PictureCodec { keepsGrey: boolean; encode(job: PictureJob, pace: Pace): Promise<PictureDone> }
/** Takes `rows` rows of samples, `step` bytes a pixel, the first `channels` of them used. */
export type TakeRows = (samples: Uint8Array | Uint8ClampedArray, rows: number, step: number) => void;
/** Opens a JPEG and hands its rows over from the top. False: it cannot be read here. */
export type ReadJpeg = (bytes: Uint8Array, width: number, height: number, take: TakeRows) => Promise<boolean>;

const LOBES = 3;
/** For each of `to` new pixels in a line of `from` old ones: the first old pixel it looks at, and how much it takes of each (Lanczos with three lobes, made as wide as the picture is made smaller). */
function taps(from: number, to: number): { first: Int32Array; start: Int32Array; weights: Float32Array } {
  const step = from / to; const wide = LOBES * step; const first = new Int32Array(to); const start = new Int32Array(to + 1); const all: number[] = [];
  const sinc = (v: number): number => (v === 0 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v));
  for (let x = 0; x < to; x++) {
    const centre = (x + 0.5) * step; const a = Math.max(0, Math.ceil(centre - wide - 0.5)); const b = Math.min(from - 1, Math.floor(centre + wide - 0.5)); first[x] = a; start[x] = all.length; let sum = 0;
    for (let k = a; k <= b; k++) { const v = (k + 0.5 - centre) / step; const w = sinc(v) * sinc(v / LOBES); all.push(w); sum += w; }
    for (let k = start[x]!; k < all.length; k++) all[k] = all[k]! / sum;
  }
  start[to] = all.length; return { first, start, weights: Float32Array.from(all) };
}
/** Takes the rows of a picture from the top and makes it smaller. Every old pixel counts, so a thin line does not vanish, and an edge stays about as sharp as the new size can show it: a plain average of the pixels
 *  made 5 point print visibly softer (ADR-015). Only the new rows that are being filled are held, never the old picture. */
export function resizer(width: number, height: number, channels: 1 | 3, toWidth: number, toHeight: number): { take: TakeRows; done(): Uint8Array | null } {
  const out = new Uint8Array(toWidth * toHeight * channels); const same = toWidth === width && toHeight === height; const size = toWidth * channels;
  const across = same ? null : taps(width, toWidth); const down = same ? null : taps(height, toHeight); const row = new Float32Array(same ? 0 : size);
  const OPEN = 2 * LOBES + 2; const held = same ? [] : Array.from({ length: OPEN }, () => new Float32Array(size)); let y = 0; let line = 0;
  return {
    take(samples, rows, step) {
      for (let r = 0; r < rows && y < height; r++, y++) {
        const base = r * width * step;
        if (!across || !down) { const to = y * size; if (step === channels) out.set(samples.subarray(base, base + size), to); else for (let x = 0; x < width; x++) for (let c = 0; c < channels; c++) out[to + x * channels + c] = samples[base + x * step + c]!; continue; }
        for (let x = 0; x < toWidth; x++) {
          const from = across.start[x]!; const end = across.start[x + 1]!;
          for (let c = 0; c < channels; c++) { let v = 0; let at = base + across.first[x]! * step + c; for (let k = from; k < end; k++, at += step) v += samples[at]! * across.weights[k]!; row[x * channels + c] = v; }
        }
        // the new rows that this old one is part of: the first of them is done when this was its last
        for (let l = line; l < toHeight && down.first[l]! <= y; l++) {
          const sum = held[l % OPEN]!; const k = down.start[l]! + y - down.first[l]!; const w = down.weights[k]!; for (let i = 0; i < size; i++) sum[i] = sum[i]! + row[i]! * w;
          if (k === down.start[l + 1]! - 1) { const to = l * size; for (let i = 0; i < size; i++) { const v = sum[i]!; out[to + i] = v <= 0 ? 0 : v >= 255 ? 255 : v + 0.5; sum[i] = 0; } line = l + 1; }
        }
      }
    },
    done: () => (y === height && (same || line === toHeight) ? out : null),
  };
}

const ROWS = 64; // rows opened at a time
/** The rows of a picture packed with Flate, the differences between pixels undone (PDF predictors 1, 2 and 10 to 15). False: there are not enough, or a row says something unknown. */
export async function flateRows(job: PictureJob, take: TakeRows, pace: Pace): Promise<boolean> {
  const { width, height, channels: n, predictor } = job; const png = predictor >= 10; const size = width * n; const stride = size + (png ? 1 : 0);
  let above = new Uint8Array(size); const most = Math.min(ROWS, height); const held = new Uint8Array(most * stride); let have = 0; let rows = 0; let good = true;
  const plain = new Uint8Array(most * size);
  const flush = (): void => {
    const count = Math.min(Math.floor(have / stride), height - rows);
    for (let r = 0; r < count; r++) {
      const from = r * stride; const filter = png ? held[from]! : predictor === 2 ? 1 : 0; const src = from + (png ? 1 : 0); const to = r * size; const own = plain.subarray(to, to + size);
      if (filter > 4) good = false;
      for (let i = 0; i < size; i++) {
        const left = i >= n ? own[i - n]! : 0; const up = above[i]!; const corner = i >= n ? above[i - n]! : 0; let guess = 0;
        if (filter === 1) guess = left; else if (filter === 2) guess = up; else if (filter === 3) guess = (left + up) >> 1;
        else if (filter === 4) { const p = left + up - corner; const a = Math.abs(p - left); const b = Math.abs(p - up); const c = Math.abs(p - corner); guess = a <= b && a <= c ? left : b <= c ? up : corner; }
        own[i] = held[src + i]! + guess;
      }
      above = own.slice();
    }
    if (count > 0) take(plain, count, n);
    rows += count; have = 0;
  };
  // no more is opened than the picture needs: what comes after its last row is not looked at
  class Enough extends Error {}
  const z = new Unzlib((chunk) => {
    for (let o = 0; o < chunk.length;) { const k = Math.min(held.length - have, chunk.length - o); held.set(chunk.subarray(o, o + k), have); have += k; o += k; if (have === held.length) flush(); if (rows >= height) throw new Enough(); }
  });
  try { for (let o = 0; o < job.bytes.length; o += 65536) { z.push(job.bytes.subarray(o, o + 65536), o + 65536 >= job.bytes.length); await pace(); } } catch (e) { if (!(e instanceof Enough)) return false; }
  flush();
  return good && rows === height;
}

const TILE = 32; const MAX_TILE_SHIFT = 10; const MAX_MEAN_SHIFT = 5;
/** Is the new picture, opened again, the one that was meant? The average of every tile of 32 by 32 pixels, and of the whole. It catches a picture that is broken, and a browser that hands out false pixels; how sharp a
 *  picture stays is decided by the numbers of the ADR, not here. */
export function looksSame(want: Uint8Array, got: Uint8Array, width: number, height: number, channels: 1 | 3): boolean {
  let whole = 0; let tiles = 0;
  for (let ty = 0; ty < height; ty += TILE) for (let tx = 0; tx < width; tx += TILE) for (let c = 0; c < channels; c++) {
    let a = 0; let b = 0; let n = 0;
    for (let y = ty; y < Math.min(height, ty + TILE); y++) for (let x = tx; x < Math.min(width, tx + TILE); x++) { const i = (y * width + x) * channels + c; a += want[i]!; b += got[i]!; n++; }
    const shift = Math.abs(a - b) / n; if (shift > MAX_TILE_SHIFT) return false;
    whole += shift; tiles++;
  }
  return whole / tiles <= MAX_MEAN_SHIFT;
}

/** The codec in plain TypeScript: only opening a JPEG is left to the platform. */
export function codecWith(readJpeg: ReadJpeg): PictureCodec {
  return {
    keepsGrey: true,
    async encode(job, pace) {
      const { width, height, channels, toWidth, toHeight } = job;
      const a = resizer(width, height, channels, toWidth, toHeight);
      if (!(job.kind === 'jpeg' ? await readJpeg(job.bytes, width, height, a.take) : await flateRows(job, a.take, pace))) return null;
      const small = a.done(); if (!small) return null;
      const bytes = await writeJpeg(small, toWidth, toHeight, channels, job.quality, pace);
      const check = resizer(toWidth, toHeight, channels, toWidth, toHeight);
      if (!(await readJpeg(bytes, toWidth, toHeight, check.take))) return null;
      const back = check.done();
      return back && looksSame(small, back, toWidth, toHeight, channels) ? { bytes, channels } : null;
    },
  };
}
