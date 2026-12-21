// S5-A3 (ADR-010 D1): the page's side of the two engine workers. `processFile` turns the bytes of a picked file into a cleaned PDF or a refusal code: it asks the editor worker for the SR-40 strip,
// forwards the editor's "what does the engine see?" questions to the inspector worker (PDF.js), hashes the result, and gives up after a time limit by ending both workers, so a hang on a hostile
// file leaves the page usable (the next file starts fresh workers). The workers live for the session, one job at a time. Nothing here knows a file name or reads file text.
import { sha256Hex } from './hasher.ts';
import type { EditorReply, InspectorReply } from './messages.ts';

export type Refusal = 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages';
export type Processed = { ok: true; bytes: Uint8Array; pageCount: number; sha256: string } | { ok: false; reason: Refusal };
/** How long one job may take before the workers are ended (the strip has its own, shorter budget). */
const WATCHDOG_MS = 25_000;

interface Engines { inspector: Worker; editor: Worker }
let engines: Engines | null = null;
function start(): Engines {
  if (engines) return engines;
  const inspector = new Worker(new URL('./inspector.worker.ts', import.meta.url), { type: 'module' });
  const editor = new Worker(new URL('./editor.worker.ts', import.meta.url), { type: 'module' });
  engines = { inspector, editor };
  return engines;
}
function stop(): void { engines?.inspector.terminate(); engines?.editor.terminate(); engines = null; }

let jobId = 0;
let requestId = 0; // unique over the session, so a late answer of an earlier job can never match a later job
export function processFile(input: Uint8Array): Promise<Processed> {
  return new Promise((resolve) => {
    const { inspector, editor } = start();
    const id = ++jobId;
    let done = false;
    const pending = new Map<number, number>(); // inspector request id -> editor request id
    const onInspector = (e: MessageEvent<InspectorReply | { __fhr_e2e?: string }>): void => {
      const m = e.data;
      if (!m || !('type' in m) || m.type !== 'inspected') return;
      const editorId = pending.get(m.id); pending.delete(m.id);
      if (editorId !== undefined) editor.postMessage({ type: 'inspected', id: editorId, ok: m.ok, result: m.ok ? m.result : undefined });
    };
    const onEditor = (e: MessageEvent<EditorReply | { __fhr_e2e?: string }>): void => {
      const m = e.data;
      if (!m || !('type' in m)) return;
      if (m.type === 'inspect') {
        const rid = ++requestId; pending.set(rid, m.id);
        inspector.postMessage({ type: 'inspect', id: rid, bytes: m.bytes }, { transfer: [m.bytes] });
      } else if (m.type === 'stripped' && m.id === id) {
        if (!m.ok) { finish({ ok: false, reason: m.reason as Refusal }); return; }
        const bytes = new Uint8Array(m.bytes);
        sha256Hex(bytes).then((sha256) => finish({ ok: true, bytes, pageCount: m.pageCount, sha256 }), () => finish({ ok: false, reason: 'unreadable' }));
      }
    };
    const onFail = (): void => { stop(); finish({ ok: false, reason: 'unreadable' }); };
    const timer = setTimeout(() => { stop(); finish({ ok: false, reason: 'timeout' }); }, WATCHDOG_MS);
    function finish(r: Processed): void {
      if (done) return;
      done = true; clearTimeout(timer);
      inspector.removeEventListener('message', onInspector); editor.removeEventListener('message', onEditor);
      inspector.removeEventListener('error', onFail); editor.removeEventListener('error', onFail);
      resolve(r);
    }
    inspector.addEventListener('message', onInspector); editor.addEventListener('message', onEditor);
    inspector.addEventListener('error', onFail); editor.addEventListener('error', onFail);
    const copy = input.slice().buffer;
    editor.postMessage({ type: 'strip', id, bytes: copy }, { transfer: [copy] });
  });
}
