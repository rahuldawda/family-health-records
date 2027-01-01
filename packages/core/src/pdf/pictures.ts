// STORY-006 AC8 (policy.what.p3, "hidden details"): a picture inside a PDF keeps the EXIF, XMP, IPTC and GPS its camera or scanner wrote, because a JPEG or JPEG 2000 stream is the whole picture file. Here they are
// taken out without touching the pixels: nothing is re-encoded. Only these two formats can hold such data; a CCITT or Flate picture is bare pixels (JBIG2 has a text comment segment that no scanner is known to write).
// Bytes in, bytes out, no I/O. No text of a file is returned.
import { Unzlib } from 'fflate';
import { applyJpegPlan, planJpeg, type JpegPlan } from '../extraction/image-clean.ts';
import { DEFAULT_LIMITS } from './limits.ts';
import { latin1, makePace, type Pace } from './pace.ts';

export type PictureKind = 'jpeg' | 'jpx';
/** `same`: nothing hidden in it, leave the stream as it is. `unclear`: it cannot be read well enough to clean it. Bytes: the cleaned picture. */
export type PictureResult = 'same' | 'unclear' | Uint8Array;

export async function cleanPicture(kind: PictureKind, b: Uint8Array, pace: Pace): Promise<PictureResult> {
  if (kind === 'jpx') return cleanJpx(b);
  const steps = planJpeg(b, true); let s = steps.next();
  while (!s.done) { await pace(); s = steps.next(); }
  if (!s.value) return 'unclear';
  return onlyPadding(b, s.value) ? 'same' : applyJpegPlan(b, s.value);
}
/** A line end, zeros or fill bytes around the picture are no reason to write it again. */
const PADDING = new Set([0x00, 0x09, 0x0a, 0x0d, 0x20, 0xff]);
function onlyPadding(b: Uint8Array, p: JpegPlan): boolean {
  return [[0, p.from], ...p.cuts, [p.end, b.length]].every(([a, z]) => z! - a! <= 64 && b.subarray(a, z).every((v) => PADDING.has(v)));
}

// ---------- JPEG 2000 (ISO/IEC 15444-1 annex I, 15444-2 annex M): a list of boxes around a codestream
/** The boxes that say how the picture is shown. Every other one (`xml `, `uuid` with EXIF or XMP, `uinf`, `asoc` with map data, vendor boxes) is emptied. */
const BOX_KEEP = new Set(['jP  ', 'ftyp', 'rreq', 'jp2h', 'jp2c', 'ihdr', 'bpcc', 'colr', 'pclr', 'cmap', 'cdef', 'res ', 'resc', 'resd', 'jpch', 'jplh', 'cgrp', 'opct', 'creg']);
const BOX_OF_BOXES = new Set(['jp2h', 'res ', 'jpch', 'jplh', 'cgrp']);
/** JPEG 2000: what goes is overwritten in place (the box becomes a `free` box of zeros, a comment in the codestream becomes spaces), so no length and no offset in the file changes and the picture data stays where it is. */
function cleanJpx(b: Uint8Array): PictureResult {
  const out = b.slice(); let changed = false; let picture = false;
  const u16 = (i: number) => (b[i]! << 8) | b[i + 1]!; const u32 = (i: number) => ((u16(i) << 16) | u16(i + 2)) >>> 0;
  const wipe = (a: number, z: number, v: number) => { for (let i = a; i < z; i++) if (out[i] !== v) { out[i] = v; changed = true; } };
  /** The comments of the codestream, in its main header and in each tile header, and whatever follows its end. */
  const codestream = (start: number, end: number): void => {
    picture = true; let p = start + 2; let tileEnd = 0;
    while (p + 2 <= end) {
      const m = u16(p);
      if (m === 0xffd9) { wipe(p + 2, end, 0); return; }
      if (m === 0xff93) { if (tileEnd <= p) return; p = tileEnd; continue; } // the data of a tile: on to the next one
      if (m < 0xff00 || p + 4 > end) return;
      const len = u16(p + 2);
      if (m === 0xff90) { const size = p + 10 <= end ? u32(p + 6) : 0; tileEnd = size === 0 ? 0 : p + size; }
      if (m === 0xff64) wipe(p + 6, Math.min(end, p + 2 + len), 0x20);
      if (len < 2) return;
      p += 2 + len;
    }
  };
  const boxes = (start: number, end: number): boolean => {
    for (let p = start; p < end;) {
      if (end - p < 8) { wipe(p, end, 0); return true; }
      let len = u32(p); let head = 8;
      if (len === 1) { if (end - p < 16 || u32(p + 8) !== 0) return false; len = u32(p + 12); head = 16; } else if (len === 0) len = end - p;
      if (len < head) return false;
      const next = Math.min(end, p + len); const type = String.fromCharCode(...b.subarray(p + 4, p + 8));
      if (type === 'jp2c') { if (u16(p + head) !== 0xff4f) return false; codestream(p + head, next); }
      else if (BOX_OF_BOXES.has(type)) { if (!boxes(p + head, next)) return false; }
      else if (!BOX_KEEP.has(type)) { [0x66, 0x72, 0x65, 0x65].forEach((v, k) => wipe(p + 4 + k, p + 5 + k, v)); wipe(p + head, next, 0); }
      p = next;
    }
    return true;
  };
  if (isJpxCodestream(b)) codestream(0, b.length); else if (!isJp2(b) || !boxes(0, b.length)) return 'unclear';
  return !picture ? 'unclear' : changed ? out : 'same';
}
const isJpxCodestream = (b: Uint8Array) => b[0] === 0xff && b[1] === 0x4f && b[2] === 0xff && b[3] === 0x51;
const isJp2 = (b: Uint8Array) => String.fromCharCode(...b.subarray(0, 12)) === '\0\0\0\x0cjP  \r\n\x87\n';

// ---------- what hidden details look like, searched for in the bytes as text (one character a byte). It shares no code with the cleaning above, so it can check it
const SEGMENTS: [string, string][] = [['Exif\0', '\xe1'], ['http://ns.adobe.com/', '\xe1'], ['Photoshop 3.0\0', '\xed']];
const BOXES = ['uuid\xbe\x7a\xcf\xcb\x97\xa9\x42\xe8\x9c\x71\x99\x94\x91\xe3\xaf\xac', 'uuidJpgTiffExif->JP2'];
const WORDS = [...SEGMENTS.map(([name]) => name), ...BOXES, '<x:xmpmeta', '<?xpacket'];
/** Is an EXIF, XMP or IPTC segment of a JPEG, or an EXIF or XMP box of a JPEG 2000 file, anywhere in this text? */
export function hasDetailSegment(text: string): boolean {
  if (BOXES.some((x) => text.includes(x))) return true;
  for (const [name, marker] of SEGMENTS) for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) if (i >= 4 && text[i - 4] === '\xff' && text[i - 3] === marker) return true;
  return false;
}
/** The same for a picture that could not be read: the names alone are enough. */
export const hasDetailWords = (text: string): boolean => WORDS.some((w) => text.includes(w));

/** Do the bytes of a PDF, as they are, hold a picture with something to take out, reachable or not? Also true when a picture cannot be opened here: then nobody can say that it is clean. */
export async function hasPictureDetails(pdf: Uint8Array, pace: Pace = makePace(undefined, () => {})): Promise<boolean> {
  const text = await latin1(pdf, pace); let left = DEFAULT_LIMITS.maxInflatedBytes;
  const re = /(?<!end)stream\r?\n/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index + m[0].length; const end = text.indexOf('endstream', start);
    if (end < 0) break;
    re.lastIndex = end + 9;
    const raw = pdf.subarray(start, end); const chunks: Uint8Array[] = []; let over = false;
    try { new Unzlib((c) => { left -= c.length; if (left < 0) { over = true; throw new RangeError(); } chunks.push(c); }).push(raw, true); } catch { /* not Flate, or over the budget */ }
    if (over) return true;
    await pace();
    const dict = text.slice(Math.max(0, text.lastIndexOf('obj', m.index)), m.index);
    let opened = false;
    for (const b of [raw, chunks.length > 0 ? join(chunks) : null]) {
      const kind: PictureKind | null = b === null ? null : isJp2(b) || isJpxCodestream(b) ? 'jpx' : b[0] === 0xff && b[1] === 0xd8 ? 'jpeg' : null;
      if (b === null || kind === null) continue;
      opened = true;
      const r = await cleanPicture(kind, b, pace);
      if (r instanceof Uint8Array || (r === 'unclear' && hasDetailWords(await latin1(b, pace)))) return true;
    }
    if (!opened && /\/(DCT|JPXDecode)/.test(dict)) return true;
  }
  return false;
}
export function join(chunks: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  return all;
}
