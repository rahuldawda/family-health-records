/// <reference lib="webworker" />
// S5-A3 (ADR-010 D1 `PdfInspector`): PDF.js in a module Web Worker served from our own origin. It reads page count, the text of every page, whether any action script exists and how many files
// are attached. It never renders and never asks for a password; a locked file is a failure the caller turns into a plain refusal. No session, no storage, no network of its own.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import { WorkerMessageHandler } from 'pdfjs-dist/build/pdf.worker.min.mjs';
import { PDFJS_DOCUMENT_OPTIONS } from './pdfjs-config.ts';
import type { InspectorReply, InspectorRequest, PageLayout } from './messages.ts';

// PDF.js parses in this worker (its "fake worker" mode) and starts no worker of its own: a worker inside a worker is not needed, and a nested module worker was the one engine part that did not end in
// Firefox over the report fixtures. The page still has two workers (inspector and editor), both ours.
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = { WorkerMessageHandler };

async function inspect(bytes: ArrayBuffer) {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), ...PDFJS_DOCUMENT_OPTIONS });
  const doc = await task.promise;
  try {
    const pageTexts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      pageTexts.push((await page.getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ').replace(/\s+/g, ' ').trim());
      page.cleanup();
    }
    const attachments = Object.keys((await doc.getAttachments()) ?? {}).length;
    return { pageCount: doc.numPages, pageTexts, hasJSActions: await doc.hasJSActions(), attachments };
  } finally { await task.destroy(); }
}

/** The text of every page with its place, and how much of the page is covered by drawn shapes at least 20 pt wide and high (a chart frame, a bar, a filled box): what the page classifier needs (S5-A4, DOCUMENT_PIPELINE section 4). */
async function analyse(bytes: ArrayBuffer): Promise<PageLayout[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), ...PDFJS_DOCUMENT_OPTIONS });
  const doc = await task.promise;
  try {
    const out: PageLayout[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = tc.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => 'str' in i).filter((i) => i.str.trim() !== '')
        .map((i) => ({ text: i.str, x: i.transform[4]!, y: vp.height - i.transform[5]! - i.height, w: i.width, h: i.height }));
      const ol = await page.getOperatorList();
      let area = 0;
      ol.fnArray.forEach((fn, i) => {
        if (fn !== pdfjs.OPS.constructPath) return;
        const mm = (ol.argsArray[i] as unknown[])[2] as ArrayLike<number> | undefined;
        if (!mm || mm.length !== 4) return;
        const w = Math.abs(mm[2]! - mm[0]!); const h = Math.abs(mm[3]! - mm[1]!);
        if (w >= 20 && h >= 20) area += w * h;
      });
      out.push({ page: p, width: vp.width, height: vp.height, items, graphicsAreaFraction: Math.min(1, area / (vp.width * vp.height)) });
      page.cleanup();
    }
    return out;
  } finally { await task.destroy(); }
}

self.addEventListener('message', (e: MessageEvent<InspectorRequest | { __fhr_e2e?: string }>) => {
  const m = e.data;
  if (m && 'type' in m && m.type === 'analyse') {
    analyse(m.bytes).then(
      (pages) => self.postMessage({ type: 'analysed', id: m.id, ok: true, pages } satisfies InspectorReply),
      () => self.postMessage({ type: 'analysed', id: m.id, ok: false } satisfies InspectorReply),
    );
    return;
  }
  if (m && 'type' in m && m.type === 'inspect') {
    inspect(m.bytes).then(
      (result) => self.postMessage({ type: 'inspected', id: m.id, ok: true, result } satisfies InspectorReply),
      () => self.postMessage({ type: 'inspected', id: m.id, ok: false } satisfies InspectorReply),
    );
  }
});

// the worker hook of the browser tests: answered and installed in the E2E build only (the artefact guard refuses it in a production build)
if (import.meta.env.VITE_E2E_STANDIN === '1') {
  self.addEventListener('securitypolicyviolation', (e) => self.postMessage({ __fhr_e2e: 'csp', directive: e.violatedDirective, blocked: e.blockedURI }));
  self.addEventListener('message', (e: MessageEvent<{ __fhr_e2e?: string }>) => {
    if (e.data?.__fhr_e2e === 'probe') self.postMessage({ __fhr_e2e: 'probe-result', canary: typeof (globalThis as Record<string, unknown>).__fhr_canary });
  });
}
