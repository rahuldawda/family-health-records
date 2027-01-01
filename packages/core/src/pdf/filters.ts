// STORY-006 AC8: how a stream of a PDF is packed, and unpacking it within the strip's budget. Shared by the cleaning of pictures and by the check of the output. Bytes in, bytes out, no I/O, no text of a file.
import { PDFArray, PDFContext, PDFDict, PDFName, PDFNumber, PDFRawStream, decodePDFRawStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib, Zlib } from 'fflate';
import { BYTES_PER_STEP, type Pace } from './pace.ts';
import { join, type PictureKind } from './pictures.ts';

const NAMES: Record<string, string> = { Fl: 'FlateDecode', LZW: 'LZWDecode', A85: 'ASCII85Decode', AHx: 'ASCIIHexDecode', RL: 'RunLengthDecode', DCT: 'DCTDecode' };
export const fullName = (filter: string): string => NAMES[filter] ?? filter;
const PICTURES: Record<string, PictureKind> = { DCTDecode: 'jpeg', JPXDecode: 'jpx' };
export const INFLATE_STEP = 262144; // compressed bytes fed to the inflater per call
const SMALL_STEP = 512; // the same for a damaged stream: a fault loses the whole piece it is in

/** `packed`: the filters around the data, outermost first. `picture`: the picture format they hold, when the last filter is one. `parms`: the parameters of each filter. */
export interface Packing { packed: string[]; picture: PictureKind | null; parms: (PDFObject | undefined)[] }
/** The packing of a list of filter names; null when a picture filter is not the last one. */
export function packingOfNames(filters: string[]): Pick<Packing, 'packed' | 'picture'> | null {
  const picture = PICTURES[filters[filters.length - 1] ?? ''] ?? null; const packed = picture ? filters.slice(0, -1) : filters;
  return packed.some((f) => f in PICTURES) ? null : { packed, picture };
}
/** A key that holds one thing or a list of them, as a list. */
const listOf = (o: PDFObject | undefined): (PDFObject | undefined)[] => (o instanceof PDFArray ? Array.from({ length: o.size() }, (_, i) => o.lookup(i)) : o === undefined ? [] : [o]);
const namesOf = (o: PDFObject | undefined): string[] => listOf(o).map((f) => (f instanceof PDFName ? fullName(f.decodeText()) : ''));
/** What a stream says about its packing. `/F` and `/DP`, the short keys of an inline picture, are read by some viewers on any stream, so they count here too. null: the stream says two things, or something no viewer could follow. */
export function packingOf(dict: PDFDict): Packing | null {
  const at = (k: string) => dict.lookup(PDFName.of(k)); const F = at('F'); const short = F instanceof PDFName || (F instanceof PDFArray && F.size() > 0 && F.lookup(0) instanceof PDFName);
  const filters = namesOf(short ? F : at('Filter'));
  if (short && at('Filter') !== undefined && namesOf(at('Filter')).join() !== filters.join()) return null;
  const p = packingOfNames(filters);
  return p && { ...p, parms: listOf(at('DP') ?? at('DecodeParms')) };
}
/** Says in the dictionary that the data is packed in `filter` only. */
export function setPacking(dict: PDFDict, filter: string, parms?: PDFObject): void {
  for (const k of ['F', 'DP', 'Filter', 'DecodeParms']) dict.delete(PDFName.of(k));
  dict.set(PDFName.of('Filter'), PDFName.of(filter));
  if (parms instanceof PDFDict) dict.set(PDFName.of('DecodeParms'), parms);
}

/** Flate with a predictor (rows of pixels written as differences). */
export const predicted = (o: PDFObject | undefined): boolean => { const n = o instanceof PDFDict ? o.lookup(PDFName.of('Predictor')) : undefined; return n instanceof PDFNumber && n.asNumber() > 1; };
/** ASCII85, read as the library reads it (blanks are skipped, `~` or the end stops it, other characters are not checked), but several times faster. A piece at a time goes to `take`, which throws when it is enough: four zeros
 *  are one character (`z`), so no room is made for more than one piece before it is asked. */
async function fromAscii85(b: Uint8Array, take: (c: Uint8Array) => void, pace: Pace): Promise<void> {
  const stop = b.indexOf(0x7e); const n = stop < 0 ? b.length : stop; let have = 0; let v = 0;
  for (let i = 0; i < n;) {
    await pace();
    const end = Math.min(n, i + 0x40000); const out = new Uint8Array(4 * (end - i)); let at = 0;
    for (; i < end; i++) {
      const c = b[i]!;
      if (c <= 32 && (c === 32 || c === 10 || c === 13 || c === 9)) continue;
      if (have < 4) { if (c === 0x7a && have === 0) at += 4; else { v = (v * 85 + c - 33) | 0; have++; } continue; }
      const word = (v * 85 + c - 33) >>> 0; // the fifth character: only here the number can be more than 32 bits hold
      out[at] = word >>> 24; out[at + 1] = word >>> 16; out[at + 2] = word >>> 8; out[at + 3] = word; at += 4; have = 0; v = 0;
    }
    if (at > 0) take(out.slice(0, at));
  }
  if (have > 1) { let word = v; for (let k = have; k < 5; k++) word = word * 85 + 84; take(Uint8Array.from({ length: have - 1 }, (_, k) => (word >>> 0) >>> (24 - 8 * k))); }
}
/**
 * Takes the filters off, the outermost first; `charge` is told of every byte that comes out and throws when it is enough. `damaged`: a fault was met, and the bytes are those before it. null: a filter that is not known
 * here (or Flate with a predictor, which nobody uses on text or on a picture that is packed already), or nothing came out. `once`: this stream of the file is unpacked here and not again and again, so ASCII85 and hex,
 * which make data smaller, are only counted where they grow.
 */
export async function unpack(packed: readonly string[], parms: readonly (PDFObject | undefined)[], raw: Uint8Array, charge: (n: number) => void, pace: Pace, once = false): Promise<{ bytes: Uint8Array; damaged: boolean } | null> {
  let bytes = raw; let damaged = false;
  for (const [i, filter] of packed.entries()) {
    let chunks: Uint8Array[] = []; let stop: unknown = null;
    const take = (c: Uint8Array, count = c.length): void => { try { charge(count); } catch (e) { stop = e; throw e; } chunks.push(c); };
    const inflate = async (step: number): Promise<void> => { const z = new Unzlib((c) => { take(c); }); for (let o = 0; o < bytes.length; o += step) { z.push(bytes.subarray(o, o + step), o + step >= bytes.length); await pace(); } };
    if (predicted(parms[i])) return null;
    if (filter === 'FlateDecode') {
      try { await inflate(INFLATE_STEP); } catch {
        if (stop) throw stop;
        await pace(); damaged = true; chunks = [];
        try { await inflate(SMALL_STEP); } catch { if (stop) throw stop; await pace(); }
      }
    } else if (filter === 'ASCII85Decode') {
      let free = once ? bytes.length : 0;
      await fromAscii85(bytes, (c) => { take(c, Math.max(0, c.length - free)); free = Math.max(0, free - c.length); }, pace);
    } else if (filter === 'LZWDecode' || filter === 'ASCIIHexDecode' || filter === 'RunLengthDecode') {
      const dict = PDFContext.create().obj({ Filter: filter }); const own = parms[i]; if (own instanceof PDFDict) dict.set(PDFName.of('DecodeParms'), own);
      const from = decodePDFRawStream(PDFRawStream.of(dict, bytes)); let free = once && filter === 'ASCIIHexDecode' ? bytes.length : 0;
      for (;;) {
        let c: Uint8Array;
        try { c = Uint8Array.from(from.getBytes(BYTES_PER_STEP)); } catch { damaged = true; break; }
        if (c.length === 0) break;
        take(c, Math.max(0, c.length - free)); free = Math.max(0, free - c.length); await pace();
      }
    } else return null;
    if (chunks.length === 0 && bytes.length > 0) return null;
    bytes = join(chunks);
  }
  return { bytes, damaged };
}

// ---------- packing again, for what was changed inside
export async function deflate(raw: Uint8Array, pace: Pace): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []; const z = new Zlib((c) => { chunks.push(c); });
  for (let o = 0; o === 0 || o < raw.length; o += 65536) { z.push(raw.subarray(o, o + 65536), o + 65536 >= raw.length); await pace(); }
  return join(chunks);
}
const LINE = 60; // characters a line, as programs that write these do
/** In a big picture this text holds `/AA` or `/JS` by chance, and the check of the output refuses a file with such a name: a line is broken between a slash and a capital letter (blanks count for nothing in ASCII85). */
function breakNames(b: Uint8Array): Uint8Array {
  const name = (i: number) => b[i] === 0x2f && b[i + 1]! >= 0x41 && b[i + 1]! <= 0x5a; let n = 0;
  for (let i = 0; i < b.length; i++) if (name(i)) n++;
  if (n === 0) return b;
  const out = new Uint8Array(b.length + n); let at = 0;
  for (let i = 0; i < b.length; i++) { out[at++] = b[i]!; if (name(i)) out[at++] = 10; }
  return out;
}
async function ascii85(raw: Uint8Array, pace: Pace): Promise<Uint8Array> {
  const out = new Uint8Array(Math.ceil(raw.length / 4) * 5 + Math.ceil(raw.length / 4 * 5 / LINE) + 4); let at = 0; let column = 0;
  const put = (c: number) => { out[at++] = c; if (++column === LINE) { out[at++] = 10; column = 0; } };
  const g = new Uint8Array(5);
  for (let i = 0; i < raw.length; i += 4) {
    if ((i & 0xffff) === 0) await pace();
    const n = Math.min(4, raw.length - i); let v = raw[i]! * 16777216 + ((raw[i + 1] ?? 0) << 16) + ((raw[i + 2] ?? 0) << 8) + (raw[i + 3] ?? 0);
    if (v === 0 && n === 4) { put(0x7a); continue; }
    for (let k = 4; k >= 0; k--) { g[k] = 33 + (v % 85); v = Math.floor(v / 85); }
    for (let k = 0; k <= n; k++) put(g[k]!);
  }
  out[at++] = 0x7e; out[at++] = 0x3e;
  return breakNames(out.slice(0, at));
}
async function hex(raw: Uint8Array, pace: Pace): Promise<Uint8Array> {
  const out = new Uint8Array(raw.length * 2 + 1); const digit = (v: number) => (v < 10 ? 48 + v : 87 + v);
  for (let i = 0; i < raw.length; i++) { if ((i & 0xffff) === 0) await pace(); out[2 * i] = digit(raw[i]! >> 4); out[2 * i + 1] = digit(raw[i]! & 15); }
  out[raw.length * 2] = 0x3e;
  return out;
}
const PACKERS: Record<string, (raw: Uint8Array, pace: Pace) => Promise<Uint8Array>> = { FlateDecode: deflate, ASCII85Decode: ascii85, ASCIIHexDecode: hex };
/** The same filters put on again, or null when one of them cannot be written here. */
export async function repack(packed: readonly string[], raw: Uint8Array, pace: Pace): Promise<Uint8Array | null> {
  let bytes = raw;
  for (const f of [...packed].reverse()) { const pack = PACKERS[f]; if (!pack) return null; bytes = await pack(bytes, pace); }
  return bytes;
}
