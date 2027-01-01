// STORY-006 AC8 and AC9: where the name of an active element (a script, an action, an attachment) can matter in a PDF, and the search for it there.
// A reader meets names in three places: in the objects (dictionaries and arrays, outside the data of streams), in object streams (the output has none) and in the content that draws a page. Everywhere else, `/JS` is
// three bytes that happen to stand next to each other: a scan of 10 MB holds such a name by chance more often than not, and so does the text of a report (`LV/EF`, `Receipt/Collection`).
// So the objects are searched in full, the content is read name by name, and packed or picture data is only searched for what cannot be there by chance: the long names, and anything that a reader which rebuilds a
// broken file by searching its bytes would take for an object of its own (`7 0 obj`, `trailer`). No text of a file is returned.
import type { PDFDict } from '@cantoo/pdf-lib';
import { PDFArray, PDFBool, PDFName, PDFNumber, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { bordersOf, readHead } from './inline-pictures.ts';
import { isDelim, isSpace, skipString } from './lex.ts';
import type { Pace } from './pace.ts';

/** Names that must not be in an output (ADR-010 step 6b), the page and catalog keys the allow-list drops, and the two kinds of stream that hold objects: the output is written without them. */
export const FORBIDDEN = ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'EmbeddedFiles', 'FileAttachment', 'Filespec', 'AA', 'RichMedia', 'SubmitForm', 'ImportData', 'GoToR', 'Metadata',
  'Annots', 'PieceInfo', 'Thumb', 'StructParents', 'AcroForm', 'Outlines', 'Names', 'StructTreeRoot', 'URI', 'EF', 'Dests', 'OCProperties', 'Perms', 'Collection', 'ObjStm', 'XRef'] as const;
export const FORBIDDEN_SET = new Set<string>(FORBIDDEN);
/** Five letters and more: hardly ever there by chance. Worked out for 64 MB, the largest input: about one file in a million of random bytes, one in 2,000 of ASCII85 text. */
const LONG = FORBIDDEN.filter((n) => n.length >= 5);

const WINDOW = 1048576; // characters searched per call
const LONGEST = 64; // characters, more than a forbidden name written with #xx escapes (14 letters of 3 characters) and the character after it
/** `/J#61vaScript` is the name `/JavaScript`: names are read the way a PDF reader reads them. */
const decodeNames = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const startsName = (names: readonly string[]): RegExp => new RegExp(`^/(${names.join('|')})(?![A-Za-z0-9_.\\-])`);
const ANY_RE = startsName(FORBIDDEN); const LONG_RE = startsName(LONG);
/** One of the names anywhere in the text, read in windows, so that the answer is that of the whole text. */
async function hasName(text: string, name: RegExp, pace: Pace): Promise<boolean> {
  const start = /\/[#A-Z]/g; let n = 0;
  for (let from = 0; from < text.length; from += WINDOW) {
    const part = text.length <= WINDOW ? text : text.slice(from, from + WINDOW + 1); start.lastIndex = 0;
    for (let m = start.exec(part); m; m = start.exec(part)) { if (name.test(decodeNames(text.slice(from + m.index, from + m.index + LONGEST)))) return true; if ((++n & 4095) === 0) await pace(); }
    await pace();
  }
  return false;
}

// What a reader that searches the bytes may take for a blank or a number. PDFium also takes 0x80 and 0xff for blanks, and `+ - .` for a part of a number (not looked up: from a security review).
const isBlank = (c: number): boolean => c === 32 || (c >= 9 && c <= 13) || c === 0 || c === 0x80 || c === 0xa0 || c === 0xff;
const isNumeral = (c: number): boolean => (c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46;
const FAR = 1024; // characters looked back from one `obj`
/** The index where the blanks and remarks that end at `i` start, or -1 when that is more than `FAR` characters away: nobody writes an object that way, and looking further for every `obj` takes a time that grows with the
 *  square of the size. */
function blanksBack(text: string, i: number): number {
  const stop = Math.max(0, i - FAR); let eol = false;
  while (i > stop) {
    const c = text.charCodeAt(i - 1);
    if (isBlank(c)) { i--; eol ||= c === 10 || c === 13; continue; }
    if (!eol) return i;
    // the line before these blanks may be a remark
    let j = i - 1; let remark = -1;
    for (; j >= stop; j--) { const d = text.charCodeAt(j); if (d === 10 || d === 13) break; if (d === 0x25) remark = j; }
    if (j < stop && stop > 0) return -1;
    if (remark < 0) return i;
    i = remark; eol = false;
  }
  return stop > 0 ? -1 : 0;
}
const numeralsBack = (text: string, i: number): number => { while (i > 0 && isNumeral(text.charCodeAt(i - 1))) i--; return i; };
/** How often does this text hold what a reader which searches the bytes of a broken file would take for an object (`7 0 obj`), a trailer or the start of a PDF? It stops counting above `most`. */
export async function objectMarks(text: string, pace: Pace, most: number): Promise<number> {
  let found = 0; let n = 0;
  for (const word of ['trailer', 'startxref', '%PDF-']) for (let i = text.indexOf(word); i >= 0 && found <= most; i = text.indexOf(word, i + 1)) found++;
  for (let i = text.indexOf('obj'); i >= 0 && found <= most; i = text.indexOf('obj', i + 3)) {
    if ((++n & 1023) === 0) await pace();
    if (i === 0 || !(isBlank(text.charCodeAt(i - 1)) || isNumeral(text.charCodeAt(i - 1)))) continue;
    const a = blanksBack(text, i); if (a < 0) { found++; continue; } const b = numeralsBack(text, a); if (b === a) continue;
    const c = blanksBack(text, b); if (c < 0 || (c < b && numeralsBack(text, c) < c)) found++;
  }
  return found;
}
/** Is there one in this data? Random bytes hardly ever hold one: worked out, about one file of 64 MB in 2,000. */
const hasHiddenObject = async (text: string, pace: Pace): Promise<boolean> => (await objectMarks(text, pace, 0)) > 0;

/** The names in the objects of a file, which is everything outside the data of its streams. What stands in a string is text and no name. A hex string (`<(>`) is no text: a bracket in it starts no string, and a name in it
 *  counts. A string that never closes is read as if it were none. */
export async function activeInObjects(text: string, pace: Pace): Promise<boolean> {
  const mark = /[(<%]/g; let from = 0; let n = 0;
  for (let m = mark.exec(text); m; m = mark.exec(text)) {
    if ((++n & 1023) === 0) await pace();
    if (m[0] === '%') { const eol = /[\r\n]/g; eol.lastIndex = m.index; mark.lastIndex = eol.exec(text)?.index ?? text.length; continue; }
    if (m[0] === '<') { const end = text[m.index + 1] === '<' ? m.index + 1 : text.indexOf('>', m.index); if (end < 0) break; mark.lastIndex = end + 1; continue; }
    const edge = /[()\\]/g; edge.lastIndex = m.index; let depth = 0; let end = -1;
    for (let e = edge.exec(text); e; e = edge.exec(text)) { if ((++n & 1023) === 0) await pace(); if (e[0] === '\\') edge.lastIndex++; else if (e[0] === '(') depth++; else if (--depth === 0) { end = e.index; break; } }
    if (end < 0) break;
    if (await hasName(text.slice(from, m.index), ANY_RE, pace)) return true;
    from = end; mark.lastIndex = end + 1;
  }
  return hasName(text.slice(from), ANY_RE, pace);
}
/** Data that no reader takes names from: packed bytes, pictures, fonts, colour profiles. */
export const activeInData = async (text: string, pace: Pace): Promise<boolean> => (await hasName(text, LONG_RE, pace)) || hasHiddenObject(text, pace);
/** The same data when it is unpacked: the bytes are not in the file, so nobody can find an object by searching for one. */
export const activeInUnpacked = (text: string, pace: Pace): Promise<boolean> => hasName(text, LONG_RE, pace);
/** Data that should be a picture and is not one: nobody knows what it is, so every name counts. */
export const activeInUnknown = async (text: string, pace: Pace): Promise<boolean> => (await hasName(text, ANY_RE, pace)) || hasHiddenObject(text, pace);
/** The data of a content stream as it is stored: its names are read by `activeInContent`. */
export const activeInStoredContent = hasHiddenObject;

/** The names used in unpacked content (`text`: the same bytes as text). Strings, comments and the data of inline pictures hold none; that data is searched as other data is. Content that breaks off in a string is searched in full from there. */
export async function activeInContent(b: Uint8Array, text: string, pace: Pace): Promise<boolean> {
  const from = (a: number, z: number, name: RegExp): Promise<boolean> => hasName(text.slice(a, z), name, pace);
  let steps = 0;
  for (let i = 0; i < b.length;) {
    if ((++steps & 2047) === 0) await pace();
    const c = b[i]!;
    if (c === 0x25) { while (i < b.length && b[i] !== 10 && b[i] !== 13) i++; continue; }
    if (c === 0x28) { const end = skipString(b, i); if (end < 0) return from(i, b.length, ANY_RE); i = end; continue; }
    if (c === 0x3c) { // `<<`, or a hex string: a bracket in it starts no string, and a name in it counts
      const end = b[i + 1] === 0x3c ? i + 1 : b.indexOf(0x3e, i); if (end < 0) return from(i, b.length, ANY_RE);
      if (b.subarray(i, end).includes(0x2f) && await from(i, end, ANY_RE)) return true;
      i = end + 1; continue;
    }
    if (isSpace(c) || (isDelim(c) && c !== 0x2f)) { i++; continue; }
    let end = i + 1; while (end < b.length && !isSpace(b[end]!) && !isDelim(b[end]!)) end++;
    if (c === 0x2f && end - i <= LONGEST && FORBIDDEN_SET.has(decodeNames(String.fromCharCode(...b.subarray(i + 1, end))))) return true;
    const picture = end - i === 2 && c === 0x42 && b[i + 1] === 0x49 ? await readHead(b, end, pace) : null; i = end;
    if (!picture) continue;
    const { next } = await bordersOf(b, picture, pace);
    if (await from(end, picture.data, ANY_RE) || await from(picture.data, next, LONG_RE)) return true;
    i = next;
  }
  return false;
}

// ---------- is the data of a picture a picture
const nameOf = (o: PDFObject | undefined): string => (o instanceof PDFName ? o.decodeText() : '');
const numberOf = (o: PDFObject | undefined): number => (o instanceof PDFNumber ? o.asNumber() : NaN);
/** Values a pixel, by its colour space; NaN: not known here. */
function components(space: PDFObject | undefined): number {
  const name = nameOf(space instanceof PDFArray ? space.lookup(0) : space);
  switch (name) {
    case 'DeviceGray': case 'G': case 'CalGray': case 'Indexed': case 'I': case 'Separation': return 1;
    case 'DeviceRGB': case 'RGB': case 'CalRGB': case 'Lab': return 3;
    case 'DeviceCMYK': case 'CMYK': return 4;
    case 'ICCBased': { const s = space instanceof PDFArray ? space.lookup(1) : undefined; return s instanceof PDFStream ? numberOf(s.dict.lookup(PDFName.of('N'))) : NaN; }
    case 'DeviceN': { const names = space instanceof PDFArray ? space.lookup(1) : undefined; return names instanceof PDFArray ? names.size() : NaN; }
    default: return NaN;
  }
}
/** Pixels that are stored as they are: does the data have the size that the dictionary says (a line end after it does not count)? */
export function pixelsFit(dict: PDFDict, size: number): boolean {
  const at = (long: string, short: string) => dict.lookup(PDFName.of(long)) ?? dict.lookup(PDFName.of(short));
  const mask = at('ImageMask', 'IM'); const isMask = mask instanceof PDFBool && mask.asBoolean();
  const bits = isMask ? 1 : numberOf(at('BitsPerComponent', 'BPC')) * components(at('ColorSpace', 'CS'));
  const want = Math.ceil(numberOf(at('Width', 'W')) * bits / 8) * numberOf(at('Height', 'H'));
  return size >= want && size <= want + 2; // false for NaN
}
