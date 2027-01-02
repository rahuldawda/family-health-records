// STORY-124: a letterhead drawn as one picture under the text of every page is told from scans by its bytes and its place, in a real PDF, and still after the app has cleaned the file. Synthetic.
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { deflateSync, crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { pageImages } from '../src/pdf/graphics.ts';
import { stripActiveContent } from '../src/pdf/strip.ts';

/** A grey picture of one column; `shade` makes it another picture. */
function png(shade: number): Uint8Array {
  const chunk = (type: string, data: Buffer): Buffer => { const body = Buffer.concat([Buffer.from(type, 'latin1'), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body) >>> 0, body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(1, 0); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([0, shade]))), chunk('IEND', Buffer.alloc(0))]);
}
async function report(shades: number[], o: { copies?: boolean; textFirst?: boolean } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  const shared = await doc.embedPng(png(shades[0]!));
  for (const [i, shade] of shades.entries()) {
    const page = doc.addPage([595, 842]), image = shade === shades[0] && !o.copies ? shared : await doc.embedPng(png(shade));
    const text = () => page.drawText(`Serum Creatinine 0.9 mg/dL 0.7 - 1.3, page ${i + 1}`, { x: 40, y: 600, size: 10, font });
    if (o.textFirst) text();
    page.drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
    if (!o.textFirst) text();
  }
  return doc.save();
}
const inspect = async (b: Uint8Array) => {
  const task = pdfjs.getDocument({ data: new Uint8Array(b), useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise; const pageTexts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) pageTexts.push((await (await doc.getPage(p)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ').trim());
    return { pageCount: doc.numPages, pageTexts, hasJSActions: await doc.hasJSActions(), attachments: 0 };
  } finally { await task.destroy(); }
};
const onPages = async (b: Uint8Array): Promise<(number | undefined)[]> => { const r = await pageImages(b); if (!r.ok) throw new Error(r.reason); return r.pages.map((p) => p?.images?.[0]?.onPages); };

describe('STORY-124 the letterhead of a real PDF', () => {
  it('STORY-124 one picture on every page, shared or stored again for each page, is the same one', async () => {
    expect(await onPages(await report([90, 90, 90]))).toEqual([3, 3, 3]);
    expect(await onPages(await report([90, 90, 90], { copies: true }))).toEqual([3, 3, 3]);
  });
  it('STORY-124 it still is after the app has cleaned the file', async () => {
    const r = await stripActiveContent(await report([90, 90, 90], { copies: true }), { inspect });
    if (!r.ok) throw new Error(r.reason);
    expect(await onPages(r.bytes)).toEqual([3, 3, 3]);
  });
  it('STORY-124 the scan of each page is a picture of its own', async () => { expect(await onPages(await report([90, 120, 200]))).toEqual([undefined, undefined, undefined]); });
  it('STORY-124 a picture laid over the text is no letterhead: it can hide or repeat what is under it', async () => { expect(await onPages(await report([90, 90, 90], { textFirst: true }))).toEqual([undefined, undefined, undefined]); });
});
