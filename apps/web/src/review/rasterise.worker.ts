/// <reference lib="webworker" />
// S5-A11 (ADR-010 D1 `PageRasteriser`): PDF.js in a module Web Worker served from our own origin, the same setup as the upload's inspector worker (`engines/inspector.worker.ts`): "fake worker" mode inside this
// worker, no nested worker, no network of its own. It draws one page of a stored report to an OffscreenCanvas with the ADR-010 settings (no annotation or link layer) and hands the picture back as an ImageBitmap.
// Nothing is stored, logged or fetched here; the bytes arrive in the message and the worker keeps each opened report in memory until told to close it.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import { WorkerMessageHandler } from 'pdfjs-dist/build/pdf.worker.min.mjs';
import { PDFJS_DOCUMENT_OPTIONS, PDFJS_RENDER_OPTIONS } from '../engines/pdfjs-config.ts';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = { WorkerMessageHandler };

export type RasteriseRequest =
  | { type: 'render'; id: number; key: string; bytes?: ArrayBuffer; pageNo: number; width: number }
  | { type: 'close'; key: string };
export type RasteriseReply = { type: 'rendered'; id: number; ok: true; bitmap: ImageBitmap; pageCount: number } | { type: 'rendered'; id: number; ok: false };

// worker threads have no `document`: PDF.js asks this factory for its working canvases
class OffscreenCanvasFactory {
  create(width: number, height: number) {
    if (width <= 0 || height <= 0) throw new Error('Invalid canvas size');
    const canvas = new OffscreenCanvas(width, height);
    return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
  }
  reset(c: { canvas: OffscreenCanvas }, width: number, height: number) { c.canvas.width = width; c.canvas.height = height; }
  destroy(c: { canvas: OffscreenCanvas | null; context: unknown }) { if (c.canvas) { c.canvas.width = 0; c.canvas.height = 0; } c.canvas = null; c.context = null; }
  getNoAlphaContext(canvas: OffscreenCanvas) { return canvas.getContext('2d', { alpha: false, willReadFrequently: true }); }
}

type Doc = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
const open = new Map<string, { doc: Doc; destroy: () => Promise<void> }>();

async function render(m: Extract<RasteriseRequest, { type: 'render' }>): Promise<{ bitmap: ImageBitmap; pageCount: number }> {
  let entry = open.get(m.key);
  if (!entry) {
    if (!m.bytes) throw new Error('no file');
    // a worker has no `document.fonts`: without this the letters of a font that is in the file are left out, and the page comes back with its lines but not its text
    const task = pdfjs.getDocument({ data: new Uint8Array(m.bytes), ...PDFJS_DOCUMENT_OPTIONS, disableFontFace: true, CanvasFactory: OffscreenCanvasFactory });
    entry = { doc: await task.promise, destroy: () => task.destroy() };
    open.set(m.key, entry);
  }
  const page = await entry.doc.getPage(Math.min(Math.max(1, m.pageNo), entry.doc.numPages));
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: m.width / base.width });
  const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas');
  await page.render({ canvas: null, canvasContext: context as unknown as CanvasRenderingContext2D, viewport, ...PDFJS_RENDER_OPTIONS }).promise;
  page.cleanup();
  return { bitmap: canvas.transferToImageBitmap(), pageCount: entry.doc.numPages };
}

self.addEventListener('message', (e: MessageEvent<RasteriseRequest>) => {
  const m = e.data;
  if (!m) return;
  if (m.type === 'close') { const x = open.get(m.key); open.delete(m.key); void x?.destroy(); return; }
  if (m.type !== 'render') return;
  render(m).then(
    (r) => self.postMessage({ type: 'rendered', id: m.id, ok: true, bitmap: r.bitmap, pageCount: r.pageCount } satisfies RasteriseReply, { transfer: [r.bitmap] }),
    () => self.postMessage({ type: 'rendered', id: m.id, ok: false } satisfies RasteriseReply),
  );
});

// the worker hook of the browser tests: answered and installed in the E2E build only (the artefact guard refuses it in a production build)
if (import.meta.env.VITE_E2E_STANDIN === '1') {
  self.addEventListener('securitypolicyviolation', (e) => self.postMessage({ __fhr_e2e: 'csp', directive: e.violatedDirective, blocked: e.blockedURI }));
  self.addEventListener('message', (e: MessageEvent<{ __fhr_e2e?: string }>) => {
    if (e.data?.__fhr_e2e === 'probe') self.postMessage({ __fhr_e2e: 'probe-result', canary: typeof (globalThis as Record<string, unknown>).__fhr_canary });
  });
}
