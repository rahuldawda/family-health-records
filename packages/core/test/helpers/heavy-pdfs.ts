// STORY-126: synthetic PDFs that are as heavy as real ones, and the picture codec for Node (only opening a JPEG is not the product's own code: PDF.js does it here, the browser or Android does it in the apps).
// Every name and value is made up. Not product code.
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFString, StandardFonts, type PDFPage, type PDFRef } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
// @ts-expect-error this entry of PDF.js has no types
import { JpegImage } from 'pdfjs-dist/image_decoders/pdf.image_decoders.mjs';
import { writeJpeg } from '../../src/pdf/jpeg-write.ts';
import { codecWith, type ReadJpeg } from '../../src/pdf/picture-rows.ts';
// @ts-expect-error plain ESM script of the fixture generator
import { renderOps, mulberry32 } from '../../../../fixtures/generator/raster.mjs';

const now = async (): Promise<void> => undefined;
export interface Pixels { data: Uint8Array; width: number; height: number; channels: 1 | 3 }
export function openJpeg(bytes: Uint8Array): Pixels & { components: number } {
  const j = new JpegImage({}); j.parse(bytes); const n = j.numComponents as number; const width = j.width as number; const height = j.height as number;
  return { data: Uint8Array.from(j.getData({ width, height, forceRGB: n === 3, isSourcePDF: true })), width, height, channels: n === 3 ? 3 : 1, components: n };
}
export const readJpeg: ReadJpeg = async (bytes, width, height, take) => { try { const p = openJpeg(bytes); if (p.width !== width || p.height !== height) return false; take(p.data, height, p.channels); return true; } catch { return false; } };
export const nodeCodec = codecWith(readJpeg);

// ---------- pictures
const A4: [number, number] = [595, 842]; const PT = 72;
type Op = Record<string, unknown>;
const text = (x: number, y: number, s: string, size: number, bold = false, gray = 0): Op => ({ t: 'text', x, y, s, size, bold, gray });
/** A bar code of bars `mm` wide, as gray rows: 1 is black. Not a real symbology: what counts is that every bar can still be told. */
export const BARS = [...'110100100001101001000110010011101101110010011101001100101110011001011100110110001110101111'].map(Number);
function paintBars(p: Pixels, x: number, y: number, mm: number, high: number, ppi: number): void {
  const module = (mm / 25.4) * ppi; const w = Math.round(BARS.length * module);
  for (let r = 0; r < high; r++) for (let c = 0; c < w; c++) { const v = BARS[Math.min(BARS.length - 1, Math.floor(c / module))] ? 0 : 255; for (let k = 0; k < p.channels; k++) p.data[((y + r) * p.width + x + c) * p.channels + k] = v; }
}
/** Can every bar be told in this picture? Reads one row at a time, at the middle of each bar, against the middle between black and white. */
export function readsBars(p: Pixels, x: number, y: number, mm: number, ppi: number): boolean {
  const module = (mm / 25.4) * ppi; const at = (c: number): number => p.data[(Math.round(y) * p.width + Math.floor(c)) * p.channels]!;
  return BARS.every((b, i) => (at(x + (i + 0.5) * module) < 128) === (b === 1));
}
function tinted(gray: { px: Uint8Array; W: number; H: number }, paper: [number, number, number], ink: [number, number, number]): Pixels {
  const data = new Uint8Array(gray.W * gray.H * 3);
  for (let i = 0; i < gray.px.length; i++) for (let c = 0; c < 3; c++) data[3 * i + c] = Math.round(ink[c]! + ((paper[c]! - ink[c]!) * gray.px[i]!) / 255);
  return { data, width: gray.W, height: gray.H, channels: 3 };
}
function noisy(p: Pixels, sigma: number, seed: number): Pixels {
  const r = mulberry32(seed) as () => number;
  for (let i = 0; i < p.width * p.height; i++) { const n = (r() + r() + r() - 1.5) * 2 * sigma; for (let c = 0; c < p.channels; c++) p.data[i * p.channels + c] = Math.max(0, Math.min(255, Math.round(p.data[i * p.channels + c]! * 0.95 + 4 + n))); }
  return p;
}
export const BAR_AT = { x: 60, y: 700, mm: 0.19 };
/** The picture under every page of a laboratory's report: a coloured band with its name, small print at the foot, and a bar code. */
export function letterhead(ppi: number): Pixels {
  const s = ppi / PT; const ops: Op[] = [text(40, 28, 'Example Diagnostics Lab', 20, true), text(40, 56, '12 Sample Road, Example City - 000000', 7), text(40, 820, 'This is a synthetic test document. Phone 000-000-0000. Conditions of reporting apply.', 6)];
  const p = tinted(renderOps(ops, s, mulberry32(1)), [255, 255, 255], [20, 70, 130]);
  for (let y = Math.round(70 * s); y < Math.round(76 * s); y++) for (let x = 0; x < p.width; x++) { const i = (y * p.width + x) * 3; p.data[i] = 30 + Math.round((x / p.width) * 120); p.data[i + 1] = 110; p.data[i + 2] = 170; }
  paintBars(p, Math.round(BAR_AT.x * s), Math.round(BAR_AT.y * s), BAR_AT.mm, Math.round(20 * s), ppi);
  return noisy(p, 1.5, 5);
}
export const ROWS: [string, string, string, string][] = [['Haemoglobin', '13.6', 'g/dL', '13.0 - 17.0'], ['HbA1c', '5.7', '%', '4.0 - 5.6'], ['LDL Cholesterol', '108', 'mg/dL', '< 100'], ['TSH', '2.31', 'uIU/mL', '0.40 - 4.00'], ['Creatinine', '0.87', 'mg/dL', '0.70 - 1.30'], ['Vitamin B12', '311', 'pg/mL', '211 - 911']];
/** A page of a paper report as a scanner gives it: gray or colour, with noise. The last lines are 5 and 6 point print. */
export function scannedPage(ppi: number, page: number, channels: 1 | 3 = 1): Pixels {
  const s = ppi / PT; const ops: Op[] = [text(40, 40, 'Example Diagnostics Lab', 16, true)];
  ROWS.forEach(([n, v, u, r], i) => { const y = 120 + i * 20; ops.push(text(40, y, n, 9), text(250, y, `${Number(v) + page}`, 9, true), text(330, y, u, 9), text(430, y, r, 9)); });
  for (let k = 0; k < 20; k++) ops.push(text(40, 300 + k * 14, `Comment ${page}.${k}: 0.18 1.67 30-8 5.63 <0.01 synthetic print`, k % 2 ? 6 : 5));
  const g = renderOps(ops, s, mulberry32(page)) as { px: Uint8Array; W: number; H: number };
  return noisy(channels === 1 ? { data: g.px, width: g.W, height: g.H, channels: 1 } : tinted(g, [252, 250, 244], [25, 25, 30]), 5, page + 10);
}

// ---------- files
export const jpegOf = (p: Pixels, quality = 92): Promise<Uint8Array> => writeJpeg(p.data, p.width, p.height, p.channels, quality, now);
type Extra = Record<string, unknown>;
export const putJpeg = (d: PDFDocument, bytes: Uint8Array, p: Omit<Pixels, 'data'>, extra: Extra = {}): PDFRef =>
  d.context.register(d.context.stream(bytes, { Type: 'XObject', Subtype: 'Image', Width: p.width, Height: p.height, ColorSpace: p.channels === 1 ? 'DeviceGray' : 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode', ...extra } as never));
/** Rows packed as a PNG packs them (filter 2, "up"). */
export function putFlate(d: PDFDocument, p: Pixels, extra: Extra = {}): PDFRef {
  const size = p.width * p.channels; const rows = new Uint8Array((size + 1) * p.height);
  for (let y = 0; y < p.height; y++) { rows[y * (size + 1)] = 2; for (let i = 0; i < size; i++) rows[y * (size + 1) + 1 + i] = p.data[y * size + i]! - (y > 0 ? p.data[(y - 1) * size + i]! : 0); }
  return d.context.register(d.context.stream(Uint8Array.from(deflateSync(rows)), { Type: 'XObject', Subtype: 'Image', Width: p.width, Height: p.height, ColorSpace: p.channels === 1 ? 'DeviceGray' : 'DeviceRGB', BitsPerComponent: 8, Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: p.channels, Columns: p.width }, ...extra } as never));
}
/** The bar code of the page as most programs draw it: one bit a pixel. */
function putBars(d: PDFDocument): PDFRef {
  const width = BARS.length * 4; const line = new Uint8Array(Math.ceil(width / 8)); for (let x = 0; x < width; x++) if (!BARS[x >> 2]) line[x >> 3] = line[x >> 3]! | (128 >> (x & 7));
  const rows = new Uint8Array(line.length * 60); for (let y = 0; y < 60; y++) rows.set(line, y * line.length);
  return d.context.register(d.context.stream(Uint8Array.from(deflateSync(rows)), { Type: 'XObject', Subtype: 'Image', Width: width, Height: 60, ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'FlateDecode' } as never));
}
/** A signature: thin gray strokes, 6 cm wide at 300 ppi. */
function signature(): Pixels {
  const width = 700; const height = 220; const data = new Uint8Array(width * height).fill(255);
  for (let t = 0; t < 6000; t++) { const x = Math.round(40 + t / 10); const y = Math.round(110 + 70 * Math.sin(t / 190) * Math.cos(t / 900)); for (let k = -1; k <= 1; k++) data[(y + k) * width + x] = 40; }
  return { data, width, height, channels: 1 };
}
export const draw = (page: PDFPage, name: string, ref: PDFRef, x: number, y: number, w: number, h: number): string => { page.node.setXObject(PDFName.of(name), ref); return `q ${w} 0 0 ${h} ${x} ${y} cm /${name} Do Q`; };
async function addText(d: PDFDocument, page: PDFPage, n: number, before: string[], ownFont: boolean): Promise<void> {
  const font = ownFont ? d.context.register(d.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' })) : (await d.embedFont(StandardFonts.Helvetica)).ref;
  page.node.setFontDictionary(PDFName.of('F1'), font);
  const show = (x: number, y: number, s: string, size = 9): string => `BT /F1 ${size} Tf ${x} ${y} Td ${PDFString.of(s).toString()} Tj ET`;
  const lines = [...before, show(40, 720, `Report page ${n} of Test Patient A`, 12), '0.5 w 40 712 m 555 712 l S'];
  ROWS.forEach(([a, v, u, r], i) => { const y = 690 - i * 18; lines.push(show(40, y, a), show(250, y, String(Number(v) + n)), show(330, y, u), show(430, y, r)); });
  page.node.set(PDFName.of('Contents'), d.context.register(d.context.stream(Uint8Array.from(deflateSync(Buffer.from(lines.join('\n'), 'latin1'))), { Filter: 'FlateDecode' } as never)));
}
/** A born-digital report: text over a full-page letterhead, a bar code and a signature, and every page has its own copy of each picture and of the font, as some report programs write them. `pack`: how the letterhead is stored. */
export async function letterheadReport(pages = 12, pack: 'jpeg' | 'flate' = 'jpeg', shared = false): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false }); const head = letterhead(300); const jpeg = pack === 'jpeg' ? await jpegOf(head) : null; const sign = signature(); let one: PDFRef | null = null;
  for (let n = 1; n <= pages; n++) {
    const page = d.addPage(A4); const ref: PDFRef = shared && one ? one : jpeg ? putJpeg(d, jpeg, head) : putFlate(d, head); one = ref;
    await addText(d, page, n, [draw(page, 'Im1', ref, 0, 0, ...A4), draw(page, 'Im2', putBars(d), 400, 740, 120, 20), draw(page, 'Im3', putFlate(d, sign), 380, 90, 168, 53)], true);
  }
  return d.save({ useObjectStreams: false });
}
/** A scanned report: one picture a page and no text. `ocr`: with the invisible text a scanner program adds. */
export async function scannedReport(pages = 5, ppi = 300, channels: 1 | 3 = 1, ocr = false): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false });
  for (let n = 1; n <= pages; n++) {
    const p = scannedPage(ppi, n, channels); const page = d.addPage(A4); const ops = draw(page, 'Im1', putJpeg(d, await jpegOf(p), p), 0, 0, ...A4);
    if (ocr) { page.node.setFontDictionary(PDFName.of('F1'), (await d.embedFont(StandardFonts.Helvetica)).ref); }
    page.node.set(PDFName.of('Contents'), d.context.register(d.context.stream(ocr ? `${ops}\nBT 3 Tr /F1 9 Tf 40 700 Td (Haemoglobin ${13.6 + n} g/dL) Tj ET` : ops)));
  }
  return d.save({ useObjectStreams: false });
}
/** Two scanned pages, two typed pages over a PNG letterhead with a soft mask that hides nothing, and a photo page. */
export async function mixedReport(): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false }); const head = letterhead(200);
  for (let n = 1; n <= 2; n++) { const p = scannedPage(300, n, 3); const page = d.addPage(A4); page.node.set(PDFName.of('Contents'), d.context.register(d.context.stream(draw(page, 'Im1', putJpeg(d, await jpegOf(p), p), 0, 0, ...A4)))); }
  const mask = putFlate(d, { data: new Uint8Array(head.width * head.height).fill(255), width: head.width, height: head.height, channels: 1 }); const ref = putFlate(d, head, { SMask: mask });
  for (let n = 3; n <= 4; n++) { const page = d.addPage(A4); await addText(d, page, n, [draw(page, 'Im1', ref, 0, 0, ...A4)], false); }
  return d.save({ useObjectStreams: false });
}

// ---------- what a reader makes of a file
/** Every piece of text with its place, font size and width, as PDF.js reads it. */
export async function placedText(bytes: Uint8Array): Promise<string[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), enableXfa: false, useSystemFonts: false, verbosity: 0 }); const doc = await task.promise;
  try {
    const out: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) for (const i of (await (await doc.getPage(p)).getTextContent()).items) if ('str' in i) out.push(`${p} ${i.str} ${(i.transform as number[]).join()} ${i.width} ${i.height}`);
    return out;
  } finally { await task.destroy(); }
}
/** The JPEG pictures of a file, in the order of its objects. */
export async function jpegsOf(bytes: Uint8Array): Promise<(Pixels & { components: number; size: number; space: string })[]> {
  const d = await PDFDocument.load(bytes, { updateMetadata: false });
  return d.context.enumerateIndirectObjects().flatMap(([, o]) => {
    const s = o as unknown as { dict?: { get(n: PDFName): unknown }; getContents?(): Uint8Array };
    return s.dict && s.getContents && String(s.dict.get(PDFName.of('Filter'))) === '/DCTDecode' ? [{ ...openJpeg(s.getContents()), size: s.getContents().length, space: String(s.dict.get(PDFName.of('ColorSpace'))) }] : [];
  });
}
