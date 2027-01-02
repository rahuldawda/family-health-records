// STORY-126: the part `pictures` of the engine self-test (selftest.ts): Android's own JPEG decoder and encoder in the isolated service, with a good, a damaged and a cancelled picture. The plan is
// docs/testing/STORY-126-android-picture-check.md, the gate scripts/ci/check-pictures.mjs. Only selftest.ts imports this, so it is in the E2E build alone. It reports words and numbers, never a byte of a file.
// Nothing native is imported here: what it needs comes in through `PictureCheckDeps`, so that Vitest can run it with a broken engine and see the gate fail.
import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from '@cantoo/pdf-lib';
import { unzlibSync } from 'fflate';
import { createAndroidEngines, type EngineDeps } from './index.ts';

/** One picture of the file before and after. `grey`: it had one channel before. `same`: not one byte of it changed. */
export interface PictureRow { grey: boolean; width: number; height: number; bytes: number; toWidth: number; toHeight: number; toBytes: number; jpeg: boolean; same: boolean }
/** What the isolated PDFium sees of the first page: the largest difference between red, green and blue in any pixel of the new file, and the largest shift of the average colour of a tile of 16 x 16 between old and new. */
export interface Look { isolated: boolean; colourSpread: number; tileShift: number }
export interface PictureCase { answer: string; notOptimised: boolean; pageCount: number; bytesBefore: number; bytesAfter: number; ms: number; pictureMs: number[]; longestJsBlockMs: number; pictures: PictureRow[]; look: Look | null }
/** `picture`: how the call for the picture itself ended: `finished`, or the code of the fault (`timeout` is what Cancel makes of it). */
export interface CancelledCase { answer: string; picture: string; pictureStarted: boolean; finishedFirst: boolean; cancelledAfterMs: number; answerMs: number; longestJsBlockMs: number }
export interface PicturesReport { good: PictureCase; secondPass: string; damaged: PictureCase; goodAfterDamaged: PictureCase; slow: PictureCase; cancelled: CancelledCase; goodAfterCancelled: PictureCase }

export interface PictureCheckDeps {
  native: Omit<EngineDeps, 'timeoutMs'>;
  bytesOf(name: 'picture-good' | 'picture-damaged' | 'picture-slow'): Uint8Array;
  /** The first page drawn by the isolated service, `width` dots wide, as a PNG. */
  render(pdf: Uint8Array, width: number): Promise<{ isolated: boolean; png: Uint8Array }>;
  meter: { lap(): number };
  /** Says where the run is. scripts/ci/watch-picture-process.sh reads it: it looks at the processes of the app only while a stage that starts with `pictures` is on. */
  mark(stage: string): Promise<void>;
  settle?(ms: number): Promise<void>;
}
/** The stages the watcher on the device takes its figures from (scripts/ci/picture-processes.mjs has the same words). */
export const STAGES = { good: 'pictures good', damaged: 'pictures damaged', slow: 'pictures slow', cancel: 'pictures cancel', wait: 'pictures wait', gone: 'pictures gone' } as const;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const wait = (ms: number): Promise<void> => new Promise<void>((r) => setTimeout(r, ms));
const LOOK_WIDTH = 400;
const TILE = 16;

/** A PNG of 8-bit grey, RGB or RGBA without interlacing (what Bitmap.compress writes), as rows of red, green and blue. */
export function openPng(png: Uint8Array): { width: number; height: number; rgb: Uint8Array } {
  const at = (i: number): number => ((png[i]! << 24) | (png[i + 1]! << 16) | (png[i + 2]! << 8) | png[i + 3]!) >>> 0;
  const width = at(16); const height = at(20); const n = ({ 0: 1, 2: 3, 6: 4 } as Record<number, number>)[png[25]!];
  if (at(0) !== 0x89504e47 || png[24] !== 8 || !n || png[28] !== 0) throw new Error('png');
  const parts: Uint8Array[] = [];
  for (let i = 8; i + 12 <= png.length; i += 12 + at(i)) if (at(i + 4) === 0x49444154) parts.push(png.subarray(i + 8, i + 8 + at(i)));
  const packed = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { packed.set(p, o); o += p.length; }
  const rows = unzlibSync(packed); const size = width * n; if (rows.length < (size + 1) * height) throw new Error('png');
  const rgb = new Uint8Array(width * height * 3); let above = new Uint8Array(size);
  for (let y = 0; y < height; y++) {
    const from = y * (size + 1); const filter = rows[from]!; const row = rows.subarray(from + 1, from + 1 + size);
    for (let i = 0; i < size; i++) {
      const left = i >= n ? row[i - n]! : 0; const up = above[i]!; const corner = i >= n ? above[i - n]! : 0;
      let guess = 0;
      if (filter === 1) guess = left; else if (filter === 2) guess = up; else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) { const p = left + up - corner; const a = Math.abs(p - left); const b = Math.abs(p - up); const c = Math.abs(p - corner); guess = a <= b && a <= c ? left : b <= c ? up : corner; }
      row[i] = row[i]! + guess;
    }
    for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) rgb[(y * width + x) * 3 + c] = row[x * n + (n === 1 ? 0 : c)]!;
    above = row;
  }
  return { width, height, rgb };
}

/** The pictures of a file by their object number, which the step keeps. */
async function picturesOf(bytes: Uint8Array): Promise<Map<string, { width: number; height: number; grey: boolean; jpeg: boolean; data: Uint8Array }>> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false }); const out = new Map<string, { width: number; height: number; grey: boolean; jpeg: boolean; data: Uint8Array }>();
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    const at = (k: string): unknown => o.dict.lookup(PDFName.of(k)); const size = (k: string): number => { const v = at(k); return v instanceof PDFNumber ? v.asNumber() : 0; };
    if (String(at('Subtype')) === '/Image') out.set(ref.tag, { width: size('Width'), height: size('Height'), grey: String(at('ColorSpace')) === '/DeviceGray', jpeg: String(at('Filter')) === '/DCTDecode', data: o.getContents() });
  }
  return out;
}
const equal = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

export async function runPictureCheck(deps: PictureCheckDeps): Promise<PicturesReport> {
  const settle = deps.settle ?? wait;
  // the engines as the app makes them (native.ts, createNativeEngines), with a clock around each call for a picture
  let calls: number[] = []; let started: (() => void) | null = null; const call = { ended: '' };
  const native: PictureCheckDeps['native'] = { ...deps.native, ...(deps.native.picture ? { picture: async (path, job) => {
    const t = now(); started?.();
    try { const made = await deps.native.picture!(path, job); call.ended = 'finished'; return made; }
    catch (e) { call.ended = String((e as { code?: unknown } | null)?.code ?? 'threw'); throw e; } finally { calls.push(Math.round(now() - t)); }
  } } : {}) };
  const engines = createAndroidEngines(native);

  /** The file as the strip leaves it: what the step gets in the app. */
  const cleaned = async (name: Parameters<PictureCheckDeps['bytesOf']>[0]): Promise<Uint8Array> => {
    const temp = await deps.native.writeTemp(deps.bytesOf(name));
    try { const r = await engines.prepare(temp.path); if (!r.ok) throw new Error(r.reason); return r.bytes; } finally { await temp.remove(); }
  };
  async function look(before: Uint8Array, after: Uint8Array): Promise<Look> {
    const a = await deps.render(before, LOOK_WIDTH); const b = await deps.render(after, LOOK_WIDTH); const old = openPng(a.png); const neu = openPng(b.png);
    if (old.width !== neu.width || old.height !== neu.height) throw new Error('size');
    const { width, height } = neu; let colourSpread = 0; let tileShift = 0;
    for (let i = 0; i < neu.rgb.length; i += 3) { const r = neu.rgb[i]!; const g = neu.rgb[i + 1]!; const u = neu.rgb[i + 2]!; colourSpread = Math.max(colourSpread, Math.max(r, g, u) - Math.min(r, g, u)); }
    for (let ty = 0; ty + TILE <= height; ty += TILE) for (let tx = 0; tx + TILE <= width; tx += TILE) for (let c = 0; c < 3; c++) {
      let sum = 0; for (let y = ty; y < ty + TILE; y++) for (let x = tx; x < tx + TILE; x++) { const i = (y * width + x) * 3 + c; sum += neu.rgb[i]! - old.rgb[i]!; }
      tileShift = Math.max(tileShift, Math.abs(sum) / (TILE * TILE));
    }
    return { isolated: a.isolated && b.isolated, colourSpread, tileShift: Math.round(tileShift * 10) / 10 };
  }
  /** One file through the step, with what became of each of its pictures. Never throws: a fault is an answer that the gate refuses. */
  async function one(input: Uint8Array, withLook: boolean): Promise<{ row: PictureCase; bytes: Uint8Array | null }> {
    const row: PictureCase = { answer: 'threw', notOptimised: false, pageCount: 0, bytesBefore: input.length, bytesAfter: 0, ms: 0, pictureMs: [], longestJsBlockMs: 0, pictures: [], look: null }; let bytes: Uint8Array | null = null;
    try {
      calls = []; deps.meter.lap(); const t = now();
      const r = await engines.shrink(input); row.ms = Math.round(now() - t); row.longestJsBlockMs = deps.meter.lap(); row.pictureMs = [...calls]; // a copy: later runs add to the list
      row.notOptimised = r.notOptimised === true; if (!r.ok) { row.answer = r.reason; return { row, bytes }; }
      const before = await picturesOf(input); const after = await picturesOf(r.bytes);
      for (const [tag, p] of before) { const q = after.get(tag); if (q) row.pictures.push({ grey: p.grey, width: p.width, height: p.height, bytes: p.data.length, toWidth: q.width, toHeight: q.height, toBytes: q.data.length, jpeg: q.jpeg, same: equal(p.data, q.data) }); }
      row.pageCount = r.pageCount; row.bytesAfter = r.bytes.length; bytes = r.bytes; row.answer = 'ok';
      if (withLook) row.look = await look(input, r.bytes).catch(() => null);
    } catch { row.answer = 'threw'; }
    return { row, bytes };
  }

  await deps.mark(STAGES.good);
  const scan = await cleaned('picture-good');
  const good = await one(scan, true);
  const second = good.bytes ? await engines.shrink(good.bytes).then((r) => (r.ok ? 'ok' : r.reason), () => 'threw') : 'not run';

  await deps.mark(STAGES.damaged);
  const damaged = await one(await cleaned('picture-damaged'), false);
  const goodAfterDamaged = await one(scan, false);

  // The same large picture to its end, for its time and memory, and then again with Cancel in the middle of the work.
  await deps.mark(STAGES.slow);
  const large = await cleaned('picture-slow');
  const slow = await one(large, false);

  await settle(700); // the service of the last call ends itself 300 ms after its answer: from here on a process of its kind is the one of the picture
  await deps.mark(STAGES.cancel);
  const job = new AbortController(); call.ended = '';
  // counted from the start of the call for the picture. A fixed time could fall before the decoder begins or after it ends, so it is a share of the time just measured
  const cancelledAfterMs = Math.max(50, Math.round((slow.row.pictureMs[0] ?? 0) * 0.4));
  const begun = new Promise<boolean>((resolve) => { started = () => resolve(true); setTimeout(() => resolve(false), 20_000); });
  deps.meter.lap(); let settled = false;
  const work = engines.shrink(large, { signal: job.signal }).then((r) => (r.ok ? 'ok' : r.reason), () => 'threw').then((a) => { settled = true; return a; });
  const pictureStarted = await begun; if (pictureStarted) await settle(cancelledAfterMs);
  const finishedFirst = call.ended !== '' || settled;
  const t = now(); job.abort(); await deps.native.service.stop().catch(() => undefined); // what the app does (src/upload/nativeUpload.ts, stopEngines)
  const answer = await work; const answerMs = Math.round(now() - t); started = null;
  const cancelled: CancelledCase = { answer, picture: call.ended, pictureStarted, finishedFirst, cancelledAfterMs, answerMs, longestJsBlockMs: deps.meter.lap() };
  await deps.mark(STAGES.wait); await settle(1000);
  await deps.mark(STAGES.gone); await settle(2000); // nothing runs in these two seconds: the watcher looks for what is left
  await deps.mark(STAGES.good);
  const goodAfterCancelled = await one(scan, false);

  return { good: good.row, secondPass: second, damaged: damaged.row, goodAfterDamaged: goodAfterDamaged.row, slow: slow.row, cancelled, goodAfterCancelled: goodAfterCancelled.row };
}
