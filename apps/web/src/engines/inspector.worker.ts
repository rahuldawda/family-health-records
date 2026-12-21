/// <reference lib="webworker" />
// S5-A3 (ADR-010 D1 `PdfInspector`): PDF.js in a module Web Worker served from our own origin. It reads page count, the text of every page, whether any action script exists and how many files
// are attached. It never renders and never asks for a password; a locked file is a failure the caller turns into a plain refusal. No session, no storage, no network of its own.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import { WorkerMessageHandler } from 'pdfjs-dist/build/pdf.worker.min.mjs';
import { PDFJS_DOCUMENT_OPTIONS } from './pdfjs-config.ts';
import type { InspectorReply, InspectorRequest } from './messages.ts';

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

self.addEventListener('message', (e: MessageEvent<InspectorRequest | { __fhr_e2e?: string }>) => {
  const m = e.data;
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
