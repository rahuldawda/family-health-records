// STORY-006 AC8: the pictures drawn inside the content of a page (`BI ... ID ... EI`) instead of being objects of their own; ReportLab's `drawInlineImage`, for one, writes photos this way. Their hidden details are taken
// out and every other byte of the content stays as it was. Where a picture ends is a question here, so it is only touched when its borders are certain; `inlineDetails`, which shares no code with the cleaning, then
// says whether details are left, and the strip refuses such a file. Bytes in, bytes out, no I/O. No text of a file is returned.
import { planJpeg } from '../extraction/image-clean.ts';
import { fullName, packingOfNames, repack, unpack } from './filters.ts';
import { inlineImageEnd, isDelim, isSpace, skipObject } from './lex.ts';
import { latin1, type Pace } from './pace.ts';
import { cleanPicture, hasDetailSegment, hasDetailWords, isHiddenCut, join } from './pictures.ts';

const MAX_EDITS = 10_000; // pictures changed in one content stream; more is no page anybody made
const decodeNames = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const textOf = (b: Uint8Array, a: number, z: number): string => { let s = ''; for (let i = a; i < z; i++) s += String.fromCharCode(b[i]!); return s; };
function skipBlank(b: Uint8Array, i: number): number {
  while (i < b.length) { if (isSpace(b[i]!)) i++; else if (b[i] === 0x25) while (i < b.length && b[i] !== 10 && b[i] !== 13) i++; else break; }
  return i;
}
/** The end of a name or a word that starts at `i`. */
function wordEnd(b: Uint8Array, i: number): number { let j = i + 1; while (j < b.length && !isSpace(b[j]!) && !isDelim(b[j]!)) j++; return j; }

const LONGEST_LIST = 65536; // bytes: no list of filters or parameters is as long as this
/** What stands between `BI` and `ID`. `data`: where the picture starts. `length`: where its length is written (PDF 2.0). `sure`: it says one thing, and nothing this module does not follow. `endless`: its list of filters is too long to be one.
 *  A head can run to the end of the content, and so can the next one: control is handed back for each, and on the way. */
export interface InlineHead { endless: boolean; filters: string[]; data: number; length: [number, number] | null; sure: boolean }
export async function readHead(b: Uint8Array, from: number, pace: Pace): Promise<InlineHead | null> {
  await pace();
  let filters: string[] | null = null; let length: [number, number] | null = null; let sure = true; let endless = false; let n = 0;
  for (let i = skipBlank(b, from); i < b.length; i = skipBlank(b, i)) {
    if ((++n & 1023) === 0) await pace();
    const end = wordEnd(b, i);
    if (b[i] !== 0x2f) {
      if (textOf(b, i, Math.min(end, i + 3)) !== 'ID') return null;
      return { endless, filters: filters ?? [], data: end + 1 + (b[end] === 13 && b[end + 1] === 10 ? 1 : 0), length, sure: sure && isSpace(b[end] ?? 0x2f) };
    }
    const key = decodeNames(textOf(b, i + 1, Math.min(end, i + 65))); const at = skipBlank(b, end);
    if (at >= b.length) return null;
    const c = b[at]!; const z = c === 0x5b || c === 0x3c || c === 0x28 ? skipObject(b, at) : wordEnd(b, at);
    if (z < 0) return null;
    if (/^(F|Filter|DP|DecodeParms)$/.test(key) && z - at > LONGEST_LIST) { sure = false; endless = true; } else if (key === 'F' || key === 'Filter') {
      if (filters !== null || (c !== 0x2f && c !== 0x5b)) sure = false;
      filters = (decodeNames(textOf(b, at, z)).match(/\/[^\s\0/[\]<>()%{}]+/g) ?? []).map((n) => fullName(n.slice(1)));
    } else if (key === 'DP' || key === 'DecodeParms') { if (/Predictor|EarlyChange/.test(decodeNames(textOf(b, at, z)))) sure = false; } else if (key === 'L' || key === 'Length') { if (length || !/^\d{1,9}$/.test(textOf(b, at, Math.min(z, at + 12)))) sure = false; length = [at, z]; }
    i = z;
  }
  return null;
}
/** The `EI` right after `i`, with nothing but blanks between; the index after it, or -1. */
function endAfter(b: Uint8Array, i: number): number {
  while (i < b.length && isSpace(b[i]!)) i++;
  return b[i] === 0x45 && b[i + 1] === 0x49 && (i + 2 >= b.length || isSpace(b[i + 2]!)) ? i + 2 : -1;
}
async function isAscii85(b: Uint8Array, pace: Pace): Promise<boolean> {
  for (let i = 0; i < b.length; i++) {
    if ((i & 0xffff) === 0) await pace();
    const c = b[i]!; if (!((c >= 0x21 && c <= 0x75) || c === 0x7a || c === 32 || c === 10 || c === 13 || c === 9)) return false;
  }
  return true;
}

/** Where the data of an inline picture ends and where the page goes on. `sure` is false when viewers could see it differently; a picture packed in Flate has to prove its end by its checksum. */
export async function bordersOf(b: Uint8Array, h: InlineHead, pace: Pace): Promise<{ end: number; next: number; sure: boolean }> {
  const guess = (from: number) => { const e = inlineImageEnd(b, from); return { end: Math.max(from, e.end - (e.end >= 3 && b[e.end - 1] === 0x49 && isSpace(b[e.end - 3]!) ? 3 : 2)), next: e.end, sure: e.sure }; };
  const first = h.filters[0];
  if (first === 'ASCII85Decode' || first === 'ASCIIHexDecode') {
    const mark = b.indexOf(first === 'ASCII85Decode' ? 0x7e : 0x3e, h.data); const end = mark + (first === 'ASCII85Decode' ? 2 : 1);
    const next = mark < 0 ? -1 : endAfter(b, end);
    if (next > 0 && (first === 'ASCIIHexDecode' || (b[mark + 1] === 0x3e && (await isAscii85(b.subarray(h.data, mark), pace))))) return { end, next, sure: true };
    return { ...guess(h.data), sure: false };
  }
  if (first === 'DCTDecode') {
    const rest = b.subarray(h.data); const steps = planJpeg(rest, true); let s = steps.next(); while (!s.done) { await pace(); s = steps.next(); }
    const plan = typeof s.value === 'object' ? s.value : null;
    if (plan && rest.subarray(0, plan.from).every(isSpace) && rest[plan.end - 2] === 0xff && rest[plan.end - 1] === 0xd9) {
      const end = h.data + plan.end; const next = endAfter(b, end);
      return next > 0 ? { end, next, sure: true } : guess(end); // a tail after the picture, as phones write
    }
    return { ...guess(h.data), sure: false };
  }
  return guess(h.data);
}

/** Content is charged when it is unpacked. The pictures in it are part of it, so unpacking them is free up to the size of the content; only what grows beyond that, or is unpacked again and again, counts. */
function beyond(free: number, charge: (n: number) => void): (n: number) => void { return (n) => { const over = Math.max(0, n - free); free = Math.max(0, free - n); if (over > 0) charge(over); }; }

/** The content with its inline pictures cleaned, or null when nothing changes. */
export async function cleanInlinePictures(b: Uint8Array, charge: (n: number) => void, pace: Pace, refuse: () => never): Promise<Uint8Array | null> {
  let any = false; for (let i = 0; i < b.length && !any; i++) any = b[i] === 0x42 && b[i + 1] === 0x49 && (i + 2 >= b.length || isSpace(b[i + 2]!) || isDelim(b[i + 2]!));
  if (!any) return null;
  const edits: [number, number, Uint8Array][] = []; let steps = 0; const grow = beyond(b.length, charge);
  for (let i = 0; i < b.length;) {
    if ((++steps & 2047) === 0) await pace();
    const c = b[i]!;
    if (isSpace(c) || c === 0x25) { i = skipBlank(b, i); continue; }
    if (c === 0x28 || c === 0x3c || c === 0x5b) { i = skipObject(b, i); if (i < 0) break; continue; }
    const end = wordEnd(b, i); const word = end - i === 2 && c === 0x42 && b[i + 1] === 0x49; i = end;
    if (!word) continue;
    const h = await readHead(b, i, pace); if (!h) continue;
    const at = await bordersOf(b, h, pace); i = at.next;
    const p = packingOfNames(h.filters);
    if (!h.sure || !p?.picture) continue;
    const packedInText = p.packed.length === 0 || h.filters[0] === 'ASCII85Decode' || h.filters[0] === 'ASCIIHexDecode';
    if (packedInText && !at.sure) continue;
    if (h.length) { const said = Number(textOf(b, ...h.length)); if (said < at.end - h.data || said > at.next - h.data) continue; } // a length that says another end
    let start = h.data; if (!packedInText) while (start < at.end && isSpace(b[start]!)) start++; // Flate data starts with no blank
    const inner = await unpack(p.packed, [], b.subarray(start, at.end), grow, pace);
    if (!inner || inner.damaged) continue;
    // Flate data has no end anybody can see from outside: its checksum, in the last four bytes, is the proof that the data stops exactly here
    if (!packedInText && !(p.packed.length === 1 && h.filters[0] === 'FlateDecode' && (await adler32(inner.bytes, pace)) === lastWord(b, at.end))) continue;
    const clean = await cleanPicture(p.picture, inner.bytes, pace);
    if (clean === 'crowded' || (clean === 'unclear' && hasDetailWords(await latin1(inner.bytes, pace)))) refuse();
    const data = clean instanceof Uint8Array ? await repack(p.packed, clean, pace) : null;
    if (!data) continue;
    if (edits.length >= MAX_EDITS) refuse();
    if (h.length) edits.push([h.length[0], h.length[1], Uint8Array.from(String(data.length + start - h.data).padStart(h.length[1] - h.length[0], '0'), (x) => x.charCodeAt(0))]);
    edits.push([start, at.end, data]);
  }
  if (edits.length === 0) return null;
  const parts: Uint8Array[] = []; let from = 0;
  for (const [a, z, data] of edits) { parts.push(b.subarray(from, a), data); from = z; }
  return join([...parts, b.subarray(from)]);
}
const lastWord = (b: Uint8Array, end: number): number => ((b[end - 4]! << 24) | (b[end - 3]! << 16) | (b[end - 2]! << 8) | b[end - 1]!) >>> 0;
/** The checksum zlib writes after its data (RFC 1950). */
async function adler32(b: Uint8Array, pace: Pace): Promise<number> {
  let x = 1; let y = 0;
  for (let i = 0; i < b.length;) { for (const stop = Math.min(b.length, i + 3800); i < stop; i++) { x += b[i]!; y += x; } x %= 65521; y %= 65521; if (i % 950_000 === 0) await pace(); }
  return ((y << 16) | x) >>> 0;
}

/** Is a picture with hidden details left in this content? Looked for in three ways, whatever the page around it says: every `BI` with its dictionary, every picture filter with an `ID` shortly after it, and every `ID` with
 *  data after it that starts as a packed JPEG does. `text`: the same bytes as text, when the caller has it. */
export async function inlineDetails(b: Uint8Array, charge: (n: number) => void, pace: Pace, text?: string): Promise<boolean> {
  text ??= await latin1(b, pace);
  if (hasDetailSegment(text)) return true;
  const grow = beyond(2 * b.length, charge); let looked = 0; const seen = new Set<string>(); // what was opened, so that the same data is opened once
  const open = async (packed: readonly string[], from: number): Promise<Uint8Array | null> => {
    const mark = packed[0] === 'ASCII85Decode' ? text.indexOf('~', from) : packed[0] === 'ASCIIHexDecode' ? text.indexOf('>', from) : -1;
    return (await unpack(packed, [], b.subarray(from, mark < 0 ? b.length : mark + 2), grow, pace))?.bytes ?? null;
  };
  /** The picture that starts at `from` (the place right after `ID` and one blank): has it details, or can nobody say? */
  const look = async (filters: readonly string[], from: number): Promise<boolean> => {
    const p = packingOfNames([...filters]); if (!p?.picture) return !p;
    if (text[from - 1] === '\r' && text[from] === '\n') from++;
    if (filters[0] === 'FlateDecode') while (from < b.length && isSpace(b[from]!)) from++; // Flate data starts with no blank
    const key = `${from} ${p.packed[0] ?? ''}`; if (seen.has(`${key} ${filters.join()}`)) return false; seen.add(key); seen.add(`${key} ${filters.join()}`);
    const inner = await open(p.packed, from);
    if (!inner) return true;
    if (p.packed.length > 0 && hasDetailSegment(await latin1(inner, pace))) return true;
    if (p.picture !== 'jpeg') return false;
    const steps = planJpeg(inner, true); let s = steps.next(); while (!s.done) { await pace(); s = steps.next(); }
    // a picture that cannot be read but holds the words of such details is refused, as one that is an object of its own
    return s.value === null ? hasDetailWords(await latin1(inner, pace)) : s.value === 'crowded' || s.value.cuts.some((cut) => isHiddenCut(inner, cut));
  };
  for (const m of text.matchAll(/BI(?=[\s\0/%])/g)) {
    const h = await readHead(b, m.index + 2, pace); if (!h) continue;
    if (h.endless) return true;
    if (!h.sure && h.filters.includes('LZWDecode')) return true; // LZW has a parameter that changes how it is read
    if (await look(h.filters, h.data)) return true;
  }
  for (let f = text.indexOf('/F'); f >= 0; f = text.indexOf('/F', f + 2)) {
    if ((++looked & 1023) === 0) await pace();
    const said = /^\/(?:F|Filter)(?![A-Za-z0-9])[\s\0]*(\[[^\]]*\]|\/[A-Za-z0-9]+)/.exec(text.slice(f, f + 256)); if (!said) continue;
    await pace();
    const from = f + said[0].length; const id = /(?<![A-Za-z0-9])ID[\s\0]/.exec(text.slice(from, from + 1024));
    if (id && await look((said[1]!.match(/[A-Za-z0-9]+/g) ?? []).map(fullName), from + id.index + 3)) return true;
  }
  // no viewer draws a picture with a broken filter name, but anybody can unpack it
  for (const m of text.matchAll(/ID[\s\0]+(?:(s4)|([fF][fF][dD]8)|x[^ -\]_-~])/g)) {
    const from = m.index + m[0].length - (m[2] ? 4 : 2); const packed = m[1] ? 'ASCII85Decode' : m[2] ? 'ASCIIHexDecode' : 'FlateDecode'; if (seen.has(`${from} ${packed}`)) continue;
    const inner = await open([packed], from);
    if (inner && hasDetailSegment(await latin1(inner, pace))) return true;
  }
  return false;
}
