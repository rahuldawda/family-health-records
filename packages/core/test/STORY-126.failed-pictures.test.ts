// STORY-126 (OD-058, OD-013), acceptance tests of the qa-lead, third part, from the security review of 1 Jan 2027: L4, when no picture could be done the person is told "Not optimised"; L1, a JPEG in very many parts
// is never given to the decoder. L4 is asked where the person sees it: of the whole upload job with the real step in it, not of the step's own answer. Synthetic pictures only.
import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { prepareUpload, type UploadPorts } from '../src/extraction/upload-job.ts';
import { codecWith, type PictureCodec } from '../src/pdf/picture-rows.ts';
import { shrinkPdf } from '../src/pdf/shrink.ts';
import { draw, jpegOf, letterheadReport, nodeCodec, putFlate, putJpeg, type Pixels } from './helpers/heavy-pdfs.ts';
import { inspect } from './helpers/pdf-scan.ts';

const SLOW = 60_000;
const A4 = [595, 842] as const;
const noise = (size: number, seed: number): Uint8Array => { const out = new Uint8Array(size); let a = seed; for (let i = 0; i < size; i++) { a = (Math.imul(a, 1103515245) + 12345) >>> 0; out[i] = 90 + ((a >>> 16) % 80); } return out; };
const grey = (side: number, seed: number): Pixels => ({ data: noise(side * side, seed), width: side, height: side, channels: 1 });
const bytesOf = (d: PDFDocument): Promise<Uint8Array> => { for (const p of d.getPages()) p.node.delete(PDFName.of('Annots')); return d.save({ useObjectStreams: false }); };
/** One page with these pictures on it, each `points` wide and high. */
async function pageWith(points: number, put: (d: PDFDocument) => Promise<ReturnType<typeof putFlate>[]>): Promise<Uint8Array> {
  const d = await PDFDocument.create({ updateMetadata: false }); const page = d.addPage([...A4]); const refs = await put(d);
  page.node.set(PDFName.of('Contents'), d.context.register(d.context.stream(refs.map((r, i) => draw(page, `Im${i + 1}`, r, 40 + i * (points + 10), 40, points, points)).join('\n')))); return bytesOf(d);
}
/** Two pictures of 1000 and 900 dots, far over any floor where they are drawn. */
const twoPictures = (): Promise<Uint8Array> => pageWith(70, async (d) => { const a = grey(1000, 1); const b = grey(900, 2); return [putFlate(d, a), putJpeg(d, await jpegOf(b, 95), b)]; });

describe('STORY-126 AC5 no picture could be done: the person is told', () => {
  /** The upload job up to the saved row, with the real step and this picture engine. `cleaned` takes the place of the file after the strip. */
  async function upload(cleaned: Uint8Array, codec: PictureCodec, pageCount = 1): Promise<{ stored: Uint8Array; labels: unknown; notOptimised: boolean }> {
    const stored: Uint8Array[] = []; const created: Record<string, unknown>[] = [];
    const ports: UploadPorts = {
      limits: { maxUploadBytes: null }, hash: async () => '0'.repeat(64), log: () => {},
      engines: { strip: async () => ({ ok: true, bytes: cleaned, pageCount }), optimise: async () => ({ ok: false, reason: 'nothing_to_remove' }), shrink: (b) => shrinkPdf(b, { inspect, codec }), cleanImage: async () => ({ ok: false }), pageTexts: async () => ['text'] },
      api: { createUpload: async (body) => { created.push(body); return { ok: true, documentId: 'd', url: 'u', headers: {}, duplicate: false }; }, savePages: async () => true, put: async (_u, _h, b) => { stored.push(b); return true; }, complete: async () => 'ready' },
    };
    const p = await prepareUpload({ profileId: 'p', file: { type: 'application/pdf', size: cleaned.length, read: async () => cleaned.slice() }, docType: 'lab_report', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false }, ports);
    if (!p.ok) throw new Error(p.code); const done = await p.commit(); if (!done.ok) throw new Error(done.code); expect(stored).toHaveLength(1);
    return { stored: stored[0]!, labels: created[0]!.labels, notOptimised: done.notOptimised };
  }
  const only = (fails: (width: number) => boolean): PictureCodec => ({ keepsGrey: true, encode: (job, pace) => (fails(job.width) ? Promise.resolve(null) : nodeCodec.encode(job, pace)) });

  it.each<[string, PictureCodec]>([
    ['gives nothing', only(() => true)], ['throws', { keepsGrey: true, encode: async () => { throw new Error('x'); } }], ['gives bytes that are no picture', { keepsGrey: true, encode: async () => ({ bytes: noise(3_000, 3), channels: 1 }) }],
  ])('STORY-126 AC5 L4 a picture engine that %s for every picture: the report is saved, labelled "Not optimised"', async (_n, codec) => {
    const r = await upload(await twoPictures(), codec); expect(r.labels).toEqual(['not_optimised']); expect(r.notOptimised).toBe(true);
  }, SLOW);

  it('STORY-126 AC5 L4 the browser can open no picture, but the same letterhead stands in the file twice: it is saved smaller, and still labelled "Not optimised"', async () => {
    const before = await bytesOf(await PDFDocument.load(await letterheadReport(2), { updateMetadata: false })); const r = await upload(before, codecWith(async () => false), 2);
    expect(r.stored.length, 'the second copy is gone').toBeLessThan(before.length * 0.7); expect(r.labels).toEqual(['not_optimised']); expect(r.notOptimised).toBe(true);
  }, SLOW);

  it.each<[string, PictureCodec]>([['one of the two fails', only((w) => w === 1000)], ['none fails', nodeCodec]])('STORY-126 AC5 L4 %s: the report is saved smaller and nothing is said', async (_n, codec) => {
    const before = await twoPictures(); const r = await upload(before, codec); expect(r.stored.length).toBeLessThan(before.length); expect(r.labels).toEqual([]); expect(r.notOptimised).toBe(false);
  }, SLOW);

  it('STORY-126 AC4 L4 pictures that are small enough already: none is tried, so none has failed, and nothing is said', async () => {
    const r = await upload(await pageWith(260, async (d) => [putFlate(d, grey(400, 4))]), only(() => true)); expect(r.labels).toEqual([]); expect(r.notOptimised).toBe(false);
  }, SLOW);
});

describe('STORY-126 AC6 a JPEG in very many parts', () => {
  /** The same JPEG with its picture data followed by `more` further parts, as a progressive JPEG has them; only the marks count here, no decoder sees it. */
  function parts(jpeg: Uint8Array, more: number): Uint8Array {
    let at = 2; while (jpeg[at + 1] !== 0xda) at += 2 + ((jpeg[at + 2]! << 8) | jpeg[at + 3]!); const head = jpeg.subarray(at, at + 2 + ((jpeg[at + 2]! << 8) | jpeg[at + 3]!));
    const out = jpeg.slice(); for (let i = 2; i < at; i += 2 + ((out[i + 2]! << 8) | out[i + 3]!)) if (out[i + 1] === 0xc0) out[i + 1] = 0xc2; // progressive
    return Uint8Array.from(Buffer.concat([out.subarray(0, -2), ...Array.from({ length: more }, () => Buffer.concat([head, Buffer.from([0x12, 0x34, 0x56, 0x78])])), out.subarray(-2)]));
  }
  it.each<[string, number, boolean]>([['the 301 parts of the review\'s file', 300, false], ['10 parts, an ordinary progressive one', 9, true]])('STORY-126 AC6 L1 %s: opened or not', async (_n, more, opened) => {
    const p = grey(800, 5); const file = await pageWith(70, async (d) => [putJpeg(d, parts(await jpegOf(p, 95), more), p)]); let asked = 0;
    await shrinkPdf(file, { inspect, codec: { keepsGrey: true, encode: async () => { asked++; return null; } } }); expect(asked).toBe(opened ? 1 : 0);
  }, SLOW);
});
