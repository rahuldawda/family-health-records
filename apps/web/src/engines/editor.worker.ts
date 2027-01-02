/// <reference lib="webworker" />
// S5-A3 (ADR-010 D1 `PdfEditor`): the SR-40 strip of core in a module Web Worker, never on the page that holds the session tokens, so a hang or a crash on a hostile file does not take the app down.
// The strip asks "what does the engine see?" through the page, which forwards the question to the inspector worker; this worker has no PDF.js, no session and no network.
import { optimiseDigital } from '@fhr/core/extraction/optimise';
import { stripActiveContent, type Inspected } from '@fhr/core/pdf';
import { blankPages } from '@fhr/core/pdf/blank';
import { pageImages, pdfMetadata } from '@fhr/core/pdf/graphics';
import { codecWith } from '@fhr/core/pdf/picture-rows';
import { shrinkPdf } from '@fhr/core/pdf/shrink';
import type { EditorReply, EditorRequest } from './messages.ts';
import { openJpeg } from './open-jpeg.ts';

let next = 0;
const waiting = new Map<number, (r: { ok: boolean; result?: Inspected }) => void>();
const inspect = (bytes: Uint8Array): Promise<Inspected> => new Promise((resolve, reject) => {
  const id = ++next;
  waiting.set(id, (r) => (r.ok && r.result ? resolve(r.result) : reject(new Error('inspect'))));
  const copy = bytes.slice().buffer;
  self.postMessage({ type: 'inspect', id, bytes: copy } satisfies EditorReply, { transfer: [copy] });
});

self.addEventListener('message', (e: MessageEvent<EditorRequest | { __fhr_e2e?: string }>) => {
  const m = e.data;
  if (!m || !('type' in m)) return;
  if (m.type === 'inspected') { const w = waiting.get(m.id); waiting.delete(m.id); w?.({ ok: m.ok, result: m.result }); return; }
  if (m.type === 'images') {
    void Promise.all([pageImages(new Uint8Array(m.bytes)), pdfMetadata(m.picked)]).then(([r, metadata]) => self.postMessage({ type: 'imaged', id: m.id, result: { pages: r.ok ? r.pages : [], metadata } } satisfies EditorReply));
    return;
  }
  if (m.type === 'blank') {
    void blankPages(new Uint8Array(m.bytes)).then((r) => self.postMessage({ type: 'blanked', id: m.id, blank: r.ok ? r.blank : null } satisfies EditorReply));
    return;
  }
  if (m.type === 'optimise') {
    void optimiseDigital(new Uint8Array(m.bytes), { inspect, plan: m.plan }).then((r) => {
      if (r.ok) { const out = r.bytes.slice().buffer; self.postMessage({ type: 'optimised', id: m.id, ok: true, bytes: out, pageCount: r.pageCount, removedPageCount: r.removedPageCount, label: r.label } satisfies EditorReply, { transfer: [out] }); }
      else self.postMessage({ type: 'optimised', id: m.id, ok: false, reason: r.reason } satisfies EditorReply);
    });
    return;
  }
  if (m.type === 'shrink') {
    void shrinkPdf(new Uint8Array(m.bytes), { inspect, codec: codecWith(openJpeg) }).then((r) => {
      if (r.ok) { const out = r.bytes.slice().buffer; self.postMessage({ type: 'shrunk', id: m.id, ok: true, bytes: out, pageCount: r.pageCount, ...(r.notOptimised ? { notOptimised: true } : {}) } satisfies EditorReply, { transfer: [out] }); }
      else self.postMessage({ type: 'shrunk', id: m.id, ok: false, reason: r.reason, ...(r.notOptimised ? { notOptimised: true } : {}) } satisfies EditorReply);
    });
    return;
  }
  if (m.type === 'strip') {
    void stripActiveContent(new Uint8Array(m.bytes), { inspect }).then((r) => {
      if (r.ok) { const out = r.bytes.slice().buffer; self.postMessage({ type: 'stripped', id: m.id, ok: true, bytes: out, pageCount: r.pageCount } satisfies EditorReply, { transfer: [out] }); }
      else self.postMessage({ type: 'stripped', id: m.id, ok: false, reason: r.reason } satisfies EditorReply);
    });
  }
});

// the worker hook of the browser tests: installed in the E2E build only (the artefact guard refuses it in a production build)
if (import.meta.env.VITE_E2E_STANDIN === '1') {
  self.addEventListener('securitypolicyviolation', (e) => self.postMessage({ __fhr_e2e: 'csp', directive: e.violatedDirective, blocked: e.blockedURI }));
  self.addEventListener('message', (e: MessageEvent<{ __fhr_e2e?: string }>) => {
    if (e.data?.__fhr_e2e === 'probe') self.postMessage({ __fhr_e2e: 'probe-result', canary: typeof (globalThis as Record<string, unknown>).__fhr_canary });
  });
}
