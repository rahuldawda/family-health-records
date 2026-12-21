// STORY-001 AC3 (S5-A7): the PDF of the picked photos: one page per picture in order, a JPEG's bytes as they are, a PNG (with or without transparency) embedded, a WebP going through the lossless converter port, the EXIF turn
// kept as the page rotation, and what cannot be read refused. Synthetic bytes only (real tiny images made here).
import { deflateSync } from 'node:zlib';
import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { buildPhotoPdf, rotationOf } from '../src/upload/pdf-builder.ts';

const be = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const crc = (b: number[]) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return be(~c >>> 0); };
const chunk = (type: string, body: number[]) => { const t = [...type].map((c) => c.charCodeAt(0)); return [...be(body.length), ...t, ...body, ...crc([...t, ...body])]; };
/** a real PNG: colour type 2 (RGB) or 6 (RGBA), 8 bits, every pixel the same */
const png = (w: number, h: number, ctype: 2 | 6) => { const px = ctype === 6 ? 4 : 3; const row = [0, ...Array.from({ length: w * px }, (_, i) => (ctype === 6 && i % 4 === 3 ? 128 : 200))]; const raw = Uint8Array.from(Array.from({ length: h }, () => row).flat());
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [...be(w), ...be(h), 8, ctype, 0, 0, 0]), ...chunk('IDAT', [...deflateSync(raw)]), ...chunk('IEND', [])]); };
/** a tiny real JPEG (1x1, grey) */
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64'));
const none = { webpToPng: vi.fn(async () => null) };
const pages = async (r: { ok: true; bytes: Uint8Array }) => (await PDFDocument.load(r.bytes)).getPages();

describe('STORY-001 AC3 the PDF of the photos', () => {
  it('STORY-001 AC3 a JPEG, an RGB PNG and a PNG with transparency give 3 pages in order, each on an A4 width', async () => {
    const r = await buildPhotoPdf([{ bytes: JPEG, mime: 'image/jpeg' }, { bytes: png(4, 8, 2), mime: 'image/png' }, { bytes: png(6, 3, 6), mime: 'image/png' }], none); expect(r.ok).toBe(true); if (!r.ok) return;
    const p = await pages(r); expect(p).toHaveLength(3); expect(p.map((x) => Math.round(x.getWidth()))).toEqual([595, 595, 595]); expect(p.map((x) => Math.round(x.getHeight()))).toEqual([595, 1190, 298]);
  });
  it('STORY-001 AC3 a PNG with transparency keeps it as a soft mask (it is not flattened or refused)', async () => {
    const r = await buildPhotoPdf([{ bytes: png(4, 4, 6), mime: 'image/png' }], none); if (!r.ok) throw new Error('not built'); expect(new TextDecoder('latin1').decode(r.bytes)).toContain('/SMask');
  });
  it('STORY-001 AC3 the JPEG bytes are inside as they are (DCTDecode)', async () => {
    const r = await buildPhotoPdf([{ bytes: JPEG, mime: 'image/jpeg' }], none); if (!r.ok) throw new Error('not built'); const s = new TextDecoder('latin1').decode(r.bytes); expect(s).toContain('/DCTDecode'); expect(s).toContain(new TextDecoder('latin1').decode(JPEG));
  });
  it('STORY-001 AC3 a WebP goes through the converter port and its PNG is embedded; a converter that fails refuses the set', async () => {
    const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]); const conv = { webpToPng: vi.fn(async () => png(5, 5, 6)) };
    const r = await buildPhotoPdf([{ bytes: JPEG, mime: 'image/jpeg' }, { bytes: webp, mime: 'image/webp' }], conv); expect(r.ok).toBe(true); expect(conv.webpToPng).toHaveBeenCalledTimes(1); expect(conv.webpToPng).toHaveBeenCalledWith(webp);
    expect(await buildPhotoPdf([{ bytes: webp, mime: 'image/webp' }], none)).toEqual({ ok: false });
  });
  it.each([[90], [180], [270]])('STORY-001 AC3 a turn of %i degrees is the page rotation', async (deg) => {
    const r = await buildPhotoPdf([{ bytes: JPEG, mime: 'image/jpeg', rotate: deg }, { bytes: JPEG, mime: 'image/jpeg' }], none); if (!r.ok) throw new Error('not built'); const p = await pages(r); expect(p[0]!.getRotation().angle).toBe(deg); expect(p[1]!.getRotation().angle).toBe(0);
  });
  it('STORY-001 AC3 the EXIF orientations turn as the camera says', () => { expect([1, 2, 3, 6, 8].map(rotationOf)).toEqual([0, 0, 180, 90, 270]); });
  it.each([['text', new TextEncoder().encode('hello'), 'image/jpeg'], ['a broken PNG', Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), 'image/png'], ['a PDF', new TextEncoder().encode('%PDF-1.7'), 'application/pdf']])('STORY-001 AC3 %s is refused', async (_n, bytes, mime) => { expect(await buildPhotoPdf([{ bytes, mime }], none)).toEqual({ ok: false }); });
  it('STORY-001 AC3 no picture is refused, and one bad picture among good ones builds nothing', async () => { expect(await buildPhotoPdf([], none)).toEqual({ ok: false }); expect(await buildPhotoPdf([{ bytes: JPEG, mime: 'image/jpeg' }, { bytes: new Uint8Array(3), mime: 'image/jpeg' }], none)).toEqual({ ok: false }); });
});
