// STORY-001 AC2, security S5-A6 R8.2 (unit, non-protected): the lossless clean of a photo: EXIF, XMP, IPTC, comments and GPS are left out; the pixels are the same bytes.
import { describe, expect, it } from 'vitest';
import { cleanImageBytes, jpegOrientation } from '../src/extraction/image-clean.ts';

const enc = (s: string) => Array.from(new TextEncoder().encode(s));
const seg = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const SCAN = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x12, 0x34, 0x56, 0xff, 0xd9];
const jfif = seg(0xe0, [...enc('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const exif = seg(0xe1, [...enc('Exif'), 0, 0, ...enc('GPSLatitude GPS-CANARY-LAT')]);
const jpeg = (...parts: number[][]) => Uint8Array.from([0xff, 0xd8, ...parts.flat(), ...SCAN]);
const text = (b: Uint8Array) => String.fromCharCode(...b);

describe('STORY-001 R8.2 a JPEG is cleaned without being re-encoded', () => {
  it('STORY-001 R8.2 EXIF with GPS, an XMP block, an IPTC block and a comment are gone; JFIF stays; the scan is copied byte for byte', () => {
    const src = jpeg(exif, seg(0xe1, enc('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>XMP-CANARY</x:xmpmeta>')), jfif, seg(0xed, enc('Photoshop 3.0 IPTC-CANARY')), seg(0xfe, enc('COMMENT-CANARY')));
    const r = cleanImageBytes(src, 'image/jpeg'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect([r.bytes[0], r.bytes[1]]).toEqual([0xff, 0xd8]); expect(text(r.bytes)).not.toMatch(/Exif|GPS|XMP|IPTC|COMMENT/);
    expect(text(r.bytes)).toContain('JFIF'); expect(Array.from(r.bytes.slice(-SCAN.length))).toEqual(SCAN); expect(r.bytes.length).toBeLessThan(src.length);
  });
  it('STORY-001 R8.2 the ICC profile and the Adobe colour marker are kept (without them the colours change)', () => {
    const icc = seg(0xe2, [...enc('ICC_PROFILE'), 0, 1, 1, 9, 9]); const adobe = seg(0xee, [...enc('Adobe'), 0, 100, 0, 0, 0, 0, 1]);
    const r = cleanImageBytes(jpeg(jfif, icc, adobe), 'image/jpeg'); expect(r.ok && text(r.bytes)).toContain('ICC_PROFILE'); expect(r.ok && text(r.bytes)).toContain('Adobe');
  });
  it('STORY-001 R8.2 a file that is not well formed is refused, not guessed', () => {
    expect(cleanImageBytes(Uint8Array.of(1, 2, 3, 4), 'image/jpeg')).toEqual({ ok: false });
    expect(cleanImageBytes(Uint8Array.of(0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2), 'image/jpeg')).toEqual({ ok: false });
  });
  it('STORY-001 R8.2 the EXIF orientation is read before the tag is dropped (1 when there is none)', () => {
    const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    expect(jpegOrientation(jpeg(seg(0xe1, [...enc('Exif'), 0, 0, ...tiff])))).toBe(6); expect(jpegOrientation(jpeg(jfif))).toBe(1);
  });
});

describe('STORY-001 R8.2 a JPEG ends at its first end-of-image marker (security M-A6-1)', () => {
  it('STORY-001 R8.2 a second image with EXIF and GPS after the first, a gain map and a maker trailer are not copied: the output ends at the first EOI', () => {
    const second = [0xff, 0xd8, ...seg(0xe1, [...enc('Exif'), 0, 0, ...enc('GPSLatitude GPS-CANARY-SECOND')]), ...SCAN];
    const trailer = enc('SEFHSEFT-CANARY maker trailer');
    const src = Uint8Array.from([...jpeg(jfif), ...second, ...trailer]);
    const r = cleanImageBytes(src, 'image/jpeg'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(text(r.bytes)).not.toMatch(/Exif|GPS|SEFH|CANARY/); expect(Array.from(r.bytes.slice(-2))).toEqual([0xff, 0xd9]);
    expect(Array.from(r.bytes)).toEqual(Array.from(jpeg(jfif))); // the first image only, byte for byte
    expect(r.bytes.filter((v, k, a) => v === 0xd8 && a[k - 1] === 0xff)).toHaveLength(1);
  });
  it('STORY-001 R8.2 a progressive file with several scans keeps all of them, and a quantisation table that holds FF D9 does not end it early; metadata between the scans is dropped', () => {
    const dqt = seg(0xdb, [0, 1, 2, 0xff, 0xd9, 4]); const dht = seg(0xc4, [0, 1, 2, 3]);
    const scan1 = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
    const scan2 = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x77, 0x88];
    const src = Uint8Array.from([0xff, 0xd8, ...jfif, ...dqt, ...scan1, ...dht, ...seg(0xe1, enc('Exif\0\0GPS-CANARY-MID')), ...scan2, 0xff, 0xd9, ...enc('TRAILER-CANARY')]);
    const r = cleanImageBytes(src, 'image/jpeg'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(text(r.bytes)).not.toMatch(/Exif|GPS|TRAILER/); expect(text(r.bytes)).toContain(String.fromCharCode(...dht)); expect(text(r.bytes)).toContain(String.fromCharCode(...scan2));
    expect(Array.from(r.bytes.slice(-2))).toEqual([0xff, 0xd9]); expect(r.bytes.length).toBe(src.length - seg(0xe1, enc('Exif\0\0GPS-CANARY-MID')).length - enc('TRAILER-CANARY').length);
  });
  it('STORY-001 R8.2 a file with no end-of-image is refused, not guessed', () => {
    expect(cleanImageBytes(Uint8Array.from([0xff, 0xd8, ...jfif, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 1, 2, 3]), 'image/jpeg')).toEqual({ ok: false });
  });
});

describe('STORY-001 R8.2 PNG and WebP', () => {
  const chunk = (type: string, body: number[]) => [(body.length >> 24) & 255, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255, ...enc(type), ...body, 0, 0, 0, 0];
  const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  it('STORY-001 R8.2 a PNG loses its text, EXIF and time chunks and keeps the image chunks', () => {
    const src = Uint8Array.from([...SIG, ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]), ...chunk('tEXt', enc('Comment\0TEXT-CANARY')), ...chunk('eXIf', enc('GPS-CANARY')), ...chunk('tIME', [7, 0xe9, 1, 1, 0, 0, 0]), ...chunk('IDAT', [1, 2, 3]), ...chunk('IEND', [])]);
    const r = cleanImageBytes(src, 'image/png'); expect(r.ok).toBe(true); if (!r.ok) return; expect(text(r.bytes)).not.toMatch(/TEXT-CANARY|GPS-CANARY|tEXt|eXIf|tIME/); expect(text(r.bytes)).toMatch(/IHDR[\s\S]*IDAT[\s\S]*IEND/);
  });
  it('STORY-001 R8.2 a PNG keeps an allow-list: a C2PA manifest (caBX), a vendor chunk and bytes after IEND are dropped', () => {
    const src = Uint8Array.from([...SIG, ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]), ...chunk('caBX', enc('C2PA-CANARY location and time')), ...chunk('vpAg', enc('VENDOR-CANARY')), ...chunk('sRGB', [0]), ...chunk('IDAT', [1, 2, 3]), ...chunk('IEND', []), ...enc('AFTER-IEND-CANARY')]);
    const r = cleanImageBytes(src, 'image/png'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(text(r.bytes)).not.toMatch(/C2PA|VENDOR|AFTER-IEND|caBX|vpAg/); expect(text(r.bytes)).toMatch(/IHDR[\s\S]*sRGB[\s\S]*IDAT[\s\S]*IEND/);
  });
  it('STORY-001 R8.2 a WebP keeps an allow-list: an unknown chunk (C2PA) and bytes past the RIFF size are dropped', () => {
    const w = (type: string, body: number[]) => [...enc(type), body.length & 255, (body.length >> 8) & 255, 0, 0, ...body, ...(body.length & 1 ? [0] : [])];
    const rest = [...w('VP8 ', [1, 2, 3, 4]), ...w('C2PA', enc('C2PA-CANARY')), ...w('ICCP', [5, 6])]; const size = 4 + rest.length;
    const src = Uint8Array.from([...enc('RIFF'), size & 255, (size >> 8) & 255, 0, 0, ...enc('WEBP'), ...rest, ...enc('PAST-RIFF-CANARY')]);
    const r = cleanImageBytes(src, 'image/webp'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(text(r.bytes)).not.toMatch(/C2PA|PAST-RIFF/); expect(text(r.bytes)).toContain('ICCP'); expect(r.bytes[4]! | (r.bytes[5]! << 8)).toBe(r.bytes.length - 8);
  });
  it('STORY-001 R8.2 a WebP loses its EXIF and XMP chunks, the flags are cleared and the size is right', () => {
    const w = (type: string, body: number[]) => [...enc(type), body.length & 255, (body.length >> 8) & 255, 0, 0, ...body, ...(body.length & 1 ? [0] : [])];
    const vp8x = w('VP8X', [0x2c, 0, 0, 0, 1, 0, 0, 1, 0, 0]); const rest = [...vp8x, ...w('VP8 ', [1, 2, 3, 4]), ...w('EXIF', enc('GPS-CANARY')), ...w('XMP ', enc('XMP-CANARY'))];
    const size = 4 + rest.length; const src = Uint8Array.from([...enc('RIFF'), size & 255, (size >> 8) & 255, 0, 0, ...enc('WEBP'), ...rest]);
    const r = cleanImageBytes(src, 'image/webp'); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(text(r.bytes)).not.toMatch(/GPS-CANARY|XMP-CANARY|EXIF|XMP /); expect(r.bytes[20]! & 0x0c).toBe(0); expect(r.bytes[4]! | (r.bytes[5]! << 8)).toBe(r.bytes.length - 8);
  });
  it('STORY-001 R8.2 the wrong container for the type is refused', () => { expect(cleanImageBytes(Uint8Array.from(SIG), 'image/webp')).toEqual({ ok: false }); expect(cleanImageBytes(Uint8Array.of(1), 'image/gif')).toEqual({ ok: false }); });
});
