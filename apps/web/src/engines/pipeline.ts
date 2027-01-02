// S5-A3 and S5-A6 (ADR-010 D1): the page's side of the two engine workers. `processFile` turns the bytes of a picked file into a cleaned PDF or a refusal code: it asks the editor worker for the SR-40 strip,
// forwards the editor's "what does the engine see?" questions to the inspector worker (PDF.js), hashes the result, and gives up after a time limit by ending both workers, so a hang on a hostile
// file leaves the page usable (the next file starts fresh workers). `optimiseFile` asks the editor for the page removal and compression of an already cleaned PDF; `analyseFile` asks the inspector for the
// text and shapes of every page (the page classifier's input); `readTexts` asks it for the text of every page. The workers live for the session, one job at a time. Nothing here knows a file name or reads file text.
import { sha256Hex } from './hasher.ts';
import type { EditorReply, EditorRequest, InspectorReply, InspectorRequest, PageImages, PageLayout } from './messages.ts';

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
/** How long to wait before a worker whose code did not arrive is started again. */
const AGAIN_MS = [300, 1500];
const NOT_LOADED = Symbol('not loaded');
/** The code of a worker could not be fetched: the connection changed just then (a phone going from Wi-Fi to mobile data, ERR_NETWORK_CHANGED). That is told by a plain event; an error in running code is an ErrorEvent.
 *  The file is not to blame, and was not looked at yet. */
const notLoaded = (e: Event): boolean => !('message' in e);
let stops = 0;
/** Runs a job, and again with fresh workers when their code did not arrive; not after Cancel. */
async function untilLoaded<R>(job: () => Promise<R | typeof NOT_LOADED>, fail: () => R): Promise<R> {
  const before = stops;
  for (const ms of AGAIN_MS) { const r = await job(); if (r !== NOT_LOADED) return r; await new Promise((go) => setTimeout(go, ms)); if (stops !== before) return fail(); }
  const r = await job(); return r === NOT_LOADED ? fail() : r;
}
/** Ends both workers now (the person pressed Cancel): the job that is running answers `timeout` and the next one starts fresh workers. */
export function stopEngines(): void { stops++; stop(); }

let jobId = 0;
let requestId = 0; // unique over the session, so a late answer of an earlier job can never match a later job

/** One job on the editor worker: its inspect questions go to the inspector worker; `match` turns the editor's final reply into the answer. */
function editorJob<R>(request: (id: number, copy: ArrayBuffer) => EditorRequest, input: Uint8Array, match: (m: EditorReply, id: number) => R | Promise<R> | null, fail: (reason: Refusal) => R): Promise<R> {
  return untilLoaded<R>(() => new Promise((resolve) => {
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
        inspector.postMessage({ type: 'inspect', id: rid, bytes: m.bytes } satisfies InspectorRequest, { transfer: [m.bytes] });
        return;
      }
      if (m.id !== id) return;
      const out = match(m, id);
      if (out === null) return;
      Promise.resolve(out).then(finish, () => finish(fail('unreadable')));
    };
    const onFail = (e: Event): void => { stop(); finish(notLoaded(e) ? NOT_LOADED : fail('unreadable')); };
    const timer = setTimeout(() => { stop(); finish(fail('timeout')); }, WATCHDOG_MS);
    function finish(r: R | typeof NOT_LOADED): void {
      if (done) return;
      done = true; clearTimeout(timer);
      inspector.removeEventListener('message', onInspector); editor.removeEventListener('message', onEditor);
      inspector.removeEventListener('error', onFail); editor.removeEventListener('error', onFail);
      resolve(r);
    }
    inspector.addEventListener('message', onInspector); editor.addEventListener('message', onEditor);
    inspector.addEventListener('error', onFail); editor.addEventListener('error', onFail);
    const copy = input.slice().buffer;
    editor.postMessage(request(id, copy), { transfer: [copy] });
  }), () => fail('unreadable'));
}

export function processFile(input: Uint8Array): Promise<Processed> {
  return editorJob<Processed>(
    (id, bytes) => ({ type: 'strip', id, bytes }), input,
    (m) => {
      if (m.type !== 'stripped') return null;
      if (!m.ok) return { ok: false, reason: m.reason as Refusal };
      const bytes = new Uint8Array(m.bytes);
      return sha256Hex(bytes).then((sha256) => ({ ok: true as const, bytes, pageCount: m.pageCount, sha256 }));
    },
    (reason) => ({ ok: false, reason }),
  );
}

export type Optimised = { ok: true; bytes: Uint8Array; pageCount: number; removedPageCount: number; label: 'not_optimised' | null } | { ok: false; reason: string };
/** Page removal and compression of an already cleaned PDF, in the editor worker. The plan says which pages (1-based, ascending) go. */
export function optimiseFile(cleaned: Uint8Array, plan: { remove: number[]; kinds: string[] }): Promise<Optimised> {
  return editorJob<Optimised>(
    (id, bytes) => ({ type: 'optimise', id, bytes, plan }), cleaned,
    (m) => {
      if (m.type !== 'optimised') return null;
      return m.ok ? { ok: true, bytes: new Uint8Array(m.bytes), pageCount: m.pageCount, removedPageCount: m.removedPageCount, label: m.label } : { ok: false, reason: m.reason };
    },
    (reason) => ({ ok: false, reason }),
  );
}

export type Shrunk = { ok: true; bytes: Uint8Array; pageCount: number; notOptimised?: true } | { ok: false; reason: string; notOptimised?: true };
/** STORY-126: the same cleaned PDF with smaller pictures and nothing in it twice, made in the editor worker. `nothing_to_shrink`: it is as small as it gets. Any other reason is a failure, and the caller keeps the file it had. */
export function shrinkFile(cleaned: Uint8Array): Promise<Shrunk> {
  return editorJob<Shrunk>(
    (id, bytes) => ({ type: 'shrink', id, bytes }), cleaned,
    (m) => (m.type !== 'shrunk' ? null : { ...(m.ok ? { ok: true as const, bytes: new Uint8Array(m.bytes), pageCount: m.pageCount } : { ok: false as const, reason: m.reason }), ...(m.notOptimised ? { notOptimised: true as const } : {}) }),
    (reason) => ({ ok: false, reason }),
  );
}

/** Which pages of the file as picked are provably blank (pdf/blank.ts), in the editor worker; null when it could not be done. */
export function readBlank(picked: Uint8Array): Promise<boolean[] | null> {
  return editorJob<{ blank: boolean[] | null }>((id, bytes) => ({ type: 'blank', id, bytes }), picked, (m) => (m.type === 'blanked' ? { blank: m.blank } : null), () => ({ blank: null })).then((r) => r.blank);
}

/** Where the pages of `stored` paint images, and the metadata of `picked` (S5-A12), in the editor worker; null when it could not be done. */
export function readImages(stored: Uint8Array, picked: Uint8Array): Promise<PageImages | null> {
  return editorJob<PageImages | null>((id, bytes) => ({ type: 'images', id, bytes, picked }), stored, (m) => (m.type === 'imaged' ? m.result : null), () => null);
}

/** One question to the inspector worker, with the same watchdog. */
function inspectorJob<R>(bytes: Uint8Array, request: (id: number, copy: ArrayBuffer) => InspectorRequest, match: (m: InspectorReply) => R | null): Promise<R | null> {
  return untilLoaded<R | null>(() => new Promise((resolve) => {
    const { inspector } = start();
    const rid = ++requestId;
    let done = false;
    const onMessage = (e: MessageEvent<InspectorReply | { __fhr_e2e?: string }>): void => {
      const m = e.data;
      if (!m || !('type' in m) || m.id !== rid) return;
      const out = match(m);
      if (out !== null) finish(out);
    };
    const onFail = (e: Event): void => { stop(); finish(notLoaded(e) ? NOT_LOADED : null); };
    const timer = setTimeout(() => { stop(); finish(null); }, WATCHDOG_MS);
    function finish(r: R | null | typeof NOT_LOADED): void {
      if (done) return;
      done = true; clearTimeout(timer); inspector.removeEventListener('message', onMessage); inspector.removeEventListener('error', onFail); resolve(r);
    }
    inspector.addEventListener('message', onMessage); inspector.addEventListener('error', onFail);
    const copy = bytes.slice().buffer;
    inspector.postMessage(request(rid, copy), { transfer: [copy] });
  }), () => null);
}
/** The text and shapes of every page, for the classifier; null when the file cannot be read. */
export function analyseFile(bytes: Uint8Array): Promise<PageLayout[] | null> {
  return inspectorJob<PageLayout[]>(bytes, (id, copy) => ({ type: 'analyse', id, bytes: copy }), (m) => (m.type === 'analysed' ? (m.ok ? m.pages : []) : null)).then((r) => (r !== null && r.length > 0 ? r : null));
}
/** The text of every page of these bytes; an empty list when it cannot be read. */
export function readTexts(bytes: Uint8Array): Promise<string[]> {
  return inspectorJob<string[]>(bytes, (id, copy) => ({ type: 'inspect', id, bytes: copy }), (m) => (m.type === 'inspected' ? (m.ok ? m.result.pageTexts : []) : null)).then((r) => r ?? []);
}
