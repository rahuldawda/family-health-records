// STORY-126 (OD-058): the app makes a PDF smaller by itself, and it reads the same. Acceptance tests of the qa-lead, written from the story's six criteria and not from the code.
// The floor is read from SETTINGS, so a higher one needs no change here; 200 ppi is the absolute minimum whatever SETTINGS says (at 150 the narrowest bar code is lost).
// Synthetic files only. In Node a JPEG is opened by PDF.js; the browser's own decoder is proven by e2e/web/STORY-126-smaller-pdf.spec.ts, and Android's only on Android.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream, type PDFContext, type PDFObject, type PDFPage } from '@cantoo/pdf-lib';
import encodeQR from 'qr';
import decodeQR from 'qr/decode.js';
import { describe, expect, it } from 'vitest';
import { prepareUpload, type UploadPorts } from '../src/extraction/upload-job.ts';
import { writeJpeg } from '../src/pdf/jpeg-write.ts';
import { codecWith, type PictureCodec, type PictureJob } from '../src/pdf/picture-rows.ts';
import { SETTINGS, shrinkPdf, type ShrinkOptions } from '../src/pdf/shrink.ts';
import { stripActiveContent } from '../src/pdf/strip.ts';
import { BAR_AT, BARS, draw, jpegOf, jpegsOf, letterhead, letterheadReport, nodeCodec, openJpeg, placedText, putFlate, putJpeg, readJpeg, scannedReport, type Pixels } from './helpers/heavy-pdfs.ts';
import { ACTIVE_NAMES, inspect, namesIn } from './helpers/pdf-scan.ts';
// @ts-expect-error plain ESM script of the fixture generator
import { GLYPHS } from '../../../fixtures/generator/font.mjs';

const SLOW = 120_000; // making a heavy file takes seconds on a busy runner; the time limits of the product are tested on their own below
const LEAST_PPI = 200;
const A4 = [595, 842] as const;
const now = async (): Promise<void> => undefined;
/** A file built here, without the empty list of annotations that the library gives every page: the strip takes those off. For files that are too hostile for the strip itself. */
const bare = (d: PDFDocument): Promise<Uint8Array> => { for (const p of d.getPages()) p.node.delete(N('Annots')); return d.save({ useObjectStreams: false }); };
const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');
const shrink = (cleaned: Uint8Array, more: Partial<ShrinkOptions> = {}) => shrinkPdf(cleaned, { inspect, codec: nodeCodec, ...more });
async function clean(raw: Uint8Array): Promise<Uint8Array> { const r = await stripActiveContent(raw, { inspect }); if (!r.ok) throw new Error(`the strip refused a synthetic file: ${r.reason}`); return r.bytes; }
async function smaller(cleaned: Uint8Array, more: Partial<ShrinkOptions> = {}) { const r = await shrink(cleaned, more); if (!r.ok) throw new Error(`not made smaller: ${r.reason}`); return r; }

// ---------- the files, each made and shrunk once
const once = <T,>(make: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= make()); };
const both = (make: () => Promise<Uint8Array>) => once(async () => { const before = await clean(await make()); return { before, after: (await smaller(before)).bytes }; });
const HEAVY = {
  'a typed report over a JPEG letterhead, one copy a page': both(() => letterheadReport(2)),
  'a typed report over a PNG-packed letterhead': both(() => letterheadReport(1, 'flate')),
  'a grey scan at 300 ppi': both(() => scannedReport(1, 300, 1)),
  'a colour scan at 300 ppi with a hidden text layer': both(() => scannedReport(1, 300, 3, true)),
  'a grey scan at 400 ppi': both(() => scannedReport(1, 400, 1)),
};
type Name = keyof typeof HEAVY; const names = Object.keys(HEAVY) as Name[]; const scans = names.filter((n) => n.includes('scan'));

// ---------- an independent look at a file
const N = (k: string): PDFName => PDFName.of(k);
const open = (b: Uint8Array): Promise<PDFDocument> => PDFDocument.load(b, { updateMetadata: false });
const isPicture = (d: PDFDict): boolean => String(d.lookup(N('Subtype'))) === '/Image';
/** An object written out with everything it refers to. Of a picture only that it is there; of any other stream its opened bytes, so how it is packed does not count. */
function spell(o: PDFObject | undefined, ctx: PDFContext, path: readonly string[] = []): string {
  if (o instanceof PDFRef) return path.includes(o.tag) ? 'again' : spell(ctx.lookup(o), ctx, [...path, o.tag]);
  const dict = (d: PDFDict, skip: readonly string[]): string => `<<${d.entries().filter(([k]) => !skip.includes(k.decodeText())).map(([k, v]) => `${k.decodeText()} ${spell(v, ctx, path)}`).sort().join(' ')}>>`;
  if (o instanceof PDFStream) return isPicture(o.dict) ? 'PICTURE' : `${dict(o.dict, ['Filter', 'DecodeParms', 'Length'])}${sha(o instanceof PDFRawStream ? decodePDFRawStream(o).decode() : o.getContents())}`;
  if (o instanceof PDFDict) return dict(o, ['Parent']);
  if (o instanceof PDFArray) return `[${o.asArray().map((v) => spell(v, ctx, path)).join(' ')}]`;
  return String(o);
}
const pagesOf = async (b: Uint8Array): Promise<string[]> => { const d = await open(b); return d.getPages().map((p) => spell(p.node, d.context)); };
/** The pictures of every page by their name there: their bytes, and their dictionary. */
async function picturesOf(b: Uint8Array): Promise<Map<string, { bytes: Uint8Array; says: string; width: number; height: number }>> {
  const d = await open(b); const out = new Map<string, { bytes: Uint8Array; says: string; width: number; height: number }>();
  d.getPages().forEach((p, i) => { const x = p.node.Resources()?.lookup(N('XObject')); if (x instanceof PDFDict) for (const [k] of x.entries()) { const s = x.lookup(k); if (s instanceof PDFRawStream && isPicture(s.dict)) out.set(`${i + 1} ${k.decodeText()}`, { bytes: s.getContents(), says: s.dict.entries().map(([a, v]) => `${a.decodeText()} ${v instanceof PDFRef ? 'ref' : String(v)}`).sort().join(' '), width: Number(String(s.dict.lookup(N('Width')))), height: Number(String(s.dict.lookup(N('Height')))) }); } });
  return out;
}
const same = (a: { bytes: Uint8Array; says: string } | undefined, b: { bytes: Uint8Array; says: string } | undefined): boolean => a !== undefined && b !== undefined && a.says === b.says && sha(a.bytes) === sha(b.bytes);

/** The characters a report uses, each as 35 dots less their mean, and how long that is. */
const SHAPES = Object.entries(GLYPHS as Record<string, boolean[][]>).filter(([g]) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:-/<>%()+'.includes(g)).map(([g, rows]) => { const dots = rows.flat().map(Number); const m = dots.reduce((a, b) => a + b, 0) / 35; const d = dots.map((v) => v - m); return { g, d, size: Math.hypot(...d) }; });
/** Reads print in a picture of a whole A4 page: what stands in each place of a line, by which character fits the dots best. It knows where the line is and nothing of what it says. */
function readLine(p: Pixels, x: number, y: number, size: number, length: number): string {
  const s = p.width / A4[0]; const t = p.height / A4[1]; const k = size * s * 0.095; const down = size * t * 0.095; const top = (y + size * 0.12) * t; let out = ''; // the picture fills the page, so a width rounded up by one dot must not move the lines
  const ink = (a: number, b: number): number => 255 - p.data[(b * p.width + a) * p.channels]!;
  const dark = (cx: number, cy: number): number => { const a = Math.floor(cx - 0.5); const b = Math.floor(cy - 0.5); const fx = cx - 0.5 - a; const fy = cy - 0.5 - b; return (ink(a, b) * (1 - fx) + ink(a + 1, b) * fx) * (1 - fy) + (ink(a, b + 1) * (1 - fx) + ink(a + 1, b + 1) * fx) * fy; };
  for (let i = 0; i < length; i++) {
    const seen: number[] = []; for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) seen.push(dark(x * s + i * 6 * k + (c + 0.5) * k, top + (r + 0.5) * down));
    if (Math.max(...seen) < 60) { out += ' '; continue; }
    const m = seen.reduce((a, b) => a + b, 0) / 35; const length35 = Math.hypot(...seen.map((v) => v - m)); let best = -2; let ch = '?';
    for (const { g, d, size: n } of SHAPES) { const fit = seen.reduce((sum, v, j) => sum + (v - m) * d[j]!, 0) / length35 / n; if (fit > best) { best = fit; ch = g; } }
    out += ch;
  }
  return out;
}
/** What the ten lines of 5 point print lost: digits and decimal points that are read wrong, and the share of all characters that is. */
function lost(p: Pixels): { numbers: number; share: number } {
  let numbers = 0; let wrong = 0; let all = 0;
  for (const l of FIVE_POINT) { const got = readLine(p, 40, l.y, 5, l.says.length); [...l.says].forEach((c, i) => { all++; if (got[i] === c) return; wrong++; if (/[\d.]/.test(c)) numbers++; }); }
  return { numbers, share: wrong / all };
}
/** How far the darkest light bar is from the lightest dark one, in the bar code of a letterhead. Above 0 there is a level that tells every bar. Nine rows are averaged, as a bar code reader does, and it reads between pixels. */
function barGap(p: Pixels): number {
  const ppi = (p.width * 72) / A4[0]; const m = (BAR_AT.mm / 25.4) * ppi; const y = Math.round(((BAR_AT.y + 10) * ppi) / 72); const row = new Float64Array(p.width); for (let r = -4; r <= 4; r++) for (let x = 0; x < p.width; x++) row[x] = row[x]! + p.data[((y + r) * p.width + x) * p.channels]! / 9;
  const bars = BARS.map((black, i) => { const x = (BAR_AT.x * ppi) / 72 + (i + 0.5) * m - 0.5; const a = Math.floor(x); return { black, light: row[a]! * (1 - x + a) + row[a + 1]! * (x - a) }; });
  return Math.min(...bars.filter((b) => !b.black).map((b) => b.light)) - Math.max(...bars.filter((b) => b.black).map((b) => b.light));
}
/** The lines of 5 point print of `scannedPage`, and where they are. */
const FIVE_POINT = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18].map((k) => ({ y: 300 + k * 14, says: `Comment 1.${k}: 0.18 1.67 30-8 5.63 <0.01 synthetic print`.toUpperCase() }));
/** The same picture as it would be with fewer dots: to show that the readers here can fail. */
async function atPpi(p: Pixels, ppi: number): Promise<Pixels> {
  const width = Math.round((A4[0] * ppi) / 72); const height = Math.round((A4[1] * ppi) / 72); const job: PictureJob = { kind: 'flate', bytes: Uint8Array.from(deflateSync(p.data)), predictor: 1, width: p.width, height: p.height, channels: p.channels, toWidth: width, toHeight: height, quality: 90 };
  return openJpeg((await nodeCodec.encode(job, now))!.bytes);
}

const noise = (size: number, seed = 7): Uint8Array => { const out = new Uint8Array(size); let a = seed; for (let i = 0; i < size; i++) { a = (Math.imul(a, 1103515245) + 12345) >>> 0; out[i] = 90 + ((a >>> 16) % 80); } return out; };
const square = (side: number, channels: 1 | 3 = 1, seed = 7): Pixels => ({ data: noise(side * side * channels, seed), width: side, height: side, channels });
const write = (d: PDFDocument, page: PDFPage, ops: string): void => page.node.set(N('Contents'), d.context.register(d.context.stream(ops)));

describe('STORY-126 AC1 smaller, and nobody is asked', () => {
  it.each(names)('STORY-126 AC1 %s: less than half of the cleaned file, with every page', async (name) => {
    const { before, after } = await HEAVY[name]();
    expect(after.length, 'much smaller, as the owner asked').toBeLessThan(before.length / 2);
    expect((await open(after)).getPageCount()).toBe((await open(before)).getPageCount());
  }, SLOW);

  it('STORY-126 AC1 the letterhead that every page has as its own copy is stored once', async () => {
    const { before, after } = await HEAVY['a typed report over a JPEG letterhead, one copy a page']();
    expect(await jpegsOf(before)).toHaveLength(2); expect(await jpegsOf(after)).toHaveLength(1);
    expect([...(await picturesOf(after)).keys()].filter((k) => k.endsWith('Im1')), 'and both pages still show it').toEqual(['1 Im1', '2 Im1']);
  }, SLOW);

  it('STORY-126 AC1 a grey scan stays grey, a colour one stays colour', async () => {
    expect((await jpegsOf((await HEAVY['a grey scan at 300 ppi']()).after)).map((p) => [p.components, p.space])).toEqual([[1, '/DeviceGray']]);
    expect((await jpegsOf((await HEAVY['a colour scan at 300 ppi with a hidden text layer']()).after)).map((p) => [p.components, p.space])).toEqual([[3, '/DeviceRGB']]);
  }, SLOW);
});

describe('STORY-126 AC2 the same text in the same place', () => {
  it.each(names)('STORY-126 AC2 %s: every piece of text has the same place, size and width', async (name) => {
    const { before, after } = await HEAVY[name](); const text = await placedText(before);
    if (!name.includes('scan') || name.includes('text layer')) expect(text.length, 'the file has text to compare').toBeGreaterThan(0);
    expect(await placedText(after)).toEqual(text);
  }, SLOW);

  it.each(names)('STORY-126 AC2 %s: what each page draws, its lines and its fonts are as they were, and no picture was added', async (name) => {
    const { before, after } = await HEAVY[name]();
    expect(await pagesOf(after)).toEqual(await pagesOf(before));
  }, SLOW);
});

describe('STORY-126 AC3 enough detail stays', () => {
  it('STORY-126 AC3 the floor itself is never under 200 ppi, for a page or for a smaller picture', () => {
    expect(SETTINGS.page.ppi).toBeGreaterThanOrEqual(LEAST_PPI); expect(SETTINGS.detail.ppi).toBeGreaterThanOrEqual(SETTINGS.page.ppi);
  });

  it.each(names)('STORY-126 AC3 %s: the picture of the page keeps the floor', async (name) => {
    const { before, after } = await HEAVY[name](); const pages = [...(await picturesOf(after))].filter(([k]) => k.endsWith('Im1')); expect(pages.length).toBeGreaterThan(0);
    expect((await picturesOf(before)).get('1 Im1')!.width, 'the source has more than the floor').toBeGreaterThanOrEqual(Math.floor((300 * A4[0]) / 72));
    for (const [k, p] of pages) { const ppi = Math.min((p.width * 72) / A4[0], (p.height * 72) / A4[1]); expect(ppi, k).toBeGreaterThanOrEqual(SETTINGS.page.ppi); expect(ppi, k).toBeGreaterThanOrEqual(LEAST_PPI); }
  }, SLOW);

  it.each(scans)('STORY-126 AC3 %s: 5 point print can still be read, every digit and decimal point of it', async (name) => {
    const { before, after } = await HEAVY[name](); const [a] = await jpegsOf(before); const [b] = await jpegsOf(after); expect(lost(a!)).toEqual({ numbers: 0, share: 0 });
    expect(lost(b!).numbers, 'digits and points read wrong').toBe(0); expect(lost(b!).share, 'of all characters').toBeLessThan(0.01);
  }, SLOW);

  it.each(names.filter((n) => n.includes('letterhead')))('STORY-126 AC3 %s: every bar of 0.19 mm in the letterhead can still be told', async (name) => {
    const [p] = await jpegsOf((await HEAVY[name]()).after); expect(barGap(p!)).toBeGreaterThan(0);
  }, SLOW);

  it('STORY-126 AC3 the readers of these tests can fail: at 150 ppi the same bars cannot be told, and at 120 digits are read wrong', async () => {
    const [scan] = await jpegsOf((await HEAVY['a grey scan at 300 ppi']()).before); expect(lost(await atPpi(scan!, 120)).numbers).toBeGreaterThan(0);
    expect(barGap(letterhead(300))).toBeGreaterThan(50); expect(barGap(await atPpi(letterhead(300), 150))).toBeLessThan(0);
  }, SLOW);

  it('STORY-126 AC3 a QR code with modules of a third of a millimetre on a scanned page is still decoded', async () => {
    const says = 'https://example.org/synthetic-report/000'; const code = encodeQR(says, 'raw', { border: 4 }); const p = letterhead(300); const at = { x: 1500, y: 900 }; const m = 4; const side = code.length * m;
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) for (let c = 0; c < 3; c++) p.data[((at.y + y) * p.width + at.x + x) * 3 + c] = code[Math.floor(y / m)]![Math.floor(x / m)] ? 15 : 245;
    const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); write(d, page, draw(page, 'Im1', putJpeg(d, await jpegOf(p), p), 0, 0, ...A4));
    const r = await smaller(await clean(await d.save({ useObjectStreams: false }))); expect(r.pictures).toBe(1); const [q] = await jpegsOf(r.bytes); const s = q!.width / p.width; const width = Math.floor(side * s);
    const data = new Uint8Array(width * width * 4).fill(255); for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) data[(y * width + x) * 4 + c] = q!.data[((Math.round(at.y * s) + y) * q!.width + Math.round(at.x * s) + x) * 3 + c]!;
    expect(decodeQR({ width, height: width, data })).toBe(says);
  }, SLOW);

  it('STORY-126 AC3 a light signature and a one-bit bar code are kept byte for byte', async () => {
    const { before, after } = await HEAVY['a typed report over a JPEG letterhead, one copy a page'](); const a = await picturesOf(before); const b = await picturesOf(after);
    for (const k of ['1 Im2', '1 Im3', '2 Im2', '2 Im3']) expect(same(a.get(k), b.get(k)), k).toBe(true);
  }, SLOW);

  it('STORY-126 AC3 a heavy signature, 900 ppi where it is drawn, keeps the higher floor of a small picture and its thin strokes', async () => {
    const width = 2100; const height = 660; const data = noise(width * height); for (let i = 0; i < data.length; i++) data[i] = 215 + (data[i]! % 30);
    const stroke = (t: number): [number, number] => [Math.round(120 + t / 10), Math.round(330 + 200 * Math.sin(t / 2900))]; for (let t = 0; t < 18_000; t++) { const [x, y] = stroke(t); for (let k = -3; k <= 3; k++) data[(y + k) * width + x] = 40; }
    const sign: Pixels = { data, width, height, channels: 1 }; const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); write(d, page, draw(page, 'Im1', putJpeg(d, await jpegOf(sign), sign), 380, 90, 168, 52.8));
    const r = await smaller(await clean(await d.save({ useObjectStreams: false }))); const [p] = await jpegsOf(r.bytes); expect((p!.width * 72) / 168).toBeGreaterThanOrEqual(SETTINGS.detail.ppi);
    const s = p!.width / width; let found = 0; let asked = 0;
    for (let t = 0; t < 18_000; t += 90) { const [x, y] = stroke(t); const at = (dy: number): number => p!.data[Math.floor((y + dy) * s) * p!.width + Math.floor(x * s)]!; asked++; if (at(0) < 110 && at(-30) > 180 && at(30) > 180) found++; }
    expect(found / asked, 'the stroke is dark and thin where it was').toBeGreaterThan(0.95);
  }, SLOW);

  /** Asks only which size a picture would get, and writes nothing. */
  const asks = async (build: (d: PDFDocument) => void | Promise<void>): Promise<PictureJob[]> => {
    const d = await PDFDocument.create({ updateMetadata: false }); await build(d); const jobs: PictureJob[] = [];
    await shrink(await bare(d), { codec: { keepsGrey: true, encode: async (job) => { jobs.push(job); return null; } } }); return jobs;
  };
  const SIDE = 1600;
  it.each<[string, number, (d: PDFDocument) => void]>([
    ['drawn small on one page and large on another: the large one counts', 300, (d) => { const ref = putFlate(d, square(SIDE)); for (const w of [30, 300]) { const page = d.addPage([...A4]); write(d, page, draw(page, 'Im1', ref, 40, 40, w, w)); } }],
    ['turned by 90 degrees', 300, (d) => { const page = d.addPage([...A4]); page.node.setXObject(N('Im1'), putFlate(d, square(SIDE))); write(d, page, 'q 0 300 -300 0 400 100 cm /Im1 Do Q'); }],
    ['on a page whose unit is two points', 300, (d) => { const page = d.addPage([...A4]); page.node.set(N('UserUnit'), d.context.obj(2)); write(d, page, draw(page, 'Im1', putFlate(d, square(SIDE)), 40, 40, 150, 150)); }],
    ['inside a form that is drawn three times as large', 300, (d) => {
      const page = d.addPage([...A4]); const inner = putFlate(d, square(SIDE)); const form = d.context.register(d.context.stream('q 100 0 0 100 0 0 cm /Im1 Do Q', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100], Resources: { XObject: { Im1: inner } } } as never));
      page.node.setXObject(N('Fm1'), form); write(d, page, 'q 3 0 0 3 50 50 cm /Fm1 Do Q');
    }],
  ])('STORY-126 AC3 a picture %s: it is never made with less than the floor for the largest size it is seen at', async (_n, points, build) => {
    const jobs = await asks(build); expect(jobs, 'the picture was looked at').toHaveLength(1); for (const j of jobs) expect((Math.min(j.toWidth, j.toHeight) * 72) / points).toBeGreaterThanOrEqual(Math.min(SETTINGS.page.ppi, (SIDE * 72) / points));
  }, SLOW);

  it('STORY-126 AC3 a picture that is drawn small, and large inside a pattern, which is not followed: it is left, or keeps the floor for the large size', async () => {
    const jobs = await asks((d) => {
      const page = d.addPage([...A4]); const ref = putFlate(d, square(SIDE)); const tile = d.context.register(d.context.stream('q 300 0 0 300 0 0 cm /Im1 Do Q', { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 300, 300], XStep: 300, YStep: 300, Resources: { XObject: { Im1: ref } } } as never));
      const small = draw(page, 'Im1', ref, 400, 40, 30, 30); (page.node.Resources() as PDFDict).set(N('Pattern'), d.context.obj({ P1: tile })); write(d, page, `${small}\n/Pattern cs /P1 scn 0 0 300 300 re f`);
    });
    for (const j of jobs) expect((Math.min(j.toWidth, j.toHeight) * 72) / 300).toBeGreaterThanOrEqual(SETTINGS.page.ppi);
  }, SLOW);

  it('STORY-126 AC3 a photo of a page (not the shape of paper) keeps more than the floor, because the paper in it is smaller', async () => {
    const jobs = await asks((d) => { const page = d.addPage([600, 800]); const p: Pixels = { data: noise(3600 * 4800), width: 3600, height: 4800, channels: 1 }; write(d, page, draw(page, 'Im1', putFlate(d, p), 0, 0, 600, 800)); });
    expect(jobs).toHaveLength(1); expect((jobs[0]!.toWidth * 72) / 600).toBeGreaterThanOrEqual(SETTINGS.page.ppi * SETTINGS.photo);
  }, SLOW);

  it('STORY-126 AC1 a scan at 600 ppi is not too large to be looked at', async () => {
    const width = 4960; const height = 7016; const row = noise(width); const data = new Uint8Array(width * height); for (let y = 0; y < height; y++) data.set(row, y * width);
    const jobs = await asks((d) => { const page = d.addPage([...A4]); const ref = d.context.register(d.context.stream(Uint8Array.from(deflateSync(data, { level: 1 })), { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode' } as never)); write(d, page, draw(page, 'Im1', ref, 0, 0, ...A4)); });
    expect(jobs).toHaveLength(1); expect(jobs[0]!.toWidth).toBeLessThan(width); expect((jobs[0]!.toWidth * 72) / A4[0]).toBeGreaterThanOrEqual(SETTINGS.page.ppi);
  }, SLOW);
});

describe('STORY-126 AC4 never worse', () => {
  it.each<[string, number]>([['a scan at 150 ppi', 150], ['a scan at 120 ppi', 120]])('STORY-126 AC4 %s is below the floor: its picture is not written again', async (_n, ppi) => {
    const before = await clean(await scannedReport(1, ppi, 1)); const r = await shrink(before); const after = r.ok ? r.bytes : before;
    expect(same((await picturesOf(before)).get('1 Im1'), (await picturesOf(after)).get('1 Im1')), 'same bytes, same size').toBe(true);
  }, SLOW);

  it('STORY-126 AC4 a picture that would save too little is left, and one that saves enough is not', async () => {
    const before = await clean(await scannedReport(1, 300, 1)); const old = (await picturesOf(before)).get('1 Im1')!;
    /** The real codec, its JPEG filled up with comments to exactly `size` bytes. */
    const filled = (size: number): PictureCodec => ({ keepsGrey: true, encode: async (job, pace) => { const r = await nodeCodec.encode(job, pace); if (!r) return null; const parts = [Buffer.from(r.bytes.subarray(0, 2))]; let left = size - r.bytes.length; while (left > 0) { let n = Math.min(left, 65_000); if (left - n > 0 && left - n < 4) n -= 4; parts.push(Buffer.concat([Buffer.from([0xff, 0xfe, (n - 2) >> 8, (n - 2) & 255]), Buffer.alloc(n - 4, 32)])); left -= n; } parts.push(Buffer.from(r.bytes.subarray(2))); return { bytes: Uint8Array.from(Buffer.concat(parts)), channels: r.channels }; } });
    const most = Math.floor(old.bytes.length * (1 - SETTINGS.minSaving));
    const little = await shrink(before, { codec: filled(most + 500) }); expect(same(old, (await picturesOf(little.ok ? little.bytes : before)).get('1 Im1'))).toBe(true);
    const enough = await smaller(before, { codec: filled(most - 500) }); expect(enough.pictures).toBe(1); expect(same(old, (await picturesOf(enough.bytes)).get('1 Im1'))).toBe(false);
  }, SLOW);

  it('STORY-126 AC4 the kinds of picture that ADR leaves alone keep every byte, in a file where an ordinary picture is made smaller', async () => {
    const d = await PDFDocument.create({ updateMetadata: false }); const S = 400; const page = d.addPage([...A4]); const ops: string[] = []; let n = 0;
    const put = (name: string, dict: Record<string, unknown>, bytes: Uint8Array): void => place(name, d.context.register(d.context.stream(bytes, { Type: 'XObject', Subtype: 'Image', Width: S, Height: S, BitsPerComponent: 8, Filter: 'FlateDecode', ...dict } as never)));
    const place = (name: string, ref: PDFRef): void => { ops.push(draw(page, name, ref, 30 + (n % 6) * 80, 60 + Math.floor(n / 6) * 80, 30, 30)); n++; }; // 960 ppi, far over any floor
    const packed = (size: number, seed: number): Uint8Array => Uint8Array.from(deflateSync(noise(size, seed))); const grey = packed(S * S, 11); const rgb = packed(S * S * 3, 12);
    const tint = d.context.register(d.context.obj({ FunctionType: 2, Domain: [0, 1], C0: [0, 0, 0, 0], C1: [0, 1, 0, 0], N: 1 }));
    put('Cmyk', { ColorSpace: 'DeviceCMYK' }, packed(S * S * 4, 13));
    put('Palette', { ColorSpace: ['Indexed', 'DeviceRGB', 255, d.context.register(d.context.stream(noise(768, 14)))] }, grey);
    put('OneBit', { ColorSpace: 'DeviceGray', BitsPerComponent: 1, Width: 1600, Height: 1600 }, packed(320_000, 15));
    put('Stencil', { ImageMask: true, BitsPerComponent: 1, Width: 1600, Height: 1600 }, packed(320_000, 16));
    put('ColourKey', { ColorSpace: 'DeviceGray', Mask: [100, 120] }, grey);
    const veil = d.context.register(d.context.stream(packed(S * S, 17), { Type: 'XObject', Subtype: 'Image', Width: S, Height: S, BitsPerComponent: 8, ColorSpace: 'DeviceGray', Filter: 'FlateDecode' } as never)); put('Transparent', { ColorSpace: 'DeviceRGB', SMask: veil }, rgb);
    put('Inverted', { ColorSpace: 'DeviceGray', Decode: [1, 0] }, grey);
    put('Separation', { ColorSpace: ['Separation', 'Spot', 'DeviceCMYK', tint] }, grey);
    put('DeviceN', { ColorSpace: ['DeviceN', ['Spot'], 'DeviceCMYK', tint] }, grey);
    put('Lab', { ColorSpace: ['Lab', { WhitePoint: [0.9505, 1, 1.089], Range: [-100, 100, -100, 100] }] }, rgb);
    put('SixteenBit', { ColorSpace: 'DeviceGray', BitsPerComponent: 16 }, packed(S * S * 2, 18));
    put('Jpeg2000', { ColorSpace: 'DeviceRGB', Filter: 'JPXDecode' }, noise(40_000, 19));
    put('Jbig2', { ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'JBIG2Decode' }, noise(40_000, 20));
    put('Fax', { ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'CCITTFaxDecode' }, noise(40_000, 21));
    const jpeg = await jpegOf(square(S, 3, 22), 95);
    put('JpegOtherSize', { ColorSpace: 'DeviceRGB', Filter: 'DCTDecode', Width: S * 2 }, jpeg); put('JpegOtherColours', { ColorSpace: 'DeviceCMYK', Filter: 'DCTDecode' }, jpeg); put('JpegCutShort', { ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' }, jpeg.slice(0, Math.floor(jpeg.length * 0.6)));
    place('PlainFlate', putFlate(d, square(S, 1, 23))); place('PlainJpeg', putJpeg(d, await jpegOf(square(S, 3, 24), 95), { width: S, height: S, channels: 3 }));
    write(d, page, ops.join('\n')); const before = await bare(d); const r = await smaller(before); const a = await picturesOf(before); const b = await picturesOf(r.bytes);
    expect(a.size).toBe(19); expect([...b.keys()].sort()).toEqual([...a.keys()].sort());
    expect([...a].filter(([k, p]) => !same(p, b.get(k))).map(([k]) => k).sort(), 'only the two ordinary pictures are new').toEqual(['1 PlainFlate', '1 PlainJpeg']);
    const veils = async (f: Uint8Array): Promise<string[]> => { const doc = await open(f); return doc.context.enumerateIndirectObjects().flatMap(([, o]) => { const m = o instanceof PDFRawStream ? o.dict.lookup(N('SMask')) : undefined; return m instanceof PDFRawStream ? [sha(decodePDFRawStream(m).decode())] : []; }); };
    expect(await veils(r.bytes), 'what makes a picture transparent is still there').toEqual(await veils(before)); expect(await veils(before)).toHaveLength(1);
  }, SLOW);

  it('STORY-126 AC4 the colour profile of a picture that is made smaller is still there, unchanged', async () => {
    const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); const profile = noise(3000, 31); const p = square(1200, 3);
    const space = d.context.obj(['ICCBased', d.context.register(d.context.stream(Uint8Array.from(deflateSync(profile)), { N: 3, Alternate: 'DeviceRGB', Filter: 'FlateDecode' } as never))]); write(d, page, draw(page, 'Im1', putJpeg(d, await jpegOf(p), p, { ColorSpace: space }), 40, 40, 100, 100));
    const r = await smaller(await clean(await d.save({ useObjectStreams: false }))); expect(r.pictures).toBe(1); const doc = await open(r.bytes);
    const kept = doc.context.enumerateIndirectObjects().flatMap(([, o]) => { const c = o instanceof PDFRawStream && isPicture(o.dict) ? o.dict.lookup(N('ColorSpace')) : undefined; const s = c instanceof PDFArray ? c.lookup(1) : undefined; return s instanceof PDFRawStream ? [sha(decodePDFRawStream(s).decode())] : []; });
    expect(kept).toEqual([sha(profile)]);
  }, SLOW);

  it.each(names)('STORY-126 AC4 %s: a second pass changes nothing', async (name) => {
    expect(await shrink((await HEAVY[name]()).after)).toEqual({ ok: false, reason: 'nothing_to_shrink' });
  }, SLOW);

  const REPORTS = resolve(import.meta.dirname, '../../../fixtures/reports'); const fixtures = readdirSync(REPORTS).filter((n) => existsSync(resolve(REPORTS, n, 'report.pdf')));
  it('STORY-126 AC4 every synthetic report: never larger, never a failure, the same text in the same place, and a second pass changes nothing', async () => {
    expect(fixtures.length).toBeGreaterThan(20); const wrong: string[] = [];
    for (const name of fixtures) {
      const before = await clean(Uint8Array.from(readFileSync(resolve(REPORTS, name, 'report.pdf')))); const r = await shrink(before);
      if (!r.ok) { if (r.reason !== 'nothing_to_shrink') wrong.push(`${name}: ${r.reason}`); continue; }
      if (r.bytes.length >= before.length) wrong.push(`${name}: not smaller`); if (JSON.stringify(await placedText(r.bytes)) !== JSON.stringify(await placedText(before))) wrong.push(`${name}: the text moved`);
      const again = await shrink(r.bytes); if (again.ok || again.reason !== 'nothing_to_shrink') wrong.push(`${name}: a second pass made another file`);
    }
    expect(wrong).toEqual([]);
  }, SLOW);
});

/** A small heavy file: one page with a line of text and two pictures that can be made smaller. */
const light = once(async () => {
  const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); page.node.setFontDictionary(N('F1'), d.context.register(d.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' }))); const a = square(1000, 1, 41); const b = square(1000, 3, 42);
  write(d, page, `${draw(page, 'Im1', putFlate(d, a), 40, 40, 80, 80)}\n${draw(page, 'Im2', putJpeg(d, await jpegOf(b), b), 200, 40, 80, 80)}\nBT /F1 12 Tf 40 700 Td (Haemoglobin 13.6 g/dL) Tj ET`); return clean(await d.save({ useObjectStreams: false }));
});

describe('STORY-126 AC5 clean and checked', () => {
  it('STORY-126 AC5 a file with a script, an attachment and properties: after cleaning and this step nothing active and no properties are left', async () => {
    const d = await open(await light()); d.addJavaScript('x', 'app.alert(1)'); await d.attach(new Uint8Array([1, 2, 3]), 'a.txt'); d.setAuthor('Synthetic Author'); d.setProducer('Synthetic Producer'); const raw = await d.save({ useObjectStreams: false });
    expect(namesIn(raw, ACTIVE_NAMES).length, 'the picked file is active').toBeGreaterThan(0); const r = await smaller(await clean(raw));
    expect(namesIn(r.bytes, ACTIVE_NAMES)).toEqual([]); expect(Buffer.from(r.bytes).includes('/Info')).toBe(false); expect(r.pictures).toBe(2);
  }, SLOW);

  it('STORY-126 AC5 a file that still has active content is never given back: the same check as for the cleaned file', async () => {
    const d = await open(await light()); d.addJavaScript('x', 'app.alert(1)'); const quiet = async (b: Uint8Array) => ({ ...(await inspect(b)), hasJSActions: false }); // the engine sees nothing: the check of the bytes has to
    expect(await shrink(await d.save({ useObjectStreams: false }), { inspect: quiet })).toEqual({ ok: false, reason: 'verification_failed' });
  }, SLOW);

  it.each<[string, (v: Awaited<ReturnType<typeof inspect>>) => Awaited<ReturnType<typeof inspect>>]>([
    ['another text', (v) => ({ ...v, pageTexts: v.pageTexts.map((t) => t.replace('13.6', '136')) })], ['a page less', (v) => ({ ...v, pageCount: v.pageCount - 1, pageTexts: v.pageTexts.slice(1) })], ['a script', (v) => ({ ...v, hasJSActions: true })], ['an attachment', (v) => ({ ...v, attachments: 1 })],
  ])('STORY-126 AC5 the engine finds %s in the smaller file: it is not given back', async (_n, change) => {
    const before = await light(); const r = await shrink(before, { inspect: async (b) => { const v = await inspect(b); return b.length === before.length ? v : change(v); } });
    expect(r).toEqual({ ok: false, reason: 'verification_failed' });
  }, SLOW);

  it('STORY-126 AC5 an engine that cannot read the file, and bytes that are no PDF: an answer, never an exception', async () => {
    expect(await shrink(await light(), { inspect: async () => { throw new Error('x'); } })).toMatchObject({ ok: false }); for (const b of [new Uint8Array(0), noise(5000), Uint8Array.from(Buffer.from('%PDF-1.7\n'))]) expect(await shrink(b)).toMatchObject({ ok: false });
  }, SLOW);

  type Answer = Awaited<ReturnType<NonNullable<UploadPorts['engines']['shrink']>>>;
  const cleaned = new Uint8Array(9_000).fill(2); const better = new Uint8Array(3_000).fill(3);
  /** The upload job with an engine that answers as told: what is stored, what the row says, and every call to the server before the person presses Save. */
  async function upload(answer: () => Promise<Answer>) {
    const created: Record<string, unknown>[] = []; const stored: Uint8Array[] = []; const read: Uint8Array[] = [];
    const ports: UploadPorts = {
      limits: { maxUploadBytes: null },
      engines: { strip: async () => ({ ok: true, bytes: cleaned, pageCount: 2 }), optimise: async () => ({ ok: false, reason: 'nothing_to_remove' }), shrink: answer, cleanImage: async () => ({ ok: false }), pageTexts: async (b) => { read.push(b); return ['text']; } },
      hash: async (b) => sha(b), log: () => {},
      api: { createUpload: async (body) => { created.push(body); return { ok: true, documentId: 'd', url: 'u', headers: {}, duplicate: false }; }, savePages: async () => true, put: async (_u, _h, b) => { stored.push(b); return true; }, complete: async () => 'ready' },
    };
    const p = await prepareUpload({ profileId: 'p', file: { type: 'application/pdf', size: 10_000, read: async () => new Uint8Array(10_000).fill(1) }, docType: 'lab_report', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false }, ports);
    if (!p.ok) throw new Error(p.code); const early = created.length + stored.length; const done = await p.commit(); if (!done.ok) throw new Error(done.code); return { early, stored, read, row: created[0]!, preview: p.preview, notOptimised: done.notOptimised };
  }
  it('STORY-126 AC1 AC5 a good smaller file is the one that is stored, hashed and read for its text, without a label', async () => {
    const r = await upload(async () => ({ ok: true, bytes: better, pageCount: 2 })); expect(r.stored).toEqual([better]); expect(r.read).toEqual([better]); expect(r.row).toMatchObject({ size: 3_000, sha256: sha(better), page_count: 2, labels: [] }); expect(r).toMatchObject({ preview: { kind: 'made_smaller' }, notOptimised: false });
  });
  it.each<[string, () => Promise<Answer>]>([
    ['the check failed', async () => ({ ok: false, reason: 'verification_failed' })], ['it took too long', async () => ({ ok: false, reason: 'timeout' })], ['it could not be read', async () => ({ ok: false, reason: 'unreadable' })], ['it throws', async () => { throw new Error('x'); }], ['the answer is not an answer', async () => null as never],
  ])('STORY-126 AC5 %s: the cleaned file is stored as it was, labelled "Not optimised"', async (_n, answer) => {
    const r = await upload(answer); expect(r.stored).toEqual([cleaned]); expect(r.row).toMatchObject({ size: 9_000, sha256: sha(cleaned), labels: ['not_optimised'] }); expect(r).toMatchObject({ preview: { kind: 'not_optimised' }, notOptimised: true });
  });
  it.each<[string, Answer]>([['larger', { ok: true, bytes: new Uint8Array(9_500), pageCount: 2 }], ['as large', { ok: true, bytes: new Uint8Array(9_000), pageCount: 2 }], ['a page short', { ok: true, bytes: better, pageCount: 1 }]])('STORY-126 AC4 a result that is %s never takes the place of the cleaned file', async (_n, answer) => {
    expect((await upload(async () => answer)).stored).toEqual([cleaned]);
  });
  it('STORY-126 AC4 nothing to make smaller is no fault: the cleaned file, no label', async () => {
    const r = await upload(async () => ({ ok: false, reason: 'nothing_to_shrink' })); expect(r.stored).toEqual([cleaned]); expect(r.row).toMatchObject({ labels: [] }); expect(r.notOptimised).toBe(false);
  });
  it('STORY-126 cancel: while the file is made smaller the server has heard nothing, so stopping there stores nothing', async () => { expect((await upload(async () => ({ ok: false, reason: 'timeout' }))).early).toBe(0); });
});

describe('STORY-126 AC6 limits, cancel and hostile files', () => {
  it('STORY-126 AC6 a picture that never gets done: the step ends at its time limit', async () => {
    const endless: PictureCodec = { keepsGrey: true, encode: async (_j, pace) => { for (;;) { await new Promise((r) => setTimeout(r, 1)); await pace(); } } }; const file = await light(); const t0 = Date.now();
    expect(await shrink(file, { codec: endless, limits: { timeoutMs: 1_500 } })).toEqual({ ok: false, reason: 'timeout' }); expect(Date.now() - t0).toBeLessThan(10_000);
  }, SLOW);

  it('STORY-126 AC6 no time left for pictures: they stay as they are, and the part without loss is still done', async () => {
    const { before } = await HEAVY['a typed report over a JPEG letterhead, one copy a page'](); const r = await smaller(before, { picturesMs: 0 }); expect(r.pictures).toBe(0); expect(r.bytes.length).toBeLessThan(before.length * 0.6);
    expect(sha((await picturesOf(r.bytes)).get('2 Im1')!.bytes)).toBe(sha((await picturesOf(before)).get('2 Im1')!.bytes)); expect(await pagesOf(r.bytes)).toEqual(await pagesOf(before));
  }, SLOW);

  it('STORY-126 cancel: stopped before it starts, or in the middle of a picture, it gives no file', async () => {
    expect(await shrink(await light(), { signal: AbortSignal.abort() })).toMatchObject({ ok: false }); const c = new AbortController(); let begun = 0;
    const r = await shrink(await light(), { signal: c.signal, codec: { keepsGrey: true, encode: async (job, pace) => { begun++; c.abort(); return nodeCodec.encode(job, pace); } } }); expect(r).toMatchObject({ ok: false }); expect(begun, 'the second picture is not begun').toBe(1);
  }, SLOW);

  it('STORY-126 AC6 the app stays usable: control is handed back again and again while it works', async () => {
    let during = 0; let busy = false; const codec: PictureCodec = { keepsGrey: true, encode: async (job, pace) => { busy = true; try { return await nodeCodec.encode(job, pace); } finally { busy = false; } } };
    const r = await smaller((await HEAVY['a grey scan at 300 ppi']()).before, { codec, pace: { sliceMs: 0, yieldNow: async () => { if (busy) during++; } } }); expect(r.pictures).toBe(1); expect(during, 'also while a picture is written').toBeGreaterThan(20);
  }, SLOW);

  it('STORY-126 edge: a damaged picture in a good PDF is left as it is, and the other one is made smaller', async () => {
    const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); const p = square(1000, 3, 51); const whole = await jpegOf(p); const cut = whole.slice(0, whole.length >> 1); const broken = Uint8Array.from(deflateSync(noise(1_000_000, 52))); broken.fill(0xff, broken.length >> 1);
    const plain = { Type: 'XObject', Subtype: 'Image', Width: 1000, Height: 1000, ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode' };
    write(d, page, [draw(page, 'Good', putJpeg(d, whole, p), 40, 40, 80, 80), draw(page, 'Cut', putJpeg(d, cut, p), 140, 40, 80, 80), draw(page, 'Broken', d.context.register(d.context.stream(broken, plain as never)), 240, 40, 80, 80)].join('\n'));
    const before = await bare(d); const r = await smaller(before); const a = await picturesOf(before); const b = await picturesOf(r.bytes); expect(r.pictures).toBe(1); expect(['1 Good', '1 Cut', '1 Broken'].map((k) => same(a.get(k), b.get(k)))).toEqual([false, true, true]);
  }, SLOW);

  it.each<[string, PictureCodec]>([
    ['throws', { keepsGrey: true, encode: async () => { throw new Error('x'); } }], ['gives bytes that are no picture', { keepsGrey: true, encode: async () => ({ bytes: noise(3_000), channels: 1 }) }],
    ['gives a picture of another size', { keepsGrey: true, encode: async () => ({ bytes: await writeJpeg(noise(64 * 64), 64, 64, 1, 75, now), channels: 1 }) }], ['cannot open any JPEG or PNG-packed picture', { keepsGrey: true, encode: async () => null }],
  ])('STORY-126 AC5 a picture engine that %s: the pictures stay as they are, and the text too', async (_n, codec) => {
    const before = await light(); const r = await shrink(before, { codec }); const after = r.ok ? r.bytes : before; if (r.ok) expect(r.pictures).toBe(0);
    const a = await picturesOf(before); const b = await picturesOf(after); for (const [k, p] of a) expect(same(p, b.get(k)), k).toBe(true); expect(await placedText(after)).toEqual(await placedText(before));
  }, SLOW);

  it.each<[string, () => PictureCodec]>([
    ['cannot be trusted to open a picture', () => codecWith(async () => false)],
    ['opens the new picture as something else', () => { let n = 0; return codecWith((bytes, w, h, take) => { const second = n++ % 2 === 1; return readJpeg(bytes, w, h, (s, rows, step) => take(second ? s.map((v) => (v > 127 ? v - 40 : v + 40)) : s, rows, step)); }); }],
  ])('STORY-126 edge: a browser that %s: the pictures are left, and the part without loss is still done', async (_n, codec) => {
    const { before } = await HEAVY['a typed report over a JPEG letterhead, one copy a page'](); const r = await smaller(before, { codec: codec() }); expect(r.pictures).toBe(0); expect(sha((await picturesOf(r.bytes)).get('1 Im1')!.bytes)).toBe(sha((await picturesOf(before)).get('1 Im1')!.bytes));
  }, SLOW);

  it('STORY-126 AC6 hostile pictures (sizes that are lies, no data, a mask that is its own mask) next to a good one: it ends in time, leaves them as they are, and makes the good one smaller', async () => {
    const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); const ops: string[] = []; const junk = noise(20_000, 61); const plain = { Type: 'XObject', Subtype: 'Image', ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode' };
    const put = (name: string, dict: Record<string, unknown>, bytes: Uint8Array): PDFRef => { const ref = d.context.register(d.context.stream(bytes, { ...plain, ...dict } as never)); ops.push(draw(page, name, ref, 30 + ops.length * 50, 60, 40, 40)); return ref; };
    put('Vast', { Width: 100_000, Height: 100_000 }, junk); put('Empty', { Width: 0, Height: 0 }, junk); put('Negative', { Width: -500, Height: 500 }, junk); put('Short', { Width: 5_000, Height: 5_000 }, Uint8Array.from(deflateSync(junk)));
    put('VastJpeg', { Width: 60_000, Height: 60_000, Filter: 'DCTDecode' }, junk); const own = put('OwnMask', { Width: 200, Height: 200 }, Uint8Array.from(deflateSync(noise(40_000, 62)))); (d.context.lookup(own) as PDFRawStream).dict.set(N('SMask'), own);
    ops.push(draw(page, 'Good', putFlate(d, square(1000, 1, 63)), 500, 60, 60, 60)); write(d, page, ops.join('\n'));
    const before = await bare(d); const t0 = Date.now(); const r = await smaller(before); expect(Date.now() - t0).toBeLessThan(25_000); const a = await picturesOf(before); const b = await picturesOf(r.bytes);
    expect([...a].filter(([k, p]) => !same(p, b.get(k))).map(([k]) => k)).toEqual(['1 Good']);
  }, SLOW);

  it('STORY-126 AC6 a picture that is a bomb (200 MB packed in a fraction of it), which the strip refuses already: here too it ends in time, and no file is given back', async () => {
    const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); const side = 30_000; const bomb = Uint8Array.from(deflateSync(new Uint8Array(200_000_000), { level: 1 }));
    write(d, page, draw(page, 'Im1', d.context.register(d.context.stream(bomb, { Type: 'XObject', Subtype: 'Image', Width: side, Height: side, ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode' } as never)), 40, 40, 100, 100)); const file = await bare(d);
    expect(await stripActiveContent(file, { inspect })).toMatchObject({ ok: false }); const t0 = Date.now(); expect(await shrink(file)).toMatchObject({ ok: false }); expect(Date.now() - t0).toBeLessThan(25_000);
  }, SLOW);
});
