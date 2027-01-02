// STORY-126: the Android picture check (apps/mobile/modules/fhr-pdf/picture-check.ts, in the engine self-test of the CI emulator) and its gate (scripts/ci/check-pictures.mjs), with a made-up Android: the picture is
// written again by the web code, and the service can be broken. What counts here: a good Android passes, and for each thing the security review asked for, an Android where it is broken does not. It says nothing about the real one.
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PictureJob } from '@fhr/core/pdf/picture-rows';
import type { EngineDeps } from '../modules/fhr-pdf/index.ts';
import { openPng, runPictureCheck, type PicturesReport } from '../modules/fhr-pdf/picture-check.ts';
import { jpegOf, nodeCodec, openJpeg, type Pixels } from '../../../packages/core/test/helpers/heavy-pdfs.ts';
import { pictureCheckPdfs, type PictureCheckName } from '../../../packages/core/test/helpers/picture-check-pdfs.ts';
// @ts-expect-error plain ESM script of the CI
import { checkPictures } from '../../../scripts/ci/check-pictures.mjs';

const LONG = 180_000;
/** What the watcher on the emulator gives when all is well (scripts/ci/picture-processes.mjs). */
const PROCESSES = { looksWhileCancelling: 9, serviceSeenWhileCancelling: 5, filesWhileCancelling: 1, looksAfterCancel: 14, serviceLeftAfterCancel: 0, filesLeftAfterCancel: 0, serviceLingeredMs: 60, names: ['dev.fhr.app'], processes: 20, peakMb: { good: 120, slow: 190 } };
type Job = Omit<PictureJob, 'bytes'>;
const colour = (p: Pixels, tint = 0): Pixels => { const data = new Uint8Array(p.width * p.height * 3); for (let i = 0; i < p.width * p.height; i++) for (let c = 0; c < 3; c++) data[3 * i + c] = Math.max(0, p.data[i * p.channels + (p.channels === 3 ? c : 0)]! - (c === 2 ? tint : 0)); return { data, width: p.width, height: p.height, channels: 3 }; };

let files: Record<PictureCheckName, Uint8Array>;
const done = new Map<string, Uint8Array>(); // the web code takes seconds for a picture: each is made once for all tests
/** The new JPEG with three channels, as Android's encoder writes it. */
async function newJpeg(bytes: Uint8Array, job: Job, tint = 0): Promise<Uint8Array> {
  const key = `${bytes.length} ${bytes[bytes.length >> 1]} ${job.toWidth} ${tint}`; const had = done.get(key); if (had) return had;
  const r = await nodeCodec.encode({ ...job, bytes }, async () => undefined); if (!r) throw { code: 'bad_pdf' };
  const made = await jpegOf(colour(openJpeg(r.bytes), tint), job.quality); done.set(key, made); return made;
}
interface Broken { picture?(job: Job, n: number): Promise<Uint8Array> | undefined; stopDoesNothing?: boolean; tint?: number; blank?: boolean }
/** An Android with this fault. A picture takes 150 ms, unless Cancel ends it. */
function android(broken: Broken = {}): { native: Omit<EngineDeps, 'timeoutMs'>; temps: Map<string, Uint8Array> } {
  const temps = new Map<string, Uint8Array>(); let seq = 0; let n = 0; const running = new Set<(e: unknown) => void>();
  return {
    temps,
    native: {
      service: {
        inspect: async (path) => { const count = (await PDFDocument.load(temps.get(path)!)).getPageCount(); return { pageCount: count, pages: Array.from({ length: count }, (_, i) => ({ page: i + 1, width: 595, height: 842, chars: [] })) }; },
        stop: async () => { if (!broken.stopDoesNothing) for (const end of running) end({ code: 'timeout' }); },
      },
      readFile: async (path) => temps.get(path)!.slice(),
      writeTemp: async (bytes) => { const path = `/cache/engine-${++seq}.pdf`; temps.set(path, bytes); return { path, remove: async () => { temps.delete(path); } }; },
      digest: async () => '0'.repeat(64),
      picture: (path, job) => broken.picture?.(job, ++n) ?? (async () => {
        const made = await newJpeg(temps.get(path)!, job, broken.tint);
        return new Promise<Uint8Array>((resolve, reject) => { const end = (e: unknown): void => { running.delete(end); reject(e); }; running.add(end); setTimeout(() => { running.delete(end); resolve(made); }, 150); });
      })(),
    },
  };
}
/** The first page as PDFium would draw it: its picture, each dot the average of what is under it, in a PNG of four channels with the row filters 0 to 4 in turn. */
async function render(pdf: Uint8Array, width: number, blank = false): Promise<{ isolated: boolean; png: Uint8Array }> {
  const picture = (await PDFDocument.load(pdf)).context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && String(o.dict.get(PDFName.of('Subtype'))) === '/Image')!;
  const p = colour(openJpeg(picture.getContents())); const height = Math.round((width * 842) / 595); const size = width * 4; const rows = new Uint8Array(height * (size + 1)); let above = new Uint8Array(size);
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(size).fill(255); const filter = y % 5;
    for (let x = 0; x < width && !blank; x++) for (let c = 0; c < 3; c++) {
      let sum = 0; let k = 0; for (let v = Math.floor((y * p.height) / height); v < ((y + 1) * p.height) / height - 1; v++) for (let u = Math.floor((x * p.width) / width); u < ((x + 1) * p.width) / width - 1; u++) { sum += p.data[(v * p.width + u) * 3 + c]!; k++; }
      row[x * 4 + c] = Math.round(sum / k);
    }
    rows[y * (size + 1)] = filter;
    for (let i = 0; i < size; i++) {
      const l = i >= 4 ? row[i - 4]! : 0; const u = above[i]!; const d = i >= 4 ? above[i - 4]! : 0; const e = l + u - d; const [a, b, c] = [Math.abs(e - l), Math.abs(e - u), Math.abs(e - d)];
      rows[y * (size + 1) + 1 + i] = row[i]! - [0, l, u, (l + u) >> 1, a <= b && a <= c ? l : b <= c ? u : d][filter]!;
    }
    above = row;
  }
  const chunk = (name: string, data: Uint8Array): Buffer => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(name, 4, 'latin1'); b.set(data, 8); return b; }; // the check sum is not read
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8); const packed = deflateSync(rows); const half = packed.length >> 1;
  return { isolated: true, png: Uint8Array.from(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', packed.subarray(0, half)), chunk('IDAT', packed.subarray(half)), chunk('IEND', new Uint8Array(0))])) };
}
async function check(broken: Broken = {}): Promise<{ report: PicturesReport; fail: string; stages: string[]; temps: number }> {
  const a = android(broken); const stages: string[] = []; let drawn = 0;
  const report = await runPictureCheck({ native: a.native, bytesOf: (name) => files[name].slice(), render: (pdf, width) => render(pdf, width, broken.blank === true && ++drawn === 2), meter: { lap: () => 12 }, mark: async (s) => { stages.push(s); }, settle: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 60))) });
  return { report, fail: (checkPictures({ ...JSON.parse(JSON.stringify(report)), processes: PROCESSES }, 3000) as { fail: string[] }).fail.join('\n'), stages, temps: a.temps.size };
}

const refuse = (code: string): Promise<never> => Promise.reject({ code });

describe('STORY-126 the Android picture check', () => {
  beforeAll(async () => { files = await pictureCheckPdfs(); }, LONG);

  it('STORY-126 the files are made up, small, and the same every time', async () => {
    const again = await pictureCheckPdfs();
    for (const name of Object.keys(files) as PictureCheckName[]) { expect(Buffer.from(again[name]).equals(Buffer.from(files[name])), name).toBe(true); expect(files[name].length, name).toBeLessThan(4_000_000); }
  }, LONG);

  it('STORY-126 an Android that works passes: smaller, grey, the same to look at, one pass, Cancel ends it, no temporary copy left', async () => {
    const { report, fail, stages, temps } = await check();
    expect(fail).toBe('');
    expect(report.good.pictures).toMatchObject([{ grey: true, width: 2479, toWidth: 2066, jpeg: true, same: false }]);
    expect(report.cancelled).toMatchObject({ answer: 'timeout', pictureStarted: true, finishedFirst: false });
    expect([report.good, report.damaged, report.goodAfterDamaged, report.slow, report.goodAfterCancelled].map((c) => c.pictureMs.length)).toEqual([1, 2, 1, 1, 1]); // each case has its own calls, and the cancelled one is in none
    expect(stages).toEqual(['pictures good', 'pictures damaged', 'pictures slow', 'pictures cancel', 'pictures wait', 'pictures gone', 'pictures good']);
    expect(temps).toBe(0);
  }, LONG);

  it.each<[string, Broken, RegExp]>([
    ['no picture can be written', { picture: () => refuse('bad_pdf') }, /^good: the answer is/m],
    ['the new picture is yellow', { tint: 12 }, /^good: a grey page has colour/m],
    ['the new page is white', { blank: true }, /^good: a part of the page changed/m],
    ['Cancel does not end the decoder', { stopDoesNothing: true }, /^cancelled: the work on the picture was not stopped by Cancel, it ended as finished/m],
    ['one damaged picture takes the good one beside it down', { picture: (_job, n) => (n === 2 || n === 3 ? refuse('crash') : undefined) }, /^damaged: the good picture beside it was not made smaller|^damaged: the answer is/m],
  ])('STORY-126 broken: %s: the gate fails', async (_name, broken, says) => {
    expect((await check(broken)).fail).toMatch(says);
  }, LONG);

  it('STORY-126 broken: after the damaged picture the service does not start again: the gate fails', async () => {
    const { fail } = await check({ picture: (_job, n) => (n > 3 ? refuse('crash') : undefined) });
    expect(fail).toMatch(/^good after damaged: the answer is/m);
  }, LONG);

  it('STORY-126 a decoder that refuses the damaged picture passes as well: the picture keeps its bytes', async () => {
    const { report, fail } = await check({ picture: (job, n) => (job.channels === 1 && (n === 2 || n === 3) ? refuse('bad_pdf') : undefined) });
    expect(fail).toBe(''); expect(report.damaged.pictures.map((p) => p.same)).toEqual([true, false]);
  }, LONG);

  it('STORY-126 a PNG with every row filter is read as it was drawn', async () => {
    const { png } = await render(files['picture-good'], 400); const p = openPng(png);
    expect([p.width, p.height]).toEqual([400, 566]); expect(p.rgb.some((v) => v < 200)).toBe(true); expect(p.rgb.every((v, i) => i % 3 === 0 || v === p.rgb[i - 1])).toBe(true);
    expect(() => openPng(png.slice(1))).toThrow();
  }, LONG);
});
