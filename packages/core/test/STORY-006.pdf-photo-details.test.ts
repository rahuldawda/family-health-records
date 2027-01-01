// STORY-006 AC8 (policy.what.p3: "the app removes hidden details from the file, such as where a photo was taken"): the EXIF, XMP, IPTC, GPS and comments INSIDE the pictures of a PDF are taken out by the strip, with the
// pixels, the text, the pages and the rotation as they were. Modules under test: packages/core/src/pdf/strip.ts, pictures.ts, extraction/optimise.ts.
// The pictures are synthetic: 24 by 16 pixels of two gradients, drawn by a script, encoded once and written here as text; the details are added below. The output is judged by this file's own JPEG reader and by PDF.js.
import { resolve } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { PDFDocument, PDFHexString, PDFName, degrees, type PDFRawStream, type PDFRef } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { cleanJpeg, cleanPng, cleanWebp } from '../src/extraction/image-clean.ts';
import { optimiseDigital } from '../src/extraction/optimise.ts';
import { stripActiveContent } from '../src/pdf/strip.ts';
import { containsBytes, count, inspect, segments, stringsIn, view } from './helpers/pdf-scan.ts';

const PICTURES = {
  BASELINE: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlYbRP8ipYdP8A9mt2HT/ar8On+1cmNzeeItzW0OfA4+3UwodP/wBmiush0/2oryZY3Xc+oo5h7u5//9k=',
  PROGRESSIVE: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wgARCAAQABgDASIAAhEBAxEB/8QAGAAAAwEBAAAAAAAAAAAAAAAAAAQFAgP/xAAWAQEBAQAAAAAAAAAAAAAAAAADBAX/2gAMAwEAAhADEAAAAZWn+4miViTU/8QAFxAAAwEAAAAAAAAAAAAAAAAAAAEDAv/aAAgBAQABBQJZFMUxTFMUz//EABgRAAIDAAAAAAAAAAAAAAAAAAADAgQh/9oACAEDAQE/AUPIWMP/xAAYEQADAQEAAAAAAAAAAAAAAAAAAQMEMf/aAAgBAgEBPwG2t06Ox//EABQQAQAAAAAAAAAAAAAAAAAAACD/2gAIAQEABj8CX//EABcQAAMBAAAAAAAAAAAAAAAAAAABYSD/2gAIAQEAAT8hWSJYq//aAAwDAQACAAMAAAAQWC//xAAXEQEAAwAAAAAAAAAAAAAAAAAAEUFR/9oACAEDAQE/EIbaH//EABcRAAMBAAAAAAAAAAAAAAAAAAARITH/2gAIAQIBAT8QXRCun//EABgQAAIDAAAAAAAAAAAAAAAAAABhARDw/9oACAEBAAE/EM4sBAgQf//Z',
  CMYK: '/9j/7gAOQWRvYmUAZAAAAAAA/9sAQwANCQoLCggNCwoLDg4NDxMgFRMSEhMnHB4XIC4pMTAuKS0sMzpKPjM2RjcsLUBXQUZMTlJTUjI+WmFaUGBKUVJP/8AAFAgAEAAYBEMRAE0RAFkRAEsRAP/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/aAA4EQwBNAFkASwAAPwDhtL7VyP8AYn+xWl/wlmhf8/3/AJCf/CvTq7HS+1H9if7FeY0V2Ol9qP7E/wBiiivHdL7V6T/Yn+xRRXY6X2o/sT/YoorsdL7Uf2J/sUUV/9k=',
  JP2: 'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAEAAAABgAAwcHAAAAAAAPY29scgEAAAAAABAAAACmanAyY/9P/1EALwAAAAAAGAAAABAAAAAAAAAAAAAAABgAAAAQAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAAEEBAAB/1wAB0BASEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAAKwAB/5PdIBFq2BICVR1Q3DASjpl0wHnJgBPd+uOcKoCAgP/Z',
};
const picture = (name: keyof typeof PICTURES) => Uint8Array.from(Buffer.from(PICTURES[name], 'base64'));
const enc = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));
const cat = (...p: Uint8Array[]) => Uint8Array.from(Buffer.concat(p));
const at = (b: Uint8Array, s: string) => Buffer.from(b).indexOf(Buffer.from(s, 'latin1'));

// ---------- the details, as a phone or a scanner writes them
const seg = (marker: number, body: Uint8Array) => cat(Uint8Array.of(0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255), body);
const be16 = (...v: number[]) => v.flatMap((n) => [n >> 8, n & 255]); const be32 = (...v: number[]) => v.flatMap((n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
/** A real EXIF block: orientation 6 (a quarter turn) and a GPS directory with a made-up place, 12 deg 34' N. */
const EXIF = seg(0xe1, cat(enc('Exif\0\0MM\0*'), Uint8Array.from([
  ...be32(8), ...be16(2), ...be16(0x0112, 3), ...be32(1), ...be16(6, 0), ...be16(0x8825, 4), ...be32(1, 38), ...be32(0),
  ...be16(2), ...be16(1, 2), ...be32(2), 0x4e, 0, 0, 0, ...be16(2, 5), ...be32(3, 68), ...be32(0), ...be32(12, 1, 34, 1, 0, 1)]), enc('GPS-CANARY')));
const XMP_TEXT = '<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/">XMP-CANARY</x:xmpmeta>';
const XMP = seg(0xe1, enc(`http://ns.adobe.com/xap/1.0/\0${XMP_TEXT}`));
const IPTC = seg(0xed, enc('Photoshop 3.0\0' + '8BIM\x04\x04IPTC-CANARY'));
const COMMENT = seg(0xfe, enc('COMMENT-CANARY'));
const MAKER = seg(0xe5, enc('MAKER-CANARY'));
const MPF = seg(0xe2, enc('MPF\0MPF-CANARY'));
const ICC = seg(0xe2, enc('ICC_PROFILE\0\x01\x01profile'));
const CANARIES = ['GPS-CANARY', 'XMP-CANARY', 'IPTC-CANARY', 'COMMENT-CANARY', 'MAKER-CANARY', 'MPF-CANARY', 'TAIL-CANARY', 'HEAD-CANARY', 'MID-CANARY', 'Exif\0', 'xpacket'];
const DETAILS = cat(EXIF, XMP, IPTC, COMMENT, MAKER, MPF);
/** ASCII85 in lines of 60, as ReportLab writes it. */
const a85 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 4) { const n = Math.min(4, b.length - i); let v = 0; for (let k = 0; k < 4; k++) v = v * 256 + (b[i + k] ?? 0); let g = ''; for (let k = 0; k < 5; k++) { g = String.fromCharCode(33 + (v % 85)) + g; v = Math.floor(v / 85); } s += g === '!!!!!' && n === 4 ? 'z' : g.slice(0, n + 1); } return enc(`${s.replace(/(.{60})/g, '$1\n').replace(/\/(?=[A-Z])/g, '/\n')}~>`); };
/** The details straight after the start marker, as cameras put them. */
const withDetails = (jpeg: Uint8Array, more: Uint8Array = DETAILS) => cat(jpeg.subarray(0, 2), more, jpeg.subarray(2));

// ---------- a PDF with one picture a page and a line of text
interface Pic { bytes: Uint8Array; filter: unknown; extra?: Record<string, unknown> }
const DCT = (bytes: Uint8Array, extra: Record<string, unknown> = {}): Pic => ({ bytes, filter: 'DCTDecode', extra });
async function pdfOf(pages: Pic[][], o: { orphan?: Uint8Array; rotate?: number; content?: Uint8Array } = {}): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false }); const font = await d.embedFont('Helvetica'); const seen = new Map<Pic, PDFRef>();
  const image = (p: Pic): PDFRef => {
    const known = seen.get(p); if (known) return known;
    const ref = d.context.register(d.context.stream(p.bytes, { Type: 'XObject', Subtype: 'Image', Width: 24, Height: 16, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: p.filter, ...p.extra } as never));
    seen.set(p, ref); return ref;
  };
  pages.forEach((pics, i) => {
    const page = d.addPage([300, 400]); page.drawText(`Hemoglobin 13.${i} g/dL`, { x: 30, y: 350, size: 12, font });
    if (o.rotate) page.setRotation(degrees(o.rotate));
    const draw = pics.map((p, k) => { page.node.setXObject(PDFName.of(`Im${k}`), image(p)); return `q 240 0 0 160 30 ${100 - k * 20} cm /Im${k} Do Q`; }).join('\n');
    page.node.addContentStream(d.context.register(d.context.stream(cat(enc(draw), o.content ?? new Uint8Array()))));
  });
  if (o.orphan) d.context.register(d.context.stream(o.orphan, { Type: 'XObject', Subtype: 'Image', Width: 24, Height: 16, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' }));
  return d.save({ useObjectStreams: false });
}
const strip = (b: Uint8Array, o: Record<string, unknown> = {}) => stripActiveContent(b, { inspect, ...o } as never);
const ok = async (b: Uint8Array, o: Record<string, unknown> = {}) => { const r = await strip(b, o); if (!r.ok) throw new Error(`refused: ${r.reason}`); return r.bytes; };
const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

// ---------- two looks at the output that share no code with the product
/** The pictures as they are stored, with what the file says about them. */
async function pictures(pdf: Uint8Array): Promise<{ bytes: Uint8Array; dict: string }[]> {
  const d = await PDFDocument.load(pdf, { updateMetadata: false });
  return d.context.enumerateIndirectObjects().map(([, x]) => x as PDFRawStream).filter((x) => x.dict?.get?.(PDFName.of('Subtype')) === PDFName.of('Image')).map((x) => ({ bytes: x.getContents(), dict: x.dict.toString() }));
}
/** The markers of a JPEG with the first letters of each application segment: what is left in it. */
function markers(b: Uint8Array): string[] {
  const out: string[] = []; let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff || b[i + 1] === 0 || b[i + 1] === 0xff || (b[i + 1]! >= 0xd0 && b[i + 1]! <= 0xd7)) { i++; continue; }
    const m = b[i + 1]!; if (m === 0xd9) break;
    out.push(m >= 0xe0 ? `${m.toString(16)}:${Buffer.from(b.subarray(i + 4, i + 8)).toString('latin1')}` : m.toString(16));
    i += 2 + (b[i + 2]! << 8) + b[i + 3]!;
  }
  return out;
}
/** The pixels PDF.js decodes for every picture of every page, in drawing order, and how each page is turned. */
async function pixels(pdf: Uint8Array): Promise<{ rotate: number; size: string; images: string[] }[]> {
  const task = pdfjs.getDocument({ data: Uint8Array.from(pdf), verbosity: 0, wasmUrl: `${resolve(import.meta.dirname, '../node_modules/pdfjs-dist/wasm')}/` });
  const doc = await task.promise;
  try {
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p); const ops = await page.getOperatorList(); const images: string[] = [];
      for (const [i, fn] of ops.fnArray.entries()) {
        if (fn === pdfjs.OPS.paintFormXObjectBegin) images.push('form');
        if (fn !== pdfjs.OPS.paintImageXObject && fn !== pdfjs.OPS.paintInlineImageXObject) continue;
        const id = ops.argsArray[i]![0] as string;
        const img = typeof id !== 'string' ? id as { width: number; height: number; data: Uint8Array } : await new Promise<{ width: number; height: number; data: Uint8Array } | null>((r) => (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, r));
        images.push(img?.data ? `${img.width}x${img.height} ${Buffer.from(img.data).toString('base64')}` : 'not drawn');
      }
      out.push({ rotate: page.rotate, size: page.view.join(' '), images });
    }
    return out;
  } finally { await task.destroy(); }
}
/** Nothing hidden is left, and the file looks the same: pages, rotation, text and every pixel. */
async function expectClean(input: Uint8Array, output: Uint8Array, inInput: string[]): Promise<void> {
  expect(stringsIn(input, inInput), 'the picture really had them').toEqual(inInput);
  expect(stringsIn(output, CANARIES)).toEqual([]);
  const before = await pixels(input); expect(before.flatMap((p) => p.images)).not.toContain('not drawn'); expect(before.flatMap((p) => p.images).length).toBeGreaterThan(0);
  expect(await pixels(output)).toEqual(before);
  expect((await view(output)).pageTexts).toEqual((await view(input)).pageTexts);
  for (const p of await pictures(output)) expect(p.dict).toContain(`/Length ${p.bytes.length}\n`);
}

describe('STORY-006 AC8 the hidden details of a JPEG inside a PDF are taken out and the page looks the same', () => {
  it('STORY-006 AC8 EXIF with a GPS place, XMP, IPTC, a comment, a maker block and a picture index go; JFIF and the colour profile stay; the picture is byte for byte the one without them', async () => {
    const plain = withDetails(picture('BASELINE'), ICC);
    const input = await pdfOf([[DCT(withDetails(plain))]], { rotate: 90 }); const output = await ok(input);
    await expectClean(input, output, ['GPS-CANARY', 'XMP-CANARY', 'IPTC-CANARY', 'COMMENT-CANARY', 'MAKER-CANARY', 'MPF-CANARY']);
    const [p] = await pictures(output);
    expect(same(p!.bytes, plain)).toBe(true);
    expect(markers(p!.bytes).filter((m) => m.startsWith('e') || m.startsWith('fe'))).toEqual(['e2:ICC_', 'e0:JFIF']);
    expect((await pixels(output))[0]!.rotate, 'the page keeps its own turn; the EXIF turn was never used').toBe(90);
  });

  it('STORY-006 AC8 a progressive picture with details between its scans loses them and keeps every scan', async () => {
    const src = picture('PROGRESSIVE'); const cut = Buffer.from(src).lastIndexOf(Buffer.from([0xff, 0xc4])); // before the tables of the last scan
    const input = await pdfOf([[DCT(cat(withDetails(src.subarray(0, cut)), EXIF, COMMENT, src.subarray(cut)))]]); const output = await ok(input);
    await expectClean(input, output, ['GPS-CANARY', 'COMMENT-CANARY']);
    expect(markers(src).filter((m) => m === 'da').length).toBeGreaterThan(3);
    expect(same((await pictures(output))[0]!.bytes, src)).toBe(true);
  });

  it('STORY-006 AC8 a CMYK picture keeps its Adobe colour marker, its /Decode, its colour space, its mask and its rendering parameters', async () => {
    const mask: Pic = { bytes: deflateSync(Buffer.alloc(24 * 16, 200)), filter: 'FlateDecode' };
    const d = await PDFDocument.load(await pdfOf([[DCT(withDetails(picture('CMYK')), { ColorSpace: 'DeviceCMYK', Decode: [1, 0, 1, 0, 1, 0, 1, 0], DecodeParms: { ColorTransform: 0 }, Intent: 'Perceptual' })]]), { updateMetadata: false });
    const maskRef = d.context.register(d.context.stream(mask.bytes, { Type: 'XObject', Subtype: 'Image', Width: 24, Height: 16, ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode' }));
    for (const [, o] of d.context.enumerateIndirectObjects()) { const s = o as PDFRawStream; if (s.dict?.get?.(PDFName.of('ColorSpace')) === PDFName.of('DeviceCMYK')) s.dict.set(PDFName.of('SMask'), maskRef); }
    const input = await d.save({ useObjectStreams: false }); const output = await ok(input);
    await expectClean(input, output, ['GPS-CANARY', 'XMP-CANARY']);
    const p = (await pictures(output)).find((x) => x.dict.includes('/DeviceCMYK'))!;
    expect(same(p.bytes, picture('CMYK'))).toBe(true); expect(markers(p.bytes)).toContain('ee:Adob');
    for (const k of ['/Decode [ 1 0 1 0 1 0 1 0 ]', '/ColorTransform 0', '/Intent /Perceptual', '/SMask ', '/Filter /DCTDecode']) expect(p.dict, k).toContain(k);
  });

  const dirty = withDetails(picture('BASELINE'));
  it.each<[string, Pic]>([
    ['[/FlateDecode /DCTDecode]', { bytes: deflateSync(dirty), filter: ['FlateDecode', 'DCTDecode'] }],
    ['[/FlateDecode /DCTDecode] with parameters for each', { bytes: deflateSync(dirty), filter: ['FlateDecode', 'DCTDecode'], extra: { DecodeParms: [null, { ColorTransform: 1 }] } }],
    ['[/ASCII85Decode /DCTDecode]', { bytes: a85(dirty), filter: ['ASCII85Decode', 'DCTDecode'] }],
    ['[/ASCIIHexDecode /FlateDecode /DCTDecode]', { bytes: enc(`${deflateSync(dirty).toString('hex')}>`), filter: ['ASCIIHexDecode', 'FlateDecode', 'DCTDecode'] }],
    ['[/DCTDecode]', { bytes: dirty, filter: ['DCTDecode'] }],
    ['/DCT (the short name)', { bytes: dirty, filter: 'DCT' }],
    ['[/Fl /DCT] (short names)', { bytes: deflateSync(dirty), filter: ['Fl', 'DCT'] }],
  ])('STORY-006 AC8 the filter %s: the picture is cleaned and the filter left in the file matches the bytes', async (_n, pic) => {
    const input = await pdfOf([[pic]]); const output = await ok(input);
    expect((await pictures(input))).toHaveLength(1); const [p] = await pictures(output);
    expect(same(p!.bytes, picture('BASELINE'))).toBe(true);
    expect(stringsIn(output, CANARIES)).toEqual([]);
    expect(p!.dict).toMatch(/\/Filter (\/DCTDecode|\[ \/DCTDecode \]|\/DCT)\n/); expect(p!.dict).toContain(`/Length ${p!.bytes.length}\n`);
    expect(p!.dict.includes('ColorTransform 1')).toBe(pic.extra !== undefined);
    expect(await pixels(output)).toEqual(await pixels(input)); expect((await pixels(output))[0]!.images).not.toContain('not drawn');
  });

  it('STORY-006 AC8 a picture on two pages is cleaned once and stays one object; a picture with nothing to take out is not touched, packed or not', async () => {
    const shared = DCT(withDetails(picture('BASELINE'))); const packed = deflateSync(picture('BASELINE'));
    const plain = DCT(picture('PROGRESSIVE')); const flate: Pic = { bytes: packed, filter: ['FlateDecode', 'DCTDecode'] };
    const input = await pdfOf([[shared, plain], [shared, flate]]); const output = await ok(input);
    await expectClean(input, output, ['GPS-CANARY', 'XMP-CANARY']);
    expect(await pictures(output)).toHaveLength(3); expect(count(output, '/FlateDecode')).toBe(count(input, '/FlateDecode'));
    expect(containsBytes(output, packed)).toBe(true); expect(containsBytes(output, picture('PROGRESSIVE'))).toBe(true);
  });
});

describe('STORY-006 AC8 pictures with the small faults scanners write are cleaned, not refused', () => {
  const src = picture('BASELINE'); const noEnd = src.subarray(0, src.length - 2);
  it.each<[string, Uint8Array, Uint8Array]>([
    ['no end marker', withDetails(noEnd), noEnd],
    ['cut off in the middle of the picture data', withDetails(src.subarray(0, src.length - 30)), src.subarray(0, src.length - 30)],
    ['bytes after the end, with a second picture that has its own place', cat(withDetails(src), enc('\r\n\0\0TAIL-CANARY'), withDetails(src)), src],
    ['a long tail of zeros', cat(withDetails(src), new Uint8Array(5000)), src],
    ['bytes before the start', cat(enc('HEAD-CANARY\r\n'), withDetails(src)), src],
    ['bytes between two segments', withDetails(src, cat(EXIF, enc('MID-CANARY'), COMMENT)), src],
    ['fill bytes between two segments', withDetails(src, cat(EXIF, Uint8Array.of(0xff, 0xff, 0xff), COMMENT, Uint8Array.of(0xff))), src],
  ])('STORY-006 AC8 %s: cleaned, and the pixels are the same', async (_n, bytes, want) => {
    const input = await pdfOf([[DCT(bytes)]]); const output = await ok(input);
    await expectClean(input, output, ['GPS-CANARY']);
    expect(same((await pictures(output))[0]!.bytes, want)).toBe(true);
  });

  it('STORY-006 AC8 and AC9 a picture too damaged to read: with a place in it the file is refused, by reason only; without one it is kept byte for byte, so no report is lost for an odd picture', async () => {
    const broken = (exif: Uint8Array) => { const b = withDetails(src, exif); b[at(b, 'JFIF') - 2] = 0xfe; return b; }; // a length that runs far past the end
    expect(await strip(await pdfOf([[DCT(broken(EXIF))]]))).toEqual({ ok: false, reason: 'verification_failed' });
    expect(await strip(await pdfOf([[{ bytes: deflateSync(broken(EXIF)), filter: ['FlateDecode', 'DCTDecode'] }]]))).toEqual({ ok: false, reason: 'verification_failed' });
    expect(await strip(await pdfOf([[{ bytes: dirtyPredictor(), filter: ['FlateDecode', 'DCTDecode'], extra: { DecodeParms: [{ Predictor: 12, Columns: 8 }, null] } }]]))).toEqual({ ok: false, reason: 'verification_failed' });
    const quiet = broken(new Uint8Array()); const notJpeg = enc('this was never a picture');
    const output = await ok(await pdfOf([[DCT(quiet), DCT(notJpeg)]]));
    expect((await pictures(output)).map((p) => p.bytes)).toEqual([quiet, notJpeg]);
  });
  const dirtyPredictor = () => deflateSync(withDetails(src));

  it('STORY-006 AC8 damaged picture data that only looks like a segment never costs a part of the picture', async () => {
    const mid = src.length - 40; const odd = cat(src.subarray(0, mid), Uint8Array.of(0xff, 0xe5, 0, 9), src.subarray(mid)); const clean = DCT(withDetails(src));
    const long = withDetails(src, COMMENT); long[5] = 150; // a comment whose length runs on over the tables of the picture
    const output = await ok(await pdfOf([[DCT(odd), DCT(long), clean]]));
    expect((await pictures(output)).map((p) => p.bytes)).toEqual([odd, long, src]);
  });
});

describe('STORY-006 AC8 the other places a picture can be', () => {
  const box = (type: string, body: Uint8Array) => cat(Uint8Array.from(be32(body.length + 8)), enc(type), body);
  it('STORY-006 AC8 a JPEG 2000 picture: EXIF, XMP and map boxes and the comment in its codestream are emptied in place, and the pixels are the same', async () => {
    const jp2 = picture('JP2'); const code = at(jp2, 'jp2c') - 4; const head = at(jp2, 'jp2h') - 4;
    const exifBox = box('uuid', cat(enc('JpgTiffExif->JP2'), EXIF.subarray(10)));
    const xmpBox = box('uuid', cat(Uint8Array.from(Buffer.from('be7acfcb97a942e89c71999491e3afac', 'hex')), enc(XMP_TEXT)));
    const dirty2 = cat(jp2.subarray(0, head), exifBox, jp2.subarray(head, code), xmpBox, box('xml ', enc('<a>XMP-CANARY</a>')), box('asoc', box('xml ', enc('<gml>GPS-CANARY</gml>'))), jp2.subarray(code));
    for (const pic of [{ bytes: dirty2, filter: 'JPXDecode' }, { bytes: deflateSync(dirty2), filter: ['FlateDecode', 'JPXDecode'] }]) {
      const input = await pdfOf([[pic]]); const output = await ok(input);
      await expectClean(input, output, ['GPS-CANARY', 'XMP-CANARY']);
      const [p] = await pictures(output); expect(p!.bytes).toHaveLength(dirty2.length); expect(p!.dict).toContain('/Filter /JPXDecode\n');
      expect(stringsIn(input, ['OpenJPEG'])).toHaveLength(1); expect(stringsIn(output, ['OpenJPEG', 'JpgTiffExif', 'uuid', 'xml '])).toEqual([]);
    }
  });

  const src = picture('BASELINE');

  it('STORY-006 AC8 unpacking a picture counts against the inflate budget, the time limit holds, and slicing changes no byte', async () => {
    const bomb: Pic = { bytes: deflateSync(cat(withDetails(src), new Uint8Array(8 * 1024 * 1024))), filter: ['FlateDecode', 'DCTDecode'] };
    const input = await pdfOf([[bomb]]);
    expect(await strip(input, { limits: { maxInflatedBytes: 4 * 1024 * 1024 } })).toEqual({ ok: false, reason: 'too_large' });
    expect(stringsIn(await ok(input), CANARIES)).toEqual([]);
    const large = await pdfOf([[DCT(withDetails(cat(src.subarray(0, src.length - 2), Buffer.from('\xff\x00ab'.repeat(300_000), 'latin1'), src.subarray(src.length - 2))))]]);
    let stops = 0; const sliced = await ok(large, { pace: { sliceMs: 0, yieldNow: async () => { stops++; } } });
    expect(same(sliced, await ok(large, { pace: { sliceMs: Number.POSITIVE_INFINITY } }))).toBe(true); expect(stringsIn(sliced, CANARIES)).toEqual([]);
    expect(stops).toBeGreaterThan(300);
    const stop = new AbortController(); let n = 0;
    expect(await strip(large, { signal: stop.signal, pace: { sliceMs: 0, yieldNow: async () => { if (++n === stops - 200) stop.abort(); } } })).toEqual({ ok: false, reason: 'timeout' });
  }, 60_000);
});

describe('STORY-006 AC8 a JPEG 2000 picture with a wrong length', () => {
  it('STORY-006 AC8 the end marker of the picture stays when a wrong length leaves it outside its box', async () => {
    const jp2 = picture('JP2'); const code = at(jp2, 'jp2c') - 4; const wrong = cat(jp2); wrong[code + 3] = wrong[code + 3]! - 2; // two bytes too short
    expect([...jp2.subarray(-2)]).toEqual([0xff, 0xd9]);
    const output = await ok(await pdfOf([[{ bytes: wrong, filter: 'JPXDecode' }]])); expect(containsBytes(output, wrong.subarray(-20))).toBe(true);
  });
});

describe('STORY-006 AC3 and AC8 the "never larger" rule does not bring the details back', () => {
  /** The real strip, then padding after the end marker, so that the stripped copy is larger than the input. */
  const padded = async (b: Uint8Array, o: never) => { const r = await stripActiveContent(b, o); return r.ok ? { ...r, bytes: cat(r.bytes, new Uint8Array(b.length * 2).fill(32)) } : r; };
  const run = async (b: Uint8Array) => { const r = await optimiseDigital(b, { inspect, strip: padded as never }); if (!r.ok) throw new Error(`refused: ${r.reason}`); return r; };
  const src = picture('BASELINE');
  it.each<[string, () => Promise<Uint8Array>]>([
    ['on a page', () => pdfOf([[DCT(withDetails(src))]])],
    ['packed in another filter', () => pdfOf([[{ bytes: deflateSync(withDetails(src)), filter: ['FlateDecode', 'DCTDecode'] }]])],
    ['only a comment', () => pdfOf([[DCT(withDetails(src, COMMENT))]])],
    ['left behind in the file, on no page', () => pdfOf([[DCT(src)]], { orphan: withDetails(src) })],
  ])('STORY-006 AC8 a picture with details %s: the input is never kept, even when the cleaned copy is larger', async (_n, make) => {
    const input = await make(); const r = await run(input);
    expect(stringsIn(input, CANARIES).length).toBeGreaterThan(0);
    expect(r.kept).toBe('optimised'); expect(r.bytes.length).toBeGreaterThan(input.length); expect(stringsIn(r.bytes, CANARIES)).toEqual([]);
    const clean = await pdfOf([[DCT(src), { bytes: deflateSync(src), filter: ['FlateDecode', 'DCTDecode'] }]]);
    expect(await run(clean), 'a clean input is still kept').toMatchObject({ kept: 'original', label: null });
  });
});

describe('STORY-006 AC8 the strip checks its own output for details', () => {
  it('STORY-006 AC8 no stream of the output, raw or inflated, holds an EXIF, XMP or IPTC segment, also when the picture is not declared as one: such a file is refused', async () => {
    const hidden: Pic = { bytes: deflateSync(withDetails(picture('BASELINE'))), filter: 'FlateDecode' };
    expect(await strip(await pdfOf([[hidden]]))).toEqual({ ok: false, reason: 'verification_failed' });
    const output = await ok(await pdfOf([[DCT(withDetails(picture('BASELINE')))], [DCT(withDetails(picture('CMYK')), { ColorSpace: 'DeviceCMYK' })]]));
    for (const s of segments(output).streams) expect(/\xff[\xe1\xed][\s\S]{2}(Exif|http:\/\/ns\.adobe|Photoshop)/.test(s)).toBe(false);
  });
});

describe('STORY-006 AC8 a picture drawn inside the content of a page (BI ID EI) is cleaned too', () => {
  const src = picture('BASELINE'); const photo = withDetails(src); // the photo with everything a phone writes
  const head = (filter: string, more = '') => enc(`q 240 0 0 160 30 100 cm\nBI /W 24 /H 16 /BPC 8 /CS /DeviceRGB /F ${filter}${more} ID\n`);
  const inline = (filter: string, data: Uint8Array, more = '') => cat(head(filter, more), data, enc('\nEI\nQ\n'));
  const text = (s: string, y: number) => enc(`BT /F1 12 Tf 30 ${y} Td (${s}) Tj ET\n`);
  /** A page (or more) whose content is given as it is, packed or not, in one piece or in several. */
  async function contentPdf(pieces: Uint8Array[], packed: 'no' | 'flate' | 'reportlab' = 'no', more: (d: PDFDocument, resources: Record<string, unknown>) => void = () => {}): Promise<Uint8Array> {
    const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([300, 400]);
    const resources: Record<string, unknown> = { Font: { F1: d.context.register(d.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' })) } };
    more(d, resources);
    const streams = pieces.map((p) => d.context.register(d.context.stream(packed === 'no' ? p : packed === 'flate' ? deflateSync(p) : a85(deflateSync(p)), packed === 'no' ? {} : { Filter: packed === 'flate' ? 'FlateDecode' : ['ASCII85Decode', 'FlateDecode'] } as never)));
    page.node.set(PDFName.of('Resources'), d.context.obj(resources as never)); page.node.set(PDFName.of('Contents'), streams.length === 1 ? streams[0]! : d.context.obj(streams));
    return d.save({ useObjectStreams: false });
  }
  const unA85 = (b: Uint8Array) => { const out: number[] = []; let g: number[] = []; for (const c of b) { if (c === 0x7e) break; if (c <= 32) continue; if (c === 0x7a) { out.push(0, 0, 0, 0); continue; } g.push(c - 33); if (g.length === 5) { const v = g.reduce((a, x) => a * 85 + x, 0); out.push(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); g = []; } } if (g.length > 1) { const n = g.length - 1; while (g.length < 5) g.push(84); const v = g.reduce((a, x) => a * 85 + x, 0); out.push(...[v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].slice(0, n)); } return Uint8Array.from(out); };
  /** Every stream that is not a picture, opened by this file's own means. */
  async function contents(pdf: Uint8Array): Promise<Uint8Array[]> {
    const d = await PDFDocument.load(pdf, { updateMetadata: false });
    return d.context.enumerateIndirectObjects().map(([, x]) => x as PDFRawStream).filter((x) => typeof x.getContents === 'function').map((x) => { const f = String(x.dict.get(PDFName.of('Filter')) ?? ''); let b = x.getContents(); if (f.includes('ASCII85')) b = unA85(b); return f.includes('Flate') ? Uint8Array.from(inflateSync(b)) : b; });
  }
  const has = (b: Uint8Array, needles: string[]) => needles.filter((n) => at(b, n) >= 0);

  it('STORY-006 AC8 the page a ReportLab program writes (content in ASCII85 and Flate, the photo in ASCII85): camera, place and comment are gone, every other byte of the content is the same, and so are the text and the pixels', async () => {
    const content = (jpeg: Uint8Array) => cat(text('Hemoglobin 13.2 g/dL', 350), inline('[/A85 /DCT]', a85(jpeg)), text('BI ID EI are letters here', 60), inline('[/A85 /DCT]', a85(jpeg)), text('after', 30));
    const input = await contentPdf([content(cat(photo, enc('SEFH TAIL-CANARY')))], 'reportlab'); const output = await ok(input);
    expect(same((await contents(output))[0]!, content(src))).toBe(true);
    const before = await pixels(input); expect(before[0]!.images).toHaveLength(2); expect(before[0]!.images).not.toContain('not drawn'); expect(await pixels(output)).toEqual(before);
    expect((await view(output)).pageTexts).toEqual((await view(input)).pageTexts); expect((await view(output)).pageTexts[0]).toContain('after');
  });

  const hexOf = (b: Uint8Array) => enc(`${Buffer.from(b).toString('hex')}>`);
  it.each<[string, (jpeg: Uint8Array) => Uint8Array]>([
    ['/DCT, plain', (j) => inline('/DCT', j)],
    ['[/DCTDecode] with a colour parameter', (j) => inline('[/DCTDecode]', j, ' /DP [<< /ColorTransform 1 >>]')],
    ['[/AHx /DCT]', (j) => inline('[/AHx /DCT]', hexOf(j))],
    ['[/A85 /DCT] with the length of the data in it (PDF 2.0)', (j) => inline('[/A85 /DCT]', a85(j), ` /L ${String(a85(j).length).padStart(4, '0')}`)],
  ])('STORY-006 AC8 an inline picture in %s is cleaned; the dictionary and the page around it stay', async (_n, make) => {
    for (const packed of ['no', 'flate'] as const) {
      const input = await contentPdf([cat(text('one', 350), make(photo), text('two', 30))], packed); const output = await ok(input);
      expect(same((await contents(output))[0]!, cat(text('one', 350), make(src), text('two', 30)))).toBe(true);
      const before = await pixels(input); expect(before[0]!.images.length).toBe(1); expect(before[0]!.images).not.toContain('not drawn'); expect(await pixels(output)).toEqual(before);
    }
  });

  it('STORY-006 AC8 an inline picture with the tail a phone writes after it, and one packed in Flate, are cleaned', async () => {
    const tail = await ok(await contentPdf([cat(inline('/DCT', cat(photo, enc('SEFH TAIL-CANARY'))), text('two', 30))]));
    expect(same((await contents(tail))[0]!, cat(inline('/DCT', src), text('two', 30)))).toBe(true);
    const input = await contentPdf([cat(inline('[/Fl /DCT]', deflateSync(cat(photo, enc('SEFH TAIL-CANARY')))), text('two', 30))]); const output = await ok(input);
    const [c] = await contents(output); const from = at(c!, ' ID\n') + 4; const to = Buffer.from(c!).lastIndexOf('\nEI\n');
    expect(same(Uint8Array.from(inflateSync(c!.subarray(from, to))), src)).toBe(true); expect(await pixels(output)).toEqual(await pixels(input));
  });

  it('STORY-006 AC8 the packed text of a cleaned picture never holds the name of an action by chance (`/AA`), which would refuse the file', async () => {
    const word = unA85(enc('/AA!!~>')); expect(word).toHaveLength(4);
    const icc = (pad: number) => withDetails(src, seg(0xe2, cat(enc('ICC_PROFILE\0\x01\x01'), new Uint8Array(pad), word, word)));
    const pad = [0, 1, 2, 3].find((n) => Buffer.from(a85(icc(n))).toString().replace(/\n/g, '').includes('/AA!!'))!; const clean = icc(pad);
    const output = await ok(await contentPdf([inline('[/A85 /DCT]', a85(withDetails(clean)))], 'flate'));
    const [c] = await contents(output); expect(Buffer.from(c!).includes('/AA')).toBe(false); expect(same(unA85(c!.subarray(at(c!, ' ID\n') + 4)), clean)).toBe(true);
    expect((await pixels(output))[0]!.images).not.toContain('not drawn');
  });

  it.each(['/DCT', '[/A85 /DCT]', 'an object of its own'])('STORY-006 AC8 and AC9 a picture (%s) with the place still in it behind a damaged marker: refused', async (filter) => {
    const broken = withDetails(src, EXIF); broken[2] = 0xee; expect(at(broken, 'GPS-CANARY')).toBeGreaterThan(0);
    expect(await strip(filter.startsWith('an') ? await pdfOf([[DCT(broken)]]) : await contentPdf([inline(filter, filter === '/DCT' ? broken : a85(broken))], 'flate'))).toEqual({ ok: false, reason: 'verification_failed' });
  });

  it('STORY-006 AC9 the pictures in the content count once against the inflate budget, with the content they are part of', async () => {
    const content = cat(inline('[/A85 /DCT]', a85(photo)), inline('[/A85 /DCT]', a85(photo))); const input = await contentPdf([content], 'flate');
    expect(await stripActiveContent(input, { inspect, limits: { maxInflatedBytes: content.length + 200 } })).toMatchObject({ ok: true });
    expect(await stripActiveContent(input, { inspect, limits: { maxInflatedBytes: content.length - 1 } })).toEqual({ ok: false, reason: 'too_large' });
  });

  it.each<[string, (jpeg: Uint8Array) => Promise<Uint8Array>]>([
    ['a form', (j) => contentPdf([enc('/Fm Do')], 'flate', (d, res) => { res.XObject = { Fm: d.context.register(d.context.stream(a85(deflateSync(inline('[/A85 /DCT]', a85(j)))), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 300, 400], Filter: ['ASCII85Decode', 'FlateDecode'] } as never)) }; })],
    ['a pattern', (j) => contentPdf([enc('/Pattern cs /P scn 0 0 300 400 re f')], 'flate', (d, res) => { res.Pattern = { P: d.context.register(d.context.stream(inline('[/A85 /DCT]', a85(j)), { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 300, 400], XStep: 300, YStep: 400, Resources: {} } as never)) }; })],
    ['a glyph of a font', (j) => contentPdf([enc('BT /T3 1 Tf 0 0 Td (a) Tj ET')], 'flate', (d, res) => { const glyph = d.context.register(d.context.stream(cat(enc('300 0 d0\n'), inline('[/A85 /DCT]', a85(j))))); (res.Font as Record<string, unknown>).T3 = { Type: 'Font', Subtype: 'Type3', FontBBox: [0, 0, 300, 400], FontMatrix: [1, 0, 0, 1, 0, 0], CharProcs: { a: glyph }, Encoding: { Type: 'Encoding', Differences: [97, 'a'] }, FirstChar: 97, LastChar: 97, Widths: [300], Resources: {} }; })],
  ])('STORY-006 AC8 an inline picture in %s is cleaned', async (_n, make) => {
    const output = await ok(await make(photo)); const clean = a85(src);
    expect((await contents(output)).filter((c) => containsBytes(c, clean))).toHaveLength(1);
    expect((await contents(output)).filter((c) => containsBytes(c, a85(photo)))).toHaveLength(0);
    expect(await pixels(output)).toEqual(await pixels(await make(photo)));
  });

  it.each<[string, (jpeg: Uint8Array) => Uint8Array[]]>([
    ['the letters EI in the bytes after the picture', (j) => [inline('/DCT', cat(j, enc('xEIx tail')))]],
    ['a dictionary with two filters', (j) => [inline('[/A85 /DCT]', a85(j), ' /Filter [/A85 /DCT]')]],
    ['no end of the picture data', (j) => [inline('[/A85 /DCT]', a85(j).subarray(0, -2))]],
    ['a picture cut over two pieces of content', (j) => { const b = inline('[/A85 /DCT]', a85(j)); return [b.subarray(0, 300), b.subarray(300)]; }],
    ['a length that is not a number', (j) => [inline('[/A85 /DCT]', a85(j), ' /L 14X.13')]],
    ['a length that says another end', (j) => [inline('[/A85 /DCT]', a85(j), ' /L 40')]],
    ['Flate data with no blank before EI, and more of the page after it', (j) => [cat(head('[/Fl /DCT]'), deflateSync(j), enc('75EI Q\n'), inline('/DCT', src), text('still here', 30))]],
    ['a filter that this reader cannot write', (j) => [inline('[/RL /DCT]', cat(...Array.from({ length: Math.ceil(j.length / 128) }, (_, k) => j.subarray(k * 128, k * 128 + 128)).map((x) => cat(Uint8Array.of(x.length - 1), x)), Uint8Array.of(128)))]],
  ])('STORY-006 AC8 and AC9 borders that are not certain (%s): the file is refused when the picture has details, by reason only, and kept as it is when it has none', async (_n, make) => {
    for (const details of [DETAILS, COMMENT]) expect(await strip(await contentPdf(make(withDetails(src, details)), 'flate'))).toEqual({ ok: false, reason: 'verification_failed' });
    const plain = await contentPdf(make(src), 'flate');
    expect(await contents(await ok(plain))).toEqual(await contents(plain));
  });

  it.each<[string, Uint8Array]>([['[/A85 /DXT]', a85(photo)], ['[/A85T]', a85(photo)], ['[/ /DCT]', hexOf(photo)], ['/Fx', deflateSync(photo)]])('STORY-006 AC8 and AC9 a picture with details under a filter name that does not exist (%s): no viewer draws it, but anybody can unpack it, so the file is refused', async (name, data) => {
    expect(await strip(await contentPdf([inline(name, data)], 'flate'))).toEqual({ ok: false, reason: 'verification_failed' });
  });

  it('STORY-006 AC3 and AC8 an input with such a picture is not kept by the "never larger" rule', async () => {
    const padded = async (b: Uint8Array, o: never) => { const r = await stripActiveContent(b, o); return r.ok ? { ...r, bytes: cat(r.bytes, new Uint8Array(b.length * 2).fill(32)) } : r; };
    for (const packed of ['no', 'flate', 'reportlab'] as const) {
      const r = await optimiseDigital(await contentPdf([inline('[/A85 /DCT]', a85(photo))], packed), { inspect, strip: padded as never });
      expect(r).toMatchObject({ ok: true, kept: 'optimised' }); if (r.ok) expect(has((await contents(r.bytes))[0]!, [Buffer.from(a85(src)).toString('latin1')])).toHaveLength(1);
    }
    expect(await optimiseDigital(await contentPdf([inline('[/A85 /DCT]', a85(src))], 'flate'), { inspect, strip: padded as never })).toMatchObject({ ok: true, kept: 'original' });
  });
});

describe('STORY-006 AC8 and AC9 files made to be slow or to slip past', () => {
  const src = picture('BASELINE');
  const crowd = (n: number) => withDetails(src, Uint8Array.from(Buffer.concat(Array.from({ length: n }, () => Buffer.from([0xff, 0xfe, 0, 3, 0x78, 0xff, 0x01])))));
  it('STORY-006 AC9 a JPEG made of more than 10,000 little comments is refused, in a PDF and as a photo, instead of taking the memory; 1,000 are cleaned', async () => {
    expect(await strip(await pdfOf([[DCT(crowd(10_001))]]))).toEqual({ ok: false, reason: 'verification_failed' });
    expect(cleanJpeg(crowd(10_001))).toEqual({ ok: false });
    expect(cleanJpeg(crowd(1000)).ok).toBe(true); expect((await strip(await pdfOf([[DCT(crowd(1000))]]))).ok).toBe(true);
  });
  it('STORY-006 AC9 a PNG or WebP photo made of more than 10,000 pieces is refused too; a PNG with more data chunks than that, one after the other, is not', () => {
    const chunk = (type: string) => cat(new Uint8Array(4), enc(type), new Uint8Array(4)); const many = (n: number, ...c: Uint8Array[]) => cat(...Array.from({ length: n }, () => cat(...c)));
    const png = (body: Uint8Array) => cleanPng(cat(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10), body, chunk('IEND')));
    expect(png(many(10_001, chunk('tEXt'), chunk('IDAT')))).toEqual({ ok: false }); expect(png(many(20_000, chunk('IDAT')))).toMatchObject({ ok: true }); expect(png(many(1000, chunk('tEXt'), chunk('IDAT')))).toMatchObject({ ok: true });
    const webp = (n: number) => { const body = many(n, enc('VP8 \0\0\0\0')); const head = cat(enc('RIFF'), new Uint8Array(4), enc('WEBP')); new DataView(head.buffer).setUint32(4, body.length + 4, true); return cleanWebp(cat(head, body)); };
    expect(webp(10_001)).toEqual({ ok: false }); expect(webp(1000)).toMatchObject({ ok: true });
  });
  it('STORY-006 AC3 the look at the input for the "never larger" rule takes time in proportion to the size: many empty streams do not hold it up', async () => {
    // Four times the streams may take about four times as long; work that grows with the square would take sixteen times. The fastest of three runs each, so a busy machine does not decide.
    const clean = await pdfOf([[DCT(src)]]);
    const fastest = async (streams: number) => {
      const b = cat(clean, enc('\nstream\nendstream'.repeat(streams))); let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now(); const r = await optimiseDigital(b, { inspect, strip: (async () => ({ ok: true, bytes: cat(b, b), pageCount: 1, keptPages: [1] })) as never });
        best = Math.min(best, performance.now() - t0); expect(r).toMatchObject({ ok: true, kept: 'original' });
      }
      return best;
    };
    await fastest(5_000); // warm up, so the small run is not measured cold
    const small = await fastest(20_000); const large = await fastest(80_000);
    expect(large / small).toBeLessThan(9);
  }, 60_000);
  it('STORY-006 AC8 a picture that says /F where /Filter belongs is cleaned; one that says two different things is refused', async () => {
    const swap = async (both: boolean) => { const d = await PDFDocument.load(await pdfOf([[DCT(withDetails(src, COMMENT))]]), { updateMetadata: false }); for (const [, o] of d.context.enumerateIndirectObjects()) { const x = o as PDFRawStream; if (x.dict?.get?.(PDFName.of('Filter')) !== PDFName.of('DCTDecode')) continue; x.dict.set(PDFName.of('F'), PDFName.of('DCTDecode')); if (both) x.dict.set(PDFName.of('Filter'), PDFName.of('FlateDecode')); else x.dict.delete(PDFName.of('Filter')); } return d.save({ useObjectStreams: false }); };
    const input = await swap(false); const output = await ok(input); await expectClean(input, output, ['COMMENT-CANARY']);
    expect(await strip(await swap(true))).toEqual({ ok: false, reason: 'verification_failed' });
  });
  it('STORY-006 AC8 keys of a picture that no viewer needs go (the print-shop file name in /OPI, a place on a map, a key of a program); what shows the picture stays', async () => {
    const shown = { Interpolate: true, Intent: 'Perceptual', Name: 'Im0', Decode: [0, 1, 0, 1, 0, 1] };
    const input = await pdfOf([[DCT(src, { ...shown, OPI: { '1.3': { Type: 'OPI', F: PDFHexString.fromText('OPI-CANARY') } }, PtData: { Names: ['GPS-CANARY'] }, MyCamera: { Serial: 'CAMERA-CANARY' } })]]); const output = await ok(input);
    const [p] = await pictures(output);
    expect(p!.dict).not.toMatch(/OPI|PtData|MyCamera|CANARY/); for (const k of Object.keys(shown)) expect(p!.dict).toContain(`/${k} `);
    expect(stringsIn(output, ['GPS-CANARY', 'CAMERA-CANARY'])).toEqual([]); expect(await pixels(output)).toEqual(await pixels(input));
  });
});
