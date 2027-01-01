// STORY-001 AC2 and security S5-A6 R8.2: a photo is stored without its EXIF, XMP, IPTC, comments and GPS, and without being re-encoded: the pixels are copied byte for byte and only the metadata segments of the
// container are left out. JPEG (APPn segments other than JFIF, ICC and Adobe colour, and comments), PNG (text, EXIF and time chunks) and WebP (EXIF and XMP chunks, with the flags cleared). Pure: bytes in, bytes out,
// `{ ok: false }` for anything that is not well formed, never throws.
export type CleanedImage = { ok: true; bytes: Uint8Array } | { ok: false };
const FAIL: CleanedImage = { ok: false };

/** What a JPEG keeps of its application segments, by the name each one starts with: JFIF, the ICC profile, and the Adobe colour transform (without it some files change colour). Every other one is dropped, and so is every comment. */
const APP_KEEP: Record<number, string> = { 0xe0: 'JFIF', 0xe2: 'ICC_PROFILE', 0xee: 'Adobe' };
const isApp = (m: number) => (m >= 0xe0 && m <= 0xef) || m === 0xfe;
function isHidden(b: Uint8Array, at: number, m: number): boolean {
  const name = APP_KEEP[m];
  return isApp(m) && (name === undefined || String.fromCharCode(...b.subarray(at + 4, at + 4 + name.length)) !== name);
}
/** The next 0xFF that starts a marker (not a stuffed 0xFF00, not a fill byte), or -1. */
function nextMarker(b: Uint8Array, from: number): number {
  for (let i = b.indexOf(0xff, from); i >= 0 && i + 1 < b.length; i = b.indexOf(0xff, i)) { if (b[i + 1] === 0xff) i++; else if (b[i + 1] === 0) i += 2; else return i; }
  return -1;
}
/** A frame, a table or a scan. */
const hasPictureSegment = (b: Uint8Array) => b.some((v, k) => v === 0xff && b[k + 1]! >= 0xc0 && b[k + 1]! <= 0xdd && !(b[k + 1]! >= 0xd0 && b[k + 1]! <= 0xd9));
const DETAIL_WORDS = ['Exif\0\0', 'http://ns.adobe.com/', 'Photoshop 3.0'].map((w) => Uint8Array.from(w, (c) => c.charCodeAt(0)));
/** The words that EXIF, XMP and IPTC start with, in bytes that belong to no segment: such a block whose marker is damaged. */
const hasDetailStart = (b: Uint8Array) => b.some((v, k) => DETAIL_WORDS.some((w) => v === w[0] && w.every((c, n) => b[k + n] === c)));
/** More pieces to cut out than any camera or scanner writes (a few dozen): each one costs memory, so a file made of them is not read. For PNG and WebP: more pieces to keep. */
const MAX_CUTS = 10_000;
/** The bytes of a JPEG that stay: from `from` to `end`, without `cuts`. */
export interface JpegPlan { from: number; end: number; cuts: [number, number][] }
/**
 * JPEG: drop every APPn but the three above and every comment, before the scan and between the scans of a progressive file. The image ends at its FIRST end-of-image marker: whatever follows (a second image of a
 * multi-picture file with its own EXIF, a gain map with XMP, a maker's trailer) is not kept. Inside the entropy-coded data every 0xFF is followed by 0x00, a restart marker or a fill byte, so the first 0xFFD9 outside
 * a segment is the end. null: not well formed. 'crowded': over MAX_CUTS. A generator, so a caller can hand control back between steps.
 * `tolerant` is for a picture inside a PDF, which viewers show with small faults: bytes before the start or after a dropped segment are dropped, and a missing end is allowed. Whatever could make it drop a part of the
 * picture (a second start marker, no scan, a length that does not fit) is null: then the caller decides, and nothing is guessed.
 */
export function* planJpeg(b: Uint8Array, tolerant = false): Generator<void, JpegPlan | null | 'crowded'> {
  const sizeAt = (i: number) => (b[i + 2]! << 8) | b[i + 3]!;
  let from = 0; let steps = 0;
  if (tolerant) { from = b.indexOf(0xff); while (from >= 0 && b[from + 1] !== 0xd8) from = b.indexOf(0xff, from + 1); if (from < 0) return null; } else if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const cuts: [number, number][] = [];
  const cut = (a: number, z: number) => { const last = cuts[cuts.length - 1]; if (last && last[1] === a) last[1] = z; else if (z > a) cuts.push([a, z]); };
  let i = from + 2; let hidden = -1; // where the segment just before `i` starts, when it is one that goes
  // the segments before the first scan
  for (;;) {
    if ((++steps & 1023) === 0) yield;
    let at = i;
    if (tolerant) {
      at = nextMarker(b, i); if (at < 0) return null;
      // loose bytes: after a segment that stays they stay too (its length may be wrong, and they may be tables); after one that goes they go, unless a part of the picture is in there
      if (at > i && hidden < 0) { if (hasDetailStart(b.subarray(i, at))) return null; i = at; } else if (at > i && hasPictureSegment(b.subarray(hidden, at))) return null;
    }
    if (at + 1 >= b.length || b[at] !== 0xff) return null;
    while (b[at + 1] === 0xff) at++; // fill bytes
    cut(i, at); i = at;
    if (cuts.length > MAX_CUTS) return 'crowded';
    const m = b[i + 1]!;
    if (m === 0xd9) return tolerant ? null : { from, end: i + 2, cuts };
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { if (tolerant && m === 0xd8) return null; i += 2; hidden = -1; continue; } // markers with no length
    if (i + 4 > b.length) return null;
    const len = sizeAt(i);
    if (len < 2 || i + 2 + len > b.length) return null;
    if (m === 0xda) break; // start of scan
    hidden = isHidden(b, i, m) ? i : -1;
    if (hidden >= 0) cut(i, i + 2 + len);
    i += 2 + len;
  }
  // the scan or scans, up to the first end-of-image marker
  let j = i; let sosHeader = true;
  for (;;) {
    if (sosHeader) { j += 2 + sizeAt(j); sosHeader = false; } // past the scan header
    for (;;) { // entropy-coded data
      if ((++steps & 1023) === 0) yield;
      j = b.indexOf(0xff, j);
      if (j < 0) { j = b.length; break; }
      const n = b[j + 1];
      if (n === 0x00 || (n !== undefined && n >= 0xd0 && n <= 0xd7) || (tolerant && n !== undefined && n < 0xc0)) { j += 2; continue; }
      if (n === 0xff) { j++; continue; }
      break;
    }
    if (j + 1 >= b.length) return tolerant ? { from, end: b.length, cuts } : null; // no end of image
    const m = b[j + 1]!;
    if (m === 0xd9) return { from, end: j + 2, cuts };
    const len = j + 4 > b.length ? 0 : sizeAt(j); const next = j + 2 + len;
    if (len < 2 || next > b.length) return tolerant && !isApp(m) && m !== 0xd8 ? { from, end: b.length, cuts } : null;
    if (tolerant && m === 0xd8) return null;
    if (isHidden(b, j, m)) {
      if (tolerant && next < b.length && !(b[next] === 0xff && b[next + 1]! >= 0xc0)) return null; // no segment after all: damaged picture data that looks like one
      cut(j, next); if (cuts.length > MAX_CUTS) return 'crowded';
    }
    if (m === 0xda) sosHeader = true; else j = next;
  }
}
/** The bytes a plan keeps. A picture without its end-of-image marker stays without one: PDF.js draws the last blocks of a picture that was cut off differently when a marker is added. */
export function applyJpegPlan(b: Uint8Array, p: JpegPlan): Uint8Array {
  const parts: Uint8Array[] = []; let at = p.from;
  for (const [a, z] of p.cuts) { parts.push(b.subarray(at, a)); at = z; }
  parts.push(b.subarray(at, p.end));
  return joined(parts);
}
export function cleanJpeg(b: Uint8Array): CleanedImage {
  const steps = planJpeg(b); let s = steps.next();
  while (!s.done) s = steps.next();
  return typeof s.value === 'object' && s.value ? { ok: true, bytes: applyJpegPlan(b, s.value) } : FAIL;
}
function joined(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const join = (parts: Uint8Array[]): CleanedImage => ({ ok: true, bytes: joined(parts) });

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The chunks a PNG keeps: the image and what is needed to show it (colour, transparency, size, animation). Everything else is dropped, whatever it is called: text, EXIF, time, C2PA manifests, vendor chunks. */
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']);
/** PNG: copy only the chunks of the allow-list (their CRCs go with them); nothing after IEND. */
export function cleanPng(b: Uint8Array): CleanedImage {
  if (b.length < 20 || !PNG_SIG.every((v, i) => b[i] === v)) return FAIL;
  const keep: [number, number][] = [[0, 8]]; let i = 8; let sawEnd = false; // chunks that follow each other are one piece: a big photo has thousands of IDATs
  while (i + 12 <= b.length) {
    const len = ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
    const type = String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!);
    const end = i + 12 + len;
    if (end > b.length) return FAIL;
    if (PNG_KEEP.has(type)) { const last = keep[keep.length - 1]!; if (last[1] === i) last[1] = end; else keep.push([i, end]); }
    if (keep.length > MAX_CUTS) return FAIL;
    i = end;
    if (type === 'IEND') { sawEnd = true; break; }
  }
  if (!sawEnd) return FAIL;
  return join(keep.map(([a, z]) => b.subarray(a, z)));
}

/** The chunks a WebP keeps: the picture (lossy, lossless, alpha, animation frames) and its colour profile. EXIF, XMP and every unknown chunk are dropped. */
const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
/** WebP: a RIFF container; keep only the chunks of the allow-list, clear the EXIF and XMP flags in VP8X, ignore bytes past the RIFF size, and write the new size. */
export function cleanWebp(b: Uint8Array): CleanedImage {
  const tag = (o: number) => String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!);
  if (b.length < 20 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return FAIL;
  const parts: Uint8Array[] = []; let i = 12;
  const riffEnd = Math.min(b.length, 8 + ((b[4]! | (b[5]! << 8) | (b[6]! << 16) | (b[7]! << 24)) >>> 0));
  while (i + 8 <= riffEnd) {
    const type = tag(i); const len = (b[i + 4]! | (b[i + 5]! << 8) | (b[i + 6]! << 16) | (b[i + 7]! << 24)) >>> 0; const padded = len + (len & 1); const end = i + 8 + padded;
    if (end > riffEnd) return FAIL;
    if (!WEBP_KEEP.has(type)) { i = end; continue; }
    const chunk = b.slice(i, end);
    if (type === 'VP8X' && chunk.length >= 18) chunk[8] = chunk[8]! & ~(0x08 | 0x04); // the EXIF (0x08) and XMP (0x04) flags
    parts.push(chunk); i = end;
    if (parts.length > MAX_CUTS) return FAIL;
  }
  const size = 4 + parts.reduce((n, p) => n + p.length, 0);
  const head = new Uint8Array(12); head.set([0x52, 0x49, 0x46, 0x46, size & 255, (size >> 8) & 255, (size >> 16) & 255, (size >>> 24) & 255, 0x57, 0x45, 0x42, 0x50]);
  return join([head, ...parts]);
}

export function cleanImageBytes(bytes: Uint8Array, mime: string): CleanedImage {
  try {
    if (mime === 'image/jpeg') return cleanJpeg(bytes);
    if (mime === 'image/png') return cleanPng(bytes);
    if (mime === 'image/webp') return cleanWebp(bytes);
  } catch { /* a malformed file is refused below */ }
  return FAIL;
}

/** The EXIF orientation of a JPEG (1 to 8), or 1 when there is none: a phone photo may be stored sideways with this tag saying how to turn it. */
export function jpegOrientation(b: Uint8Array): number {
  try {
    let i = 2;
    while (i + 4 < b.length && b[0] === 0xff && b[1] === 0xd8) {
      if (b[i] !== 0xff) return 1;
      const marker = b[i + 1]!; const len = (b[i + 2]! << 8) | b[i + 3]!;
      if (marker === 0xda) return 1;
      if (marker === 0xe1 && String.fromCharCode(...b.subarray(i + 4, i + 8)) === 'Exif') {
        const t = i + 10; const le = b[t] === 0x49; const u16 = (o: number) => (le ? b[t + o]! | (b[t + o + 1]! << 8) : (b[t + o]! << 8) | b[t + o + 1]!);
        const u32 = (o: number) => (le ? (b[t + o]! | (b[t + o + 1]! << 8) | (b[t + o + 2]! << 16) | (b[t + o + 3]! << 24)) >>> 0 : ((b[t + o]! << 24) | (b[t + o + 1]! << 16) | (b[t + o + 2]! << 8) | b[t + o + 3]!) >>> 0);
        const ifd = u32(4); const n = u16(ifd);
        for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; } }
        return 1;
      }
      i += 2 + len;
    }
  } catch { /* unreadable tag: treat as upright */ }
  return 1;
}
