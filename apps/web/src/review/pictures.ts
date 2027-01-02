// S5-A11 (STORY-014 AC4, security plan R1): the picture of one row, made on this device. The stored report is fetched once per report per visit (one `sign-download`, one `view` entry), the page is
// drawn with PDF.js with the ADR-010 settings (no annotation or link layer), and the row is cut from the page canvas into a second canvas. The crop is handed on as a `data:image/` string:
// no Blob URL, nothing in browser storage. Everything here lives in memory and is dropped by `dispose()` when the person leaves the review, at sign-out and at the idle sign-out.
import { REVIEW_CONFIG, boxFromStored, cropView, lineAbove, lineAt, stripOf, type ReviewApi, type StripCut } from '@fhr/core';
import type { RasteriseReply, RasteriseRequest } from './rasterise.worker.ts';

export type PictureFailure = 'not_found' | 'rate_limited' | 'offline' | 'failed';
export class PictureError extends Error {
  readonly kind: PictureFailure;
  constructor(kind: PictureFailure) { super(kind); this.kind = kind; }
}

export interface Crop { src: string; width: number; height: number; row: { x: number; y: number; w: number; h: number } }
export interface WholePage { src: string; pageCount: number; row: { x: number; y: number; w: number; h: number } | null }

/** STORY-127: one row cut for a list. `heading`: the line of type above its group, when it stands there. */
export interface Strip { src: string; cut: StripCut; heading: { src: string; cut: StripCut } | null }
export interface StripRow { id: string; pageNo: number | null; bbox: readonly number[] | null; printedHeading?: string | null }

interface Page { canvas: HTMLCanvasElement; pageCount: number }
interface Loaded { bytes: Uint8Array }

const isPdf = (b: Uint8Array): boolean => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

// PDF.js runs in a module worker of ours (rasterise.worker.ts), as the upload's inspector does; the page comes back as an ImageBitmap and is drawn into a canvas here.
let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (v: { bitmap: ImageBitmap; pageCount: number }) => void; reject: (e: unknown) => void }>();
function engine(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL('./rasterise.worker.ts', import.meta.url), { type: 'module' });
  w.addEventListener('message', (e: MessageEvent<RasteriseReply>) => {
    const m = e.data;
    if (!m || m.type !== 'rendered') return;
    const q = waiting.get(m.id); waiting.delete(m.id);
    if (m.ok) q?.resolve({ bitmap: m.bitmap, pageCount: m.pageCount }); else q?.reject(new PictureError('failed'));
  });
  w.addEventListener('error', () => { for (const q of waiting.values()) q.reject(new PictureError('failed')); waiting.clear(); w.terminate(); if (worker === w) worker = null; });
  worker = w;
  return w;
}
const opened = new Set<string>();
/** Ends the worker and forgets every report and request it held (dispose, a step that timed out, sign-out): no page bytes stay in memory. */
export function stopRasteriser(): void {
  const w = worker;
  worker = null;
  w?.terminate();
  for (const q of waiting.values()) q.reject(new PictureError('failed'));
  waiting.clear();
  opened.clear();
}
async function drawPdfPage(key: string, bytes: Uint8Array, pageNo: number, width: number): Promise<Page> {
  const w = engine();
  const id = ++nextId;
  const first = !opened.has(key);
  const answer = new Promise<{ bitmap: ImageBitmap; pageCount: number }>((resolve, reject) => { waiting.set(id, { resolve, reject }); });
  if (first) { const copy = bytes.slice().buffer as ArrayBuffer; w.postMessage({ type: 'render', id, key, bytes: copy, pageNo, width } satisfies RasteriseRequest, { transfer: [copy] }); opened.add(key); }
  else w.postMessage({ type: 'render', id, key, pageNo, width } satisfies RasteriseRequest);
  const r = await answer;
  const canvas = document.createElement('canvas');
  canvas.width = r.bitmap.width; canvas.height = r.bitmap.height;
  canvas.getContext('2d')?.drawImage(r.bitmap, 0, 0);
  r.bitmap.close();
  return { canvas, pageCount: r.pageCount };
}

async function drawImage(bytes: Uint8Array, width: number): Promise<Page> {
  const bmp = await createImageBitmap(new Blob([bytes.slice().buffer as ArrayBuffer]));
  const scale = width / bmp.width;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(bmp.width * scale); canvas.height = Math.ceil(bmp.height * scale);
  canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return { canvas, pageCount: 1 };
}

/** Every step ends: a promise that has not settled in `ms` rejects, so the screen says "We could not show the picture" instead of waiting for ever (an engine that hangs in one browser must not hang the review). */
function within<T>(p: Promise<T>, ms: number, kind: PictureFailure = 'failed'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new PictureError(kind)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e: unknown) => { clearTimeout(t); reject(e); });
  });
}
const FILE_MS = 20_000; const DRAW_MS = 25_000;

export function createPictures(api: ReviewApi, getToken: () => Promise<string | null>, /** The bytes themselves, for a file that is not saved yet (the check screen of an upload): then nothing is asked for. */ given?: Uint8Array) {
  const files = new Map<string, Promise<Loaded>>();
  const pages = new Map<string, Promise<Page>>();
  let disposed = false;
  const downloads = new Set<AbortController>();

  function file(documentId: string): Promise<Loaded> {
    let p = files.get(documentId);
    if (p) return p;
    if (given) { p = Promise.resolve({ bytes: given }); files.set(documentId, p); return p; }
    const ctl = new AbortController();
    downloads.add(ctl);
    // after each wait: a review that was left, or a step that was given up, asks for nothing more and keeps nothing
    const live = (): void => { if (disposed || ctl.signal.aborted) throw new PictureError('failed'); };
    p = (async () => {
      const token = await getToken();
      live();
      if (!token) throw new PictureError('failed');
      const link = await api.sign(token, documentId); // one per report per visit
      live();
      if (!link.ok) throw new PictureError(link.code);
      let res: Response;
      try { res = await fetch(link.url, { method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal }); } catch { throw new PictureError('offline'); }
      if (!res.ok) throw new PictureError(res.status === 404 ? 'not_found' : 'failed');
      const bytes = new Uint8Array(await res.arrayBuffer());
      live();
      return { bytes };
    })();
    p = within(p, FILE_MS, 'offline').catch((e: unknown) => { ctl.abort(); throw e; }).finally(() => { downloads.delete(ctl); });
    files.set(documentId, p);
    p.catch(() => { if (files.get(documentId) === p) files.delete(documentId); }); // a failed fetch may be tried again
    return p;
  }
  function page(documentId: string, pageNo: number): Promise<Page> {
    if (disposed) return Promise.reject(new PictureError('failed'));
    const key = `${documentId}:${pageNo}`;
    let p = pages.get(key);
    if (p) return p;
    p = (async () => {
      const f = await file(documentId);
      if (disposed) throw new PictureError('failed'); // left or signed out meanwhile: the bytes go nowhere
      try {
        if (!isPdf(f.bytes)) return await drawImage(f.bytes, REVIEW_CONFIG.pageRenderWidth);
        return await drawPdfPage(documentId, f.bytes, pageNo, REVIEW_CONFIG.pageRenderWidth);
      } catch { opened.delete(documentId); throw new PictureError('failed'); }
    })();
    p = within(p, DRAW_MS).catch((e: unknown) => { if (!disposed && e instanceof PictureError) stopRasteriser(); throw e; }); // a hung step ends the worker, so a hung report cannot stay in memory; a review that was left has ended its own, and the worker may be the next review's by now
    pages.set(key, p);
    p.catch(() => { if (pages.get(key) === p) pages.delete(key); });
    // only a few page canvases are kept at a time
    while (pages.size > 3) { const first = pages.keys().next().value as string; const old = pages.get(first); pages.delete(first); void old?.then((x) => { x.canvas.width = 0; }, () => undefined); }
    return p;
  }

  return {
    /** The row with its margin, cut from the stored page. A value with no usable box has no crop (`failed`). */
    async crop(documentId: string, pageNo: number, bbox: readonly number[] | null): Promise<Crop> {
      const view = cropView(bbox);
      if (!view) throw new PictureError('failed');
      const pg = await page(documentId, pageNo);
      if (disposed) throw new PictureError('failed');
      const W = pg.canvas.width; const H = pg.canvas.height;
      const sx = Math.floor(view.crop.x * W); const sy = Math.floor(view.crop.y * H);
      const sw = Math.max(1, Math.round(view.crop.w * W)); const sh = Math.max(1, Math.round(view.crop.h * H));
      const out = document.createElement('canvas');
      out.width = sw; out.height = sh;
      const ctx = out.getContext('2d');
      if (!ctx) throw new PictureError('failed');
      ctx.drawImage(pg.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const src = out.toDataURL('image/png');
      out.width = 0;
      return { src, width: sw, height: sh, row: view.row };
    },
    /** The whole page, for the wide layout (the row is framed on it). */
    async wholePage(documentId: string, pageNo: number, bbox: readonly number[] | null): Promise<WholePage> {
      const pg = await page(documentId, pageNo);
      if (disposed) throw new PictureError('failed');
      const row = boxFromStored(bbox);
      return { src: pg.canvas.toDataURL('image/png'), pageCount: pg.pageCount, row: row ? { x: row[0], y: row[1], w: row[2] - row[0], h: row[3] - row[1] } : null };
    },
    /** STORY-127: the row of the page that stands where the person pressed (fractions of the page), for its frame; null where nothing is printed. */
    async rowAt(documentId: string, pageNo: number, x: number, y: number): Promise<{ x: number; y: number; w: number; h: number } | null> {
      const pg = await page(documentId, pageNo);
      const ctx = disposed || pg.canvas.width === 0 ? null : pg.canvas.getContext('2d');
      const box = ctx ? lineAt(ctx.getImageData(0, 0, pg.canvas.width, pg.canvas.height), x, y) : null;
      return box ? { x: box[0], y: box[1], w: box[2] - box[0], h: box[3] - box[1] } : null;
    },
    /**
     * STORY-127: the strips of many rows, each given as it is ready, page after page in the order asked for: a page is drawn once and all its strips are cut from it. A row with no box, or whose page cannot be drawn,
     * gets null. `all` are the report's rows, asked for or not: nothing above a neighbour's row is taken for a heading. Ends early when `live` says so.
     */
    async strips(documentId: string, rows: readonly StripRow[], all: readonly StripRow[], give: (id: string, strip: Strip | null) => void, live: () => boolean): Promise<void> {
      const boxed = rows.filter((r) => { const ok = r.pageNo !== null && boxFromStored(r.bbox) !== null; if (!ok) give(r.id, null); return ok; });
      for (const pageNo of new Set(boxed.map((r) => r.pageNo as number))) {
        const mine = boxed.filter((r) => r.pageNo === pageNo);
        let pg: Page;
        try { pg = await page(documentId, pageNo); } catch { if (!live()) return; for (const r of mine) give(r.id, null); continue; }
        if (disposed || !live()) return;
        const { width, height } = pg.canvas;
        const ctx = pg.canvas.getContext('2d');
        const pixels = ctx && width > 0 ? ctx.getImageData(0, 0, width, height) : null;
        const cutOut = (cut: StripCut): string => {
          const out = document.createElement('canvas');
          out.width = cut.w; out.height = cut.h;
          out.getContext('2d')?.drawImage(pg.canvas, cut.x, cut.y, cut.w, cut.h, 0, 0, cut.w, cut.h);
          const src = out.toDataURL('image/png');
          out.width = 0;
          return src;
        };
        const neighbours = all.filter((r) => r.pageNo === pageNo).map((r) => ({ box: boxFromStored(r.bbox), heading: (r.printedHeading ?? '').trim() })).filter((r): r is { box: NonNullable<typeof r.box>; heading: string } => r.box !== null).sort((a, b) => a.box[1] - b.box[1]);
        const headings = new Map<string, Strip['heading']>();
        const headingOf = (name: string): Strip['heading'] => {
          if (!pixels || name === '') return null;
          if (headings.has(name)) return headings.get(name) ?? null;
          const i = neighbours.findIndex((n) => n.heading === name);
          const first = i < 0 ? null : stripOf(pixels, neighbours[i]!.box);
          const cut = first ? lineAbove(pixels, first, i > 0 ? neighbours[i - 1]!.box[3] * height : 0) : null;
          const made = cut ? { src: cutOut(cut), cut } : null;
          headings.set(name, made);
          return made;
        };
        for (const r of mine) {
          const box = boxFromStored(r.bbox);
          const cut = pixels && box ? stripOf(pixels, box) : null;
          give(r.id, cut ? { src: cutOut(cut), cut, heading: headingOf((r.printedHeading ?? '').trim()) } : null);
        }
        await new Promise((done) => { setTimeout(done, 0); }); // the screen answers between two pages
        if (!live()) return;
      }
    },
    /** Drops every file, page and picture held for this visit. */
    dispose(): void {
      disposed = true;
      for (const ctl of downloads) ctl.abort();
      downloads.clear();
      for (const p of pages.values()) void p.then((x) => { x.canvas.width = 0; }, () => undefined);
      pages.clear(); files.clear();
      stopRasteriser();
    },
  };
}
export type Pictures = ReturnType<typeof createPictures>;
