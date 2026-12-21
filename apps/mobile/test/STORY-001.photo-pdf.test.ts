// STORY-001 AC3 (S5-A7): the PDF of the picked photos is written with the pictures' own bytes: one page per picture, in order, a JPEG as it is, a PNG's data as it is, the EXIF turn kept as the page turn, and what cannot be
// carried unchanged (WebP, a PNG with transparency, CMYK) refused. Synthetic bytes only.
import { describe, expect, it } from 'vitest';
import { buildPhotoPdf, rotationOf } from '../src/upload/pdf-builder.ts';

const jpeg = (w: number, h: number, comps = 3, tag = 0) => Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, h >> 8, h & 255, w >> 8, w & 255, comps, 0x01, 0x11, 0x00, 0xff, 0xda, 0x00, 0x02, tag, 0xff, 0xd9]);
const be = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (type: string, body: number[]) => [...be(body.length), ...[...type].map((c) => c.charCodeAt(0)), ...body, 0, 0, 0, 0];
const png = (w: number, h: number, ctype: number, depth = 8, interlace = 0, plte = false) => Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [...be(w), ...be(h), depth, ctype, 0, 0, interlace]), ...(plte ? chunk('PLTE', [1, 2, 3, 4, 5, 6]) : []), ...chunk('IDAT', [1, 2, 3, 4]), ...chunk('IEND', [])]);
const text = (b: Uint8Array) => new TextDecoder('latin1').decode(b);
const ok = (r: ReturnType<typeof buildPhotoPdf>) => { if (!r.ok) throw new Error('not built'); return text(r.bytes); };

describe('STORY-001 AC3 the PDF of the photos', () => {
  it('STORY-001 AC3 three pictures give a PDF of 3 pages in the given order, with valid xref offsets', () => {
    const r = buildPhotoPdf([{ bytes: jpeg(100, 200, 3, 1), mime: 'image/jpeg' }, { bytes: jpeg(300, 100, 3, 2), mime: 'image/jpeg' }, { bytes: png(50, 50, 2), mime: 'image/png' }]); const s = ok(r); if (!r.ok) return;
    expect(s.startsWith('%PDF-1.4')).toBe(true); expect(s).toContain('/Count 3'); expect(s).toContain('/Kids [3 0 R 6 0 R 9 0 R]');
    const xref = Number(/startxref\n(\d+)\n%%EOF/.exec(s)![1]); expect(s.slice(xref, xref + 4)).toBe('xref');
    const offs = [...s.slice(xref).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1])); expect(offs).toHaveLength(11);
    offs.forEach((o, k) => expect(s.slice(o, o + `${k + 1} 0 obj`.length), `object ${k + 1}`).toBe(`${k + 1} 0 obj`));
  });
  it('STORY-001 AC3 the JPEG bytes are inside unchanged, and the page keeps the picture\'s shape on an A4 width', () => {
    const j = jpeg(100, 200, 3, 7); const s = ok(buildPhotoPdf([{ bytes: j, mime: 'image/jpeg' }]));
    expect(s).toContain(text(j)); expect(s).toContain('/Width 100 /Height 200'); expect(s).toContain('/MediaBox [0 0 595 1190]'); expect(s).toContain('/DCTDecode');
  });
  it('STORY-001 AC3 a PNG keeps its own compressed data with the predictor of PNG; a palette PNG gets its colour table', () => {
    expect(ok(buildPhotoPdf([{ bytes: png(10, 20, 2), mime: 'image/png' }]))).toMatch(/\/FlateDecode \/DecodeParms << \/Predictor 15 \/Colors 3 \/BitsPerComponent 8 \/Columns 10 >>/);
    expect(ok(buildPhotoPdf([{ bytes: png(10, 20, 3, 8, 0, true), mime: 'image/png' }]))).toContain('[/Indexed /DeviceRGB 1 <010203040506>]');
  });
  it.each([[90, ' /Rotate 90'], [180, ' /Rotate 180'], [270, ' /Rotate 270'], [0, ''], [45, '']])('STORY-001 AC3 a turn of %i degrees is the page turn', (deg, want) => {
    const s = ok(buildPhotoPdf([{ bytes: jpeg(10, 10), mime: 'image/jpeg', rotate: deg }])); expect(s.includes(' /Rotate'), String(deg)).toBe(want !== ''); if (want) expect(s).toContain(want);
  });
  it('STORY-001 AC3 the EXIF orientations turn as the camera says', () => { expect([1, 2, 3, 6, 8].map(rotationOf)).toEqual([0, 0, 180, 90, 270]); });
  it.each([['a WebP', new Uint8Array(40), 'image/webp'], ['a PNG with transparency', png(5, 5, 6), 'image/png'], ['a PNG with grey and alpha', png(5, 5, 4), 'image/png'], ['an interlaced PNG', png(5, 5, 2, 8, 1), 'image/png'], ['a CMYK JPEG', jpeg(5, 5, 4), 'image/jpeg'], ['a JPEG with no frame', Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg'], ['text', new TextEncoder().encode('hello'), 'image/jpeg'], ['a PDF', new TextEncoder().encode('%PDF-1.7'), 'application/pdf']])('STORY-001 AC3 %s is refused, not redrawn', (_n, bytes, mime) => {
    expect(buildPhotoPdf([{ bytes, mime }])).toEqual({ ok: false });
  });
  it('STORY-001 AC3 no picture is refused, and one bad picture among good ones builds nothing', () => { expect(buildPhotoPdf([])).toEqual({ ok: false }); expect(buildPhotoPdf([{ bytes: jpeg(5, 5), mime: 'image/jpeg' }, { bytes: new Uint8Array(3), mime: 'image/jpeg' }])).toEqual({ ok: false }); });
});
