// STORY-001 AC2 and security S5-A6 R8.2: a photo is stored without its EXIF, XMP, IPTC, comments and GPS, and without being re-encoded: the pixels are copied byte for byte and only the metadata segments of the
// container are left out. JPEG (APPn segments other than JFIF, ICC and Adobe colour, and comments), PNG (text, EXIF and time chunks) and WebP (EXIF and XMP chunks, with the flags cleared). Pure: bytes in, bytes out,
// `{ ok: false }` for anything that is not well formed, never throws.
export type CleanedImage = { ok: true; bytes: Uint8Array } | { ok: false };
const FAIL: CleanedImage = { ok: false };

/** JPEG: keep APP0 (JFIF), APP2 (ICC profile) and APP14 (Adobe colour transform, without which some files change colour); drop every other APPn and every comment. Stops at the scan, which is copied as it is. */
export function cleanJpeg(b: Uint8Array): CleanedImage {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return FAIL;
  const parts: Uint8Array[] = [Uint8Array.of(0xff, 0xd8)]; let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return FAIL;
    while (b[i] === 0xff && i < b.length) i++; // fill bytes
    const marker = b[i++]!;
    if (marker === 0xd9) { parts.push(Uint8Array.of(0xff, 0xd9)); return join(parts); }
    if (marker === 0xda) { parts.push(b.subarray(i - 2)); return join(parts); } // start of scan: the rest is the image
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { parts.push(Uint8Array.of(0xff, marker)); continue; } // markers with no length
    if (i + 2 > b.length) return FAIL;
    const len = (b[i]! << 8) | b[i + 1]!;
    if (len < 2 || i + len > b.length) return FAIL;
    const seg = b.subarray(i - 2, i + len);
    // APP2 holds the ICC profile and also other data (FlashPix, MPF): it stays only when it says ICC_PROFILE; APP14 is the Adobe colour transform and stays
    const dropped = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe;
    const icc = marker === 0xe2 && String.fromCharCode(...b.subarray(i + 2, i + 2 + 11)) === 'ICC_PROFILE';
    if (!dropped || icc) parts.push(seg);
    i += len;
  }
  return FAIL;
}
function join(parts: Uint8Array[]): CleanedImage {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return { ok: true, bytes: out };
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
/** PNG: copy every chunk except the text, EXIF and time chunks (their CRCs go with them). */
export function cleanPng(b: Uint8Array): CleanedImage {
  if (b.length < 20 || !PNG_SIG.every((v, i) => b[i] === v)) return FAIL;
  const parts: Uint8Array[] = [b.subarray(0, 8)]; let i = 8; let sawEnd = false;
  while (i + 12 <= b.length) {
    const len = ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
    const type = String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!);
    const end = i + 12 + len;
    if (end > b.length) return FAIL;
    if (!PNG_DROP.has(type)) parts.push(b.subarray(i, end));
    i = end;
    if (type === 'IEND') { sawEnd = true; break; }
  }
  if (!sawEnd) return FAIL;
  return join(parts);
}

/** WebP: a RIFF container; drop the EXIF and XMP chunks, clear their flags in VP8X, and write the new size. */
export function cleanWebp(b: Uint8Array): CleanedImage {
  const tag = (o: number) => String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!);
  if (b.length < 20 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return FAIL;
  const parts: Uint8Array[] = []; let i = 12;
  while (i + 8 <= b.length) {
    const type = tag(i); const len = (b[i + 4]! | (b[i + 5]! << 8) | (b[i + 6]! << 16) | (b[i + 7]! << 24)) >>> 0; const padded = len + (len & 1); const end = i + 8 + padded;
    if (end > b.length) return FAIL;
    if (type === 'EXIF' || type === 'XMP ') { i = end; continue; }
    const chunk = b.slice(i, end);
    if (type === 'VP8X' && chunk.length >= 18) chunk[8] = chunk[8]! & ~(0x08 | 0x04); // the EXIF (0x08) and XMP (0x04) flags
    parts.push(chunk); i = end;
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
