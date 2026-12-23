// S5-A11 (STORY-014 AC4, security plan R1): the picture of one row, made on this device. The stored report is fetched once per report per visit (one `sign-download`, one `view` entry), the page is
// drawn with PDF.js with the ADR-010 settings (no annotation or link layer), and the row is cut from the page canvas into a second canvas. The crop is handed on as a `data:image/` string:
// no Blob URL, nothing in browser storage. Everything here lives in memory and is dropped by `dispose()` when the person leaves the review, at sign-out and at the idle sign-out.
import { REVIEW_CONFIG, boxFromStored, cropView, type ReviewApi } from '@fhr/core';
import { PDFJS_DOCUMENT_OPTIONS, PDFJS_RENDER_OPTIONS } from '../engines/pdfjs-config.ts';

export type PictureFailure = 'not_found' | 'rate_limited' | 'offline' | 'failed';
export class PictureError extends Error {
  readonly kind: PictureFailure;
  constructor(kind: PictureFailure) { super(kind); this.kind = kind; }
}

export interface Crop { src: string; width: number; height: number; row: { x: number; y: number; w: number; h: number } }
export interface WholePage { src: string; pageCount: number; row: { x: number; y: number; w: number; h: number } | null }

interface Page { canvas: HTMLCanvasElement; pageCount: number }
interface Loaded { bytes: Uint8Array }

const isPdf = (b: Uint8Array): boolean => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

type PdfJs = typeof import('pdfjs-dist/build/pdf.mjs');
let pdfjs: Promise<PdfJs> | null = null;
function engine(): Promise<PdfJs> {
  pdfjs ??= (async () => {
    const [lib, worker] = await Promise.all([import('pdfjs-dist/build/pdf.mjs'), import('pdfjs-dist/build/pdf.worker.min.mjs')]);
    // PDF.js parses in "fake worker" mode on this page, as in the inspector worker: no second worker, nothing fetched from another origin
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = { WorkerMessageHandler: worker.WorkerMessageHandler };
    return lib;
  })();
  return pdfjs;
}

type Pdf = Awaited<ReturnType<PdfJs['getDocument']>['promise']>;
interface Doc { pdf: Pdf; destroy: () => Promise<void> }
async function openPdf(bytes: Uint8Array): Promise<Doc> {
  const lib = await engine();
  const task = lib.getDocument({ data: bytes.slice(), ...PDFJS_DOCUMENT_OPTIONS });
  return { pdf: await task.promise, destroy: () => task.destroy() };
}
async function drawPdfPage(doc: Pdf, pageNo: number, width: number): Promise<Page> {
  const n = Math.min(Math.max(1, pageNo), doc.numPages);
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport, ...PDFJS_RENDER_OPTIONS }).promise;
  page.cleanup();
  return { canvas, pageCount: doc.numPages };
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

export function createPictures(api: ReviewApi, getToken: () => Promise<string | null>) {
  const files = new Map<string, Promise<Loaded>>();
  const pages = new Map<string, Promise<Page>>();
  const docs = new Map<string, Promise<Doc>>(); // a report is parsed once per visit, not once per page
  let disposed = false;

  function file(documentId: string): Promise<Loaded> {
    let p = files.get(documentId);
    if (p) return p;
    p = (async () => {
      const token = await getToken();
      if (!token) throw new PictureError('failed');
      const link = await api.sign(token, documentId); // one per report per visit
      if (!link.ok) throw new PictureError(link.code);
      let res: Response;
      try { res = await fetch(link.url, { method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch { throw new PictureError('offline'); }
      if (!res.ok) throw new PictureError(res.status === 404 ? 'not_found' : 'failed');
      return { bytes: new Uint8Array(await res.arrayBuffer()) };
    })();
    p = within(p, FILE_MS, 'offline');
    files.set(documentId, p);
    p.catch(() => { if (files.get(documentId) === p) files.delete(documentId); }); // a failed fetch may be tried again
    return p;
  }
  function page(documentId: string, pageNo: number): Promise<Page> {
    const key = `${documentId}:${pageNo}`;
    let p = pages.get(key);
    if (p) return p;
    p = (async () => {
      const f = await file(documentId);
      try {
        if (!isPdf(f.bytes)) return await drawImage(f.bytes, REVIEW_CONFIG.pageRenderWidth);
        let d = docs.get(documentId);
        if (!d) { d = openPdf(f.bytes); docs.set(documentId, d); }
        return await drawPdfPage((await d).pdf, pageNo, REVIEW_CONFIG.pageRenderWidth);
      } catch { docs.delete(documentId); throw new PictureError('failed'); }
    })();
    p = within(p, DRAW_MS);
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
    /** Drops every file, page and picture held for this visit. */
    dispose(): void {
      disposed = true;
      for (const p of pages.values()) void p.then((x) => { x.canvas.width = 0; }, () => undefined);
      pages.clear(); files.clear();
      for (const d of docs.values()) void d.then((x) => x.destroy(), () => undefined);
      docs.clear();
    },
  };
}
export type Pictures = ReturnType<typeof createPictures>;
