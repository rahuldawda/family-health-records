// STORY-126 (OD-058, ADR-015): writes a baseline JPEG (ITU-T T.81) from grey or RGB samples, in plain TypeScript, so the web app gets the same picture in every browser, a grey picture stays grey (its colour space in
// the PDF stays true), and the tests in Node run the code that people use. Quantisation and Huffman tables are those of annex K, scaled as libjpeg does, so "quality 75" means what it means elsewhere. Colour is kept at
// half resolution (4:2:0), as Android's own encoder does. Samples in, bytes out, no I/O.
import type { Pace } from './pace.ts';

const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const CHROMA = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...new Array<number>(32).fill(99)];
/** The Huffman tables of annex K.3: how many codes of each length, then the symbols. The AC symbols are (run of zeros, size) pairs in order of frequency. */
const DC_LUMA = { counts: [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], symbols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const DC_CHROMA = { counts: [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], symbols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const hexes = (s: string): number[] => s.match(/../g)!.map((h) => parseInt(h, 16));
const AC_LUMA = { counts: [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], symbols: hexes(
  '0102030004110512213141061351610722711432' + '8191a1082342b1c11552d1f02433627282090a16' + '1718191a25262728292a3435363738393a434445' + '464748494a535455565758595a63646566676869' + '6a737475767778797a838485868788898a929394'
  + '95969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6' + 'b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8' + 'd9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8' + 'f9fa') };
const AC_CHROMA = { counts: [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119], symbols: hexes(
  '0001020311040521310612415107617113223281' + '08144291a1b1c109233352f0156272d10a162434' + 'e125f11718191a262728292a35363738393a4344' + '45464748494a535455565758595a636465666768' + '696a737475767778797a82838485868788898a92'
  + '939495969798999aa2a3a4a5a6a7a8a9aab2b3b4' + 'b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6' + 'd7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8' + 'f9fa') };
interface Table { counts: number[]; symbols: number[] }
/** Code and length of each symbol, as `length << 16 | code`. */
function codesOf(t: Table): Uint32Array {
  const out = new Uint32Array(256); let code = 0; let k = 0;
  t.counts.forEach((n, i) => { for (let j = 0; j < n; j++) out[t.symbols[k++]!] = ((i + 1) << 16) | code++; code <<= 1; });
  return out;
}
const scaled = (table: number[], quality: number): number[] => { const s = quality < 50 ? 5000 / quality : 200 - 2 * quality; return table.map((v) => Math.min(255, Math.max(1, Math.floor((v * s + 50) / 100)))); };
const AAN = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.541196100, 0.275899379];

/** The forward cosine transform of one 8x8 block in place (Arai, Agui and Nakajima), scaled; the scale is in the divisors. */
function transform(d: Float32Array): void {
  for (let pass = 0; pass < 2; pass++) {
    const s = pass === 0 ? 1 : 8; const next = pass === 0 ? 8 : 1;
    for (let k = 0, p = 0; k < 8; k++, p += next) {
      const a0 = d[p]! + d[p + 7 * s]!; const a7 = d[p]! - d[p + 7 * s]!; const a1 = d[p + s]! + d[p + 6 * s]!; const a6 = d[p + s]! - d[p + 6 * s]!;
      const a2 = d[p + 2 * s]! + d[p + 5 * s]!; const a5 = d[p + 2 * s]! - d[p + 5 * s]!; const a3 = d[p + 3 * s]! + d[p + 4 * s]!; const a4 = d[p + 3 * s]! - d[p + 4 * s]!;
      const b0 = a0 + a3; const b3 = a0 - a3; const b1 = a1 + a2; const b2 = a1 - a2;
      d[p] = b0 + b1; d[p + 4 * s] = b0 - b1;
      const z1 = (b2 + b3) * 0.707106781; d[p + 2 * s] = b3 + z1; d[p + 6 * s] = b3 - z1;
      const c0 = a4 + a5; const c1 = a5 + a6; const c2 = a6 + a7; const z5 = (c0 - c2) * 0.382683433;
      const z2 = 0.541196100 * c0 + z5; const z4 = 1.306562965 * c2 + z5; const z3 = c1 * 0.707106781; const z11 = a7 + z3; const z13 = a7 - z3;
      d[p + 5 * s] = z13 + z2; d[p + 3 * s] = z13 - z2; d[p + s] = z11 + z4; d[p + 7 * s] = z11 - z4;
    }
  }
}

/** `samples`: rows from the top, 1 (grey) or 3 (red, green, blue) bytes a pixel. */
export async function writeJpeg(samples: Uint8Array, width: number, height: number, channels: 1 | 3, quality: number, pace: Pace): Promise<Uint8Array> {
  if (!(width > 0 && height > 0 && width <= 65535 && height <= 65535) || samples.length < width * height * channels) throw new RangeError('size');
  const colour = channels === 3;
  let out = new Uint8Array(65536 + ((width * height) >> 2)); let at = 0;
  const room = (n: number): void => { if (at + n > out.length) { const more = new Uint8Array(out.length * 2 + n); more.set(out); out = more; } };
  const put = (...b: number[]): void => { room(b.length); for (const v of b) out[at++] = v; };
  const segment = (marker: number, body: number[]): void => put(0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body);
  const q = [scaled(LUMA, quality), scaled(CHROMA, quality)];
  const divisors = q.map((t) => Float32Array.from(t, (v, i) => 1 / (v * AAN[i >> 3]! * AAN[i & 7]! * 8)));
  put(0xff, 0xd8); segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  (colour ? q : q.slice(0, 1)).forEach((t, i) => segment(0xdb, [i, ...ZIGZAG.map((z) => t[z]!)]));
  segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, channels, ...(colour ? [1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1] : [1, 0x11, 0])]);
  const tables: [number, Table][] = [[0x00, DC_LUMA], [0x10, AC_LUMA], [0x01, DC_CHROMA], [0x11, AC_CHROMA]];
  for (const [id, t] of colour ? tables : tables.slice(0, 2)) segment(0xc4, [id, ...t.counts, ...t.symbols]);
  segment(0xda, [channels, ...(colour ? [1, 0x00, 2, 0x11, 3, 0x11] : [1, 0x00]), 0, 63, 0]);

  const dc = [codesOf(DC_LUMA), codesOf(DC_CHROMA)]; const ac = [codesOf(AC_LUMA), codesOf(AC_CHROMA)];
  let hold = 0; let bits = 0;
  const emit = (value: number, n: number): void => {
    hold = (hold << n) | value; bits += n;
    while (bits >= 8) { const b = (hold >>> (bits - 8)) & 255; out[at++] = b; if (b === 255) out[at++] = 0; bits -= 8; }
    hold &= (1 << bits) - 1;
  };
  const symbol = (c: number): void => emit(c & 0xffff, c >>> 16);
  const block = new Float32Array(64); const coded = new Int32Array(64); const last = [0, 0, 0];
  const code = (component: number): void => {
    const t = component === 0 ? 0 : 1; const div = divisors[t]!; transform(block);
    for (let k = 0; k < 64; k++) { const z = ZIGZAG[k]!; const v = block[z]! * div[z]!; coded[k] = k === 0 ? Math.round(v) : Math.max(-1023, Math.min(1023, Math.round(v))); }
    const number = (v: number, size: number): void => { if (size > 0) emit(v < 0 ? v + (1 << size) - 1 : v, size); };
    const diff = coded[0]! - last[component]!; last[component] = coded[0]!;
    const ds = 32 - Math.clz32(Math.abs(diff)); symbol(dc[t]![ds]!); number(diff, ds);
    let end = 63; while (end > 0 && coded[end] === 0) end--;
    let run = 0;
    for (let k = 1; k <= end; k++) {
      const v = coded[k]!;
      if (v === 0) { run++; continue; }
      while (run > 15) { symbol(ac[t]![0xf0]!); run -= 16; }
      const size = 32 - Math.clz32(Math.abs(v)); symbol(ac[t]![(run << 4) | size]!); number(v, size); run = 0;
    }
    if (end < 63) symbol(ac[t]![0]!);
  };
  // one row of blocks at a time, as planes; past the right and the lower edge the last sample is repeated
  const unit = colour ? 16 : 8; const across = Math.ceil(width / unit) * unit;
  const planes = (colour ? [0, 1, 2] : [0]).map((c) => new Float32Array(c === 0 ? across * unit : (across >> 1) * 8));
  const load = (plane: Float32Array, stride: number, x: number, y: number): void => { for (let r = 0; r < 8; r++) { const from = (y + r) * stride + x; for (let c = 0; c < 8; c++) block[r * 8 + c] = plane[from + c]!; } };
  for (let top = 0; top < height; top += unit) {
    await pace(); room(across * unit * 8 + 1024); // more than the longest codes of a row of blocks can take
    for (let y = 0; y < unit; y++) {
      const row = Math.min(height - 1, top + y) * width; const to = y * across;
      for (let x = 0; x < across; x++) {
        const p = row + (x < width ? x : width - 1);
        if (!colour) { planes[0]![to + x] = samples[p]! - 128; continue; }
        const r = samples[3 * p]!; const g = samples[3 * p + 1]!; const b = samples[3 * p + 2]!;
        planes[0]![to + x] = 0.299 * r + 0.587 * g + 0.114 * b - 128;
        const half = (y >> 1) * (across >> 1) + (x >> 1); // four pixels to one
        if ((x & 1) === 0 && (y & 1) === 0) { planes[1]![half] = 0; planes[2]![half] = 0; }
        planes[1]![half] = planes[1]![half]! + (-0.168736 * r - 0.331264 * g + 0.5 * b) / 4; planes[2]![half] = planes[2]![half]! + (0.5 * r - 0.418688 * g - 0.081312 * b) / 4;
      }
    }
    for (let x = 0; x < across; x += unit) {
      if (!colour) { load(planes[0]!, across, x, 0); code(0); continue; }
      for (const [dx, dy] of [[0, 0], [8, 0], [0, 8], [8, 8]] as const) { load(planes[0]!, across, x + dx, dy); code(0); }
      load(planes[1]!, across >> 1, x >> 1, 0); code(1); load(planes[2]!, across >> 1, x >> 1, 0); code(2);
    }
  }
  if (bits > 0) emit((1 << (8 - bits)) - 1, 8 - bits);
  put(0xff, 0xd9);
  return out.slice(0, at);
}
