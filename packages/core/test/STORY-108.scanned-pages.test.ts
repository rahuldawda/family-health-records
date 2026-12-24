// STORY-108 (S5-A12), and the safety gap found on it: a scan with an OCR layer must never count as born-digital, however the scanner cut up its picture. Real PDFs made here (pdf-lib), read by the harness's PDF.js
// text layer and by `pageImages`, then routed by `readLayouts`: the whole device path except the platform adapters. Synthetic strings only.
import { withIdentity } from './helpers/identity.ts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { PDFDocument, StandardFonts, TextRenderingMode, degrees, popGraphicsState, pushGraphicsState, setTextRenderingMode, type PDFImage, type PDFPage } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { readLayouts } from '../src/extraction/values.ts';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { parseThresholds } from '../src/extraction/route.ts';
import { hasPagePicture } from '../src/extraction/text-source.ts';
import { pageImages } from '../src/pdf/graphics.ts';
import { textLayer } from './golden/harness.ts';

// the auto-accept switch on, so that a case passes on its rule and not because the shipped file has the switch off
const ON = parseThresholds({ ...raw, autoAcceptOn: true });
function png(): Uint8Array {
  const chunk = (type: string, data: Buffer): Buffer => { const body = Buffer.concat([Buffer.from(type, 'latin1'), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(1, 0); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([0, 255]))), chunk('IEND', Buffer.alloc(0))]);
}
const W = 600; const H = 800;
type Box = { x: number; y: number; width: number; height: number };
/** Rows of a lipid table, `top` points from the top of the page. */
const ROWS: [string, string, string, string][] = [['Total Cholesterol', '182', 'mg/dL', '125 - 200'], ['Triglycerides', '120', 'mg/dL', '40 - 150'], ['HDL Cholesterol', '52', 'mg/dL', '40 - 60']];

async function report(o: { images?: Box[]; invisible?: boolean; textTop?: number; rotate?: number } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const image: PDFImage = await doc.embedPng(png());
  const page: PDFPage = doc.addPage([W, H]);
  for (const b of o.images ?? []) page.drawImage(image, b);
  if (o.invisible) page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));
  const top = o.textTop ?? 200;
  const line = (cells: string[], y: number) => cells.forEach((text, i) => page.drawText(text, { x: [40, 240, 320, 400][i]!, y: H - y, size: 11, font }));
  line(['Test', 'Result', 'Unit', 'Reference Range'], top - 20);
  ROWS.forEach((r, i) => line(r, top + i * 20));
  if (o.invisible) page.pushOperators(popGraphicsState());
  if (o.rotate) page.setRotation(degrees(o.rotate));
  return doc.save();
}

async function read(bytes: Uint8Array) {
  const path = join(mkdtempSync(join(tmpdir(), 'fhr-scan-')), 'r.pdf'); writeFileSync(path, bytes);
  const pages = await textLayer({ pdf: path } as never);
  const found = await pageImages(bytes); if (!found.ok) throw new Error(found.reason);
  const layouts = pages.map((p, i) => ({ ...p, images: found.pages[i]?.images, invisibleText: found.pages[i]?.invisibleText }));
  const r = await readLayouts({ pages: withIdentity(layouts) }, ON);
  if (!r) throw new Error('unreadable');
  return { sources: r.sources, auto: r.values.filter((v) => v.verification_status === 'auto_accepted').length, count: r.values.length };
}

const strips = (n: number, share = 1): Box[] => Array.from({ length: n }, (_, i) => ({ x: 0, y: H - (H * share * (i + 1)) / n, width: W, height: (H * share) / n }));
const grid = (nx: number, ny: number): Box[] => Array.from({ length: nx * ny }, (_, i) => ({ x: (i % nx) * (W / nx), y: Math.floor(i / nx) * (H / ny), width: W / nx, height: H / ny }));
const scanned = { sources: ['embedded_ocr'], auto: 0, count: 3 };

describe('STORY-108 a born-digital report is still read as one', () => {
  it('STORY-108 text alone: digital, every row accepted by the app', async () => {
    expect(await read(await report())).toEqual({ sources: ['text_layer'], auto: 3, count: 3 });
  });
  it('STORY-108 a logo and a letterhead band above the table change nothing', async () => {
    const images = [{ x: 30, y: H - 70, width: 90, height: 50 }, { x: 0, y: H - 110, width: W, height: 100 }, { x: 0, y: 0, width: W, height: 60 }];
    expect(await read(await report({ images }))).toEqual({ sources: ['text_layer'], auto: 3, count: 3 });
  });
});

describe('STORY-108 a scan cut into several pictures is never born-digital', () => {
  it('STORY-108 8 horizontal strips', async () => { expect(await read(await report({ images: strips(8) }))).toEqual(scanned); });
  it('STORY-108 a grid of 4 by 6 tiles', async () => { expect(await read(await report({ images: grid(4, 6) }))).toEqual(scanned); });
  it('STORY-108 strips that stop short of the table still cover most of the page', async () => {
    expect(await read(await report({ images: strips(8, 0.85), textTop: 750 }))).toEqual(scanned);
  });
  it('STORY-108 a 60 % scan with invisible text over it', async () => { expect(await read(await report({ images: strips(1, 0.6), invisible: true }))).toEqual(scanned); });
  it('STORY-108 invisible text alone, with no picture at all', async () => { expect(await read(await report({ invisible: true }))).toEqual(scanned); });
  it('STORY-108 rows that lie on a picture, visible text, 40 % of the page', async () => { expect(await read(await report({ images: strips(4, 0.4) }))).toEqual(scanned); });
  it('STORY-108 a turned page with a picture: where it lies against the text cannot be told, so it is not born-digital', async () => {
    const r = await pageImages(await report({ images: [{ x: 30, y: H - 70, width: 90, height: 50 }], rotate: 90 }));
    expect(r.ok && r.pages[0]).toBeNull();
  });
});

describe('STORY-108 the covered share is the union of the pictures, not their sum', () => {
  const page = (images: { x: number; y: number; w: number; h: number }[]) => ({ page: 1, width: 100, height: 100, items: [], images });
  const half = { x: 0, y: 0, w: 100, h: 50 };
  it('STORY-108 the same half page drawn three times is half a page', () => { expect(hasPagePicture(page([half, half, half]))).toBe(false); });
  it('STORY-108 overlapping pictures add only what is new: 70 % stays under the limit, 80 % reaches it', () => {
    expect(hasPagePicture(page([half, { x: 0, y: 20, w: 100, h: 50 }]))).toBe(false);
    expect(hasPagePicture(page([half, { x: 0, y: 30, w: 100, h: 50 }]))).toBe(true);
  });
  it('STORY-108 more pictures than can be judged, or a box that is not numbers, counts as a page picture', () => {
    expect(hasPagePicture(page(Array.from({ length: 3000 }, () => ({ x: 0, y: 0, w: 1, h: 1 }))))).toBe(true);
    expect(hasPagePicture(page([{ x: Number.NaN, y: 0, w: 10, h: 10 }]))).toBe(true);
  });
});
