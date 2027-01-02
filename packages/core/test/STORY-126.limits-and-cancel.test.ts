// STORY-126 (OD-058), acceptance tests of the qa-lead, second part: a picture at the floor, pictures with a very long side, and pause, cancel and time limit while the step looks for what a page can draw.
// Written from the story, the decision record of the smaller PDFs and the security review of 1 Jan 2027 (M1, M2), not from the code. Synthetic files only.
// 16,384 is written out here on purpose: it is the limit the review asks for, and a higher one in the settings must turn a test red.
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { PDFContext, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, type PDFObject, type PDFPage } from '@cantoo/pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PictureCodec, PictureJob } from '../src/pdf/picture-rows.ts';
import { SETTINGS, shrinkPdf, type ShrinkOptions } from '../src/pdf/shrink.ts';
import { draw, jpegOf, nodeCodec, putFlate, putJpeg, type Pixels } from './helpers/heavy-pdfs.ts';
import { inspect } from './helpers/pdf-scan.ts';

const SLOW = 120_000;
const A4 = [595, 842] as const;
const LONGEST = 16_384;
const N = (k: string): PDFName => PDFName.of(k);
const shrink = (file: Uint8Array, more: Partial<ShrinkOptions> = {}) => shrinkPdf(file, { inspect, codec: nodeCodec, ...more });
const fresh = (): Promise<PDFDocument> => PDFDocument.create({ updateMetadata: false });
const bytesOf = (d: PDFDocument): Promise<Uint8Array> => { for (const p of d.getPages()) p.node.delete(N('Annots')); return d.save({ useObjectStreams: false }); };
const write = (d: PDFDocument, page: PDFPage, ops: string): void => page.node.set(N('Contents'), d.context.register(d.context.stream(ops)));
const noise = (size: number, seed = 7): Uint8Array => { const out = new Uint8Array(size); let a = seed; for (let i = 0; i < size; i++) { a = (Math.imul(a, 1103515245) + 12345) >>> 0; out[i] = 90 + ((a >>> 16) % 80); } return out; };
const grey = (width: number, height: number, seed = 7): Pixels => ({ data: noise(width * height, seed), width, height, channels: 1 });
/** Each picture of the first page by its name there: its size in dots and a hash of its bytes. */
async function pictures(file: Uint8Array): Promise<Record<string, string>> {
  const d = await PDFDocument.load(file, { updateMetadata: false }); const out: Record<string, string> = {}; const x = d.getPage(0).node.Resources()?.lookup(N('XObject'));
  if (x instanceof PDFDict) for (const [k] of x.entries()) { const s = x.lookup(k); if (s instanceof PDFRawStream) out[k.decodeText()] = `${String(s.dict.lookup(N('Width')))} x ${String(s.dict.lookup(N('Height')))} ${createHash('sha256').update(s.getContents()).digest('hex')}`; }
  return out;
}
/** A picture engine that only writes down what it is asked for. */
const listener = (): { jobs: PictureJob[]; codec: PictureCodec } => { const jobs: PictureJob[] = []; return { jobs, codec: { keepsGrey: true, encode: async (job) => { jobs.push(job); return null; } } }; };
/** The names of the pictures that the engine was asked for. Each has a size of its own. */
const asked = (jobs: PictureJob[]): string[] => jobs.map((j) => `${j.width} x ${j.height}`).sort();

describe('STORY-126 AC4 a picture at or below the floor is not written again', () => {
  // a scan is a JPEG; a small one is packed without loss, so that writing it again always saves a lot and nothing but the floor can hold it back
  const onePicture = async (width: number, height: number, points: readonly [number, number]): Promise<Uint8Array> => { const p = grey(width, height); const d = await fresh(); const page = d.addPage([...A4]); write(d, page, draw(page, 'Im1', points === A4 ? putJpeg(d, await jpegOf(p, 95), p) : putFlate(d, p), 0, 0, ...points)); return bytesOf(d); };
  const dots = (points: number, ppi: number): number => Math.ceil((points * ppi) / 72);
  const SMALL = [200, 200] as const; // 8% of the page

  it.each<[string, number, readonly [number, number], number]>([
    ['a scan exactly at the floor', SETTINGS.page.ppi, A4, 0], ['a scan at the floor with one dot more each way, as scanners round', SETTINGS.page.ppi, A4, 1],
    ['a small picture exactly at the floor of small pictures', SETTINGS.detail.ppi, SMALL, 0], ['a small picture below the floor of small pictures', SETTINGS.detail.ppi * 0.7, SMALL, 0],
  ])('STORY-126 AC4 %s keeps its size and every byte', async (_n, ppi, points, more) => {
    const before = await onePicture(dots(points[0], ppi) + more, dots(points[1], ppi) + more, points); const r = await shrink(before);
    if (r.ok) expect(await pictures(r.bytes)).toEqual(await pictures(before)); else expect(r.reason).toBe('nothing_to_shrink');
  }, SLOW);

  it.each<[string, number, readonly [number, number]]>([['scan', SETTINGS.page.ppi, A4], ['small picture', SETTINGS.detail.ppi, SMALL]])('STORY-126 AC4 the same %s with one and a half times the floor is written again, so the tests above can fail', async (_n, ppi, points) => {
    const { jobs, codec } = listener(); await shrink(await onePicture(dots(points[0], ppi * 1.5), dots(points[1], ppi * 1.5), points), { codec }); expect(jobs).toHaveLength(1);
  }, SLOW);
});

describe('STORY-126 AC6 a picture with a very long side', () => {
  const plain = { Type: 'XObject', Subtype: 'Image', ColorSpace: 'DeviceGray', BitsPerComponent: 8, Filter: 'FlateDecode' };
  it('STORY-126 AC6 a picture with a side over 16,384 is never opened, whichever side and however it is packed; the good one next to it is made smaller, and the long ones keep every byte', async () => {
    const d = await fresh(); const page = d.addPage([...A4]); const ops: string[] = []; const put = (name: string, ref: PDFRef): void => { ops.push(draw(page, name, ref, 30 + ops.length * 80, 60, 60, 60)); };
    const wide = grey(LONGEST + 1, 64, 11); const high = grey(64, LONGEST + 1, 12);
    put('WideFlate', putFlate(d, wide)); put('HighFlate', putFlate(d, high)); put('WideJpeg', putJpeg(d, await jpegOf(wide), wide)); put('HighJpeg', putJpeg(d, await jpegOf(high), high));
    // the file of the review: 40,000,000 x 1, inside the limit for the number of dots, and it took 1.6 GB
    const piece = noise(20_000, 13); const line = new Uint8Array(40_000_000); for (let i = 0; i < line.length; i += piece.length) line.set(piece, i);
    put('Line', d.context.register(d.context.stream(Uint8Array.from(deflateSync(line)), { ...plain, Width: line.length, Height: 1 } as never))); put('Good', putFlate(d, grey(1000, 1000, 14))); write(d, page, ops.join('\n'));
    const before = await bytesOf(d); const opened: string[] = [];
    const r = await shrink(before, { codec: { keepsGrey: true, encode: (job, pace) => { opened.push(`${job.width} x ${job.height}`); return job.width > LONGEST || job.height > LONGEST ? Promise.resolve(null) : nodeCodec.encode(job, pace); } } });
    expect(opened, 'only the good one is opened').toEqual(['1000 x 1000']); expect(r).toMatchObject({ ok: true, pictures: 1 }); if (!r.ok) return;
    const a = await pictures(before); const b = await pictures(r.bytes); expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort()); expect(Object.keys(a).filter((k) => a[k] !== b[k])).toEqual(['Good']);
  }, SLOW);

  it('STORY-126 AC6 a picture with a side of exactly 16,384 is still looked at', async () => {
    const d = await fresh(); const page = d.addPage([...A4]); write(d, page, [draw(page, 'Wide', putFlate(d, grey(LONGEST, 64, 21)), 40, 60, 60, 1), draw(page, 'High', putFlate(d, grey(64, LONGEST, 22)), 140, 60, 1, 60)].join('\n'));
    const { jobs, codec } = listener(); await shrink(await bytesOf(d), { codec }); expect(asked(jobs)).toEqual([`${LONGEST} x 64`, `64 x ${LONGEST}`].sort());
  }, SLOW);
});

// A page that draws with a pattern is not fully understood, so the step has to look for every object that the page can reach. The review: 200 pages that share 20,000 objects took 3.4 s in one block.
describe('STORY-126 AC6 the search for what a page can draw: pause, cancel, time limit', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const OBJECTS = 20_000; const PAGES = 200;
  /** `own`: each page has a resources object of its own, and all of them lead to the same objects. Otherwise the pages share one. */
  async function crowded(own: boolean): Promise<{ file: Uint8Array; crowd: Set<string>; middle: string }> {
    const d = await fresh(); const c = d.context; const refs = Array.from({ length: OBJECTS }, (_, i) => c.register(c.obj({ A: i }))); const all = c.register(c.obj(refs)); const picture = putFlate(d, grey(1000, 1000, 31));
    const tile = c.register(c.stream('0 0 5 5 re f', { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 10, 10], XStep: 10, YStep: 10, Resources: {} } as never));
    const resources = (n: number): PDFRef => c.register(c.obj({ XObject: { Im1: picture }, Properties: { [`P${n}`]: all }, Pattern: { P1: tile } } as never)); const shared = own ? null : resources(0);
    for (let n = 0; n < PAGES; n++) { const page = d.addPage([...A4]); page.node.set(N('Resources'), shared ?? resources(n)); write(d, page, `q 80 0 0 80 ${40 + n} 40 cm /Im1 Do Q /Pattern cs /P1 scn 0 0 30 30 re f`); }
    return { file: await bytesOf(d), crowd: new Set(refs.map((r) => r.tag)), middle: refs[OBJECTS / 2]!.tag };
  }
  /** Watches the PDF library, not our code: every time that an object of the crowd is looked up. */
  function watch(crowd: Set<string>, seen: (tag: string) => void): void {
    const real = PDFContext.prototype.lookup as (this: PDFContext, ...a: unknown[]) => PDFObject | undefined;
    vi.spyOn(PDFContext.prototype, 'lookup').mockImplementation(function (this: PDFContext, ...a: unknown[]) { const ref = a[0]; if (ref instanceof PDFRef && crowd.has(ref.tag)) seen(ref.tag); return real.apply(this, a); } as never);
  }

  it('STORY-126 AC6 it hands control back while it searches: never long in one piece', async () => {
    const { file } = await crowded(true); const spent = (): number => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; }; // the work of this thread in ms: a busy machine does not count
    let last = spent(); let longest = 0; const turn = (): void => { longest = Math.max(longest, spent() - last); };
    const r = await shrink(file, { codec: listener().codec, limits: { timeoutMs: 100_000 }, pace: { yieldNow: async () => { turn(); await new Promise((go) => setTimeout(go, 0)); last = spent(); } } }); turn();
    expect(r.ok || r.reason === 'nothing_to_shrink', 'it came to its end').toBe(true); expect(longest, 'ms of work between two hand-backs').toBeLessThan(700);
  }, SLOW);

  it('STORY-126 AC6 pages that share their resources are searched once, not once a page', async () => {
    const { file, crowd, middle } = await crowded(false); let times = 0; watch(crowd, (tag) => { if (tag === middle) times++; });
    await shrink(file, { codec: listener().codec, limits: { timeoutMs: 100_000 } }); expect(times, 'it was searched').toBeGreaterThan(0); expect(times).toBeLessThan(10);
  }, SLOW);

  it.each<[string, (stop: { cancel: () => void; clock: () => void }) => void]>([['cancelled', (s) => { s.cancel(); }], ['out of time', (s) => { s.clock(); }]])('STORY-126 AC6 %s in the middle of the search: it stops there, gives no file and opens no picture', async (_n, end) => {
    const { file, crowd, middle } = await crowded(false); const c = new AbortController(); const real = Date.now.bind(Date); let ahead = 0; vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead);
    let after = -1; watch(crowd, (tag) => { if (after >= 0) after++; else if (tag === middle) { after = 0; end({ cancel: () => { c.abort(); }, clock: () => { ahead = 3_600_000; } }); } });
    const { jobs, codec } = listener(); const r = await shrink(file, { codec, signal: c.signal, limits: { timeoutMs: 100_000 }, pace: { sliceMs: 0, yieldNow: async () => undefined } });
    expect(after, 'the search reached the middle').toBeGreaterThanOrEqual(0); expect(r).toMatchObject({ ok: false, reason: 'timeout' }); expect(jobs).toEqual([]); expect(after, 'objects looked at after that, of the 10,000 left').toBeLessThan(1_500);
  }, SLOW);
});
