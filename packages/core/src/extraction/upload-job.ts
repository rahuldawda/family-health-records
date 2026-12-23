// STORY-001, STORY-006, STORY-007 (S5-A6; security R3, R4, R5, R8): "add a report" on the web as a job on ports: validate, clean, optimise, read the text of the kept pages, hash, create the document, write the pages
// while it is `uploading`, PUT the one stored copy, complete. No browser, no network and no file name here: the app gives the engines and the API; the job gives the order and the codes. Nothing of a file is ever logged
// or returned: a failure is one registered line with a code. Never throws.

import type { DuplicateCheck } from './duplicates.ts';

export const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export type AcceptedType = (typeof ACCEPTED_TYPES)[number];
export type FileKind = 'pdf' | 'jpeg' | 'png' | 'webp';
const KIND: Record<AcceptedType, FileKind> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
const HEIC = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']);
const isAccepted = (t: unknown): t is AcceptedType => typeof t === 'string' && (ACCEPTED_TYPES as readonly string[]).includes(t);

/** The first bytes each type starts with, and how many bytes it takes to tell. */
const SIGNATURE: Record<FileKind, { need: number; ok: (h: Uint8Array) => boolean }> = {
  pdf: { need: 5, ok: (h) => [0x25, 0x50, 0x44, 0x46, 0x2d].every((b, i) => h[i] === b) },
  jpeg: { need: 3, ok: (h) => h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff },
  png: { need: 8, ok: (h) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => h[i] === b) },
  webp: { need: 12, ok: (h) => [0x52, 0x49, 0x46, 0x46].every((b, i) => h[i] === b) && [0x57, 0x45, 0x42, 0x50].every((b, i) => h[8 + i] === b) },
};
export type ValidFile = { ok: true; kind: FileKind } | { ok: false; messageKey: 'upload.unsupportedType' | 'upload.heic' };

/** Which files may be added: by the declared type, and, when the first bytes are given, by what the bytes say too (a renamed file gets the same plain message). Nothing about the file is in an answer. */
export function validateFile(f: { type: string; head?: Uint8Array } | null): ValidFile {
  const no: ValidFile = { ok: false, messageKey: 'upload.unsupportedType' };
  if (typeof f !== 'object' || f === null) return no;
  if (typeof f.type === 'string' && HEIC.has(f.type)) return { ok: false, messageKey: 'upload.heic' };
  if (!isAccepted(f.type)) return no;
  const kind = KIND[f.type];
  if (f.head === undefined) return { ok: true, kind };
  if (!(f.head instanceof Uint8Array) || f.head.length < SIGNATURE[kind].need || !SIGNATURE[kind].ok(f.head)) return no;
  return { ok: true, kind };
}

/** A dropped folder is not a file: folders are counted and left out, files stay in order. */
export function validateDrop<T extends object>(entries: readonly T[]): { files: T[]; folders: number } {
  const files = entries.filter((e) => (e as { kind?: string } | null)?.kind !== 'directory');
  return { files, folders: entries.length - files.length };
}

export type StripFailure = 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages';
export interface UploadInput {
  profileId: string;
  /** The picked file as the job sees it: its type, its size and a way to read it. It has no name. */
  file: { type: string; size: number; read(): Promise<Uint8Array> };
  docType: string; docDate: string | null; labOrHospital: string | null; doctor: string | null; isHandwritten: boolean;
}
export interface UploadPorts {
  limits: { maxUploadBytes: number | null };
  engines: {
    strip(bytes: Uint8Array): Promise<{ ok: true; bytes: Uint8Array; pageCount: number } | { ok: false; reason: StripFailure }>;
    optimise(cleaned: Uint8Array): Promise<{ ok: true; bytes: Uint8Array; pageCount: number; removedPages: number } | { ok: false; reason?: string }>;
    cleanImage(bytes: Uint8Array, mime: string): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; reason?: string }>;
    pageTexts(finalBytes: Uint8Array): Promise<string[]>;
  };
  hash(bytes: Uint8Array): Promise<string>;
  api: {
    createUpload(body: Record<string, unknown>): Promise<{ ok: true; documentId: string; url: string; headers: Record<string, string>; duplicate: boolean } | { ok: false; code: string }>;
    savePages(documentId: string, pages: { page_no: number; text: string; text_source: 'text_layer' }[]): Promise<boolean>;
    put(url: string, headers: Record<string, string>, bytes: Uint8Array): Promise<boolean>;
    complete(documentId: string): Promise<'ready' | 'invalid' | 'failed'>;
    /** S5-A9: the group-wide same-file read, by POST (`find_duplicate_documents`), given the hashes as picked and as stored. It never throws; a failed or offline read is `{ ok: false }`. Missing: no check is made. */
    findDuplicateDocuments?(hashes: string[]): Promise<DuplicateCheck>;
  };
  log(event: string, fields?: { errorCode: string }): void;
}
export type UploadCode = 'too_large' | 'unsupported_type' | 'page_too_long' | 'forbidden' | 'not_found' | 'rate_limited' | 'try_again_later' | 'offline' | 'save_failed' | 'unconfirmed' | StripFailure;
export type UploadOutcome =
  | { ok: true; documentId: string; pageCount: number; removedPages: number; sizes: { before: number; after: number }; notOptimised: boolean; photosAsIs: boolean; duplicate: boolean }
  | { ok: false; code: UploadCode };

/** The most one page's text may hold: the database refuses more, and nothing is cut silently (security R5.2). */
export const MAX_PAGE_TEXT = 200_000;
const PASS_ON = new Set(['too_large', 'forbidden', 'not_found', 'rate_limited', 'try_again_later', 'offline', 'unsupported_type']);

class Stop extends Error {
  code: UploadCode;
  constructor(code: UploadCode) { super(code); this.code = code; }
}
/** A network failure (a TypeError from fetch) is "offline"; anything else that goes wrong while saving is "save_failed". The error itself is dropped: its text may hold a value. */
const failure = (e: unknown): Stop => (e instanceof Stop ? e : new Stop(e instanceof TypeError ? 'offline' : 'save_failed'));

/** What the check screen shows before anything is stored (UP-7): the sizes, the pages and which of the three result lines applies. */
export interface UploadPreview { kind: 'made_smaller' | 'not_optimised' | 'photo'; beforeBytes: number; afterBytes: number; keptPages: number; removedPages: number; /** False for a photo and for a PDF with no text layer: the app has not read values from it. */ hasText: boolean }
/** What the person confirmed on the check screen. When given to `commit`, it replaces the person, type, date, lab and doctor of the input. */
export interface ConfirmedValues { personId: string; docType: string; docDate: string | null; lab: string | null; doctor: string | null }
export type Prepared = { ok: true; preview: UploadPreview; commit(values?: ConfirmedValues): Promise<UploadOutcome>; /** The same-file check made before anything is created (S5-A9); `{ ok: false }` when it could not run or there is no port. */ duplicates: DuplicateCheck; /** Runs the same check again (the connection came back on UP-7). Never throws. */ recheck(): Promise<DuplicateCheck> } | { ok: false; code: UploadCode };

const quietLog = (ports: UploadPorts, code: UploadCode): void => { const errorCode = code === 'unconfirmed' ? 'offline' : code; try { ports.log('upload_failed', { errorCode: errorCode }); } catch { /* logging never breaks the answer */ } };

/**
 * The first half of an upload, up to the check screen: type and cap, strip, optimise or clean, the text of the kept pages, the hashes. Nothing is created or stored yet. `commit()` is the second half: it creates the
 * document, writes the pages, PUTs the one copy and completes. A failed `commit()` may be run again (a half-made document stays `uploading` and the nightly expiry removes it).
 * A `complete` that gets no answer may have been saved, so it is asked again with the same id; while the answer is not known the code is `unconfirmed` (never say that nothing was added) and the next
 * `commit()` asks about that same document before anything new is made.
 */
export async function prepareUpload(input: UploadInput, ports: UploadPorts, hooks?: { /** Called when the same-file check starts, so UP-6 can say "Checking for repeats". */ onChecking?: () => void }): Promise<Prepared> {
  try {
    const p = await prepare(input, ports);
    // the same-file check, before anything is created: both hashes (the file as it will be stored, and as it was picked) go to our own backend by POST and nowhere else; they are not returned, logged or kept
    const hashes = p.sha256 === p.sourceSha256 ? [p.sha256] : [p.sha256, p.sourceSha256];
    const check = async (): Promise<DuplicateCheck> => {
      const find = ports.api.findDuplicateDocuments;
      if (!find) return { ok: false };
      try { const r: unknown = await find.call(ports.api, hashes); return typeof r === 'object' && r !== null && (r as { ok?: unknown }).ok === true && Array.isArray((r as { matches?: unknown }).matches) ? (r as DuplicateCheck) : { ok: false }; } catch { return { ok: false }; }
    };
    try { hooks?.onChecking?.(); } catch { /* a screen's callback never breaks the job */ }
    const duplicates = await check();
    const preview: UploadPreview = { kind: p.photosAsIs ? 'photo' : p.notOptimised ? 'not_optimised' : 'made_smaller', beforeBytes: p.picked.length, afterBytes: p.stored.length, keptPages: p.pageCount, removedPages: p.removedPages, hasText: p.texts.some((x) => typeof x === 'string' && x.trim() !== '') };
    const sent: Sent = { created: null };
    return {
      ok: true, preview, duplicates, recheck: check,
      async commit(values?: ConfirmedValues): Promise<UploadOutcome> {
        const final: UploadInput = values ? { ...input, profileId: values.personId, docType: values.docType, docDate: values.docDate, labOrHospital: values.lab, doctor: values.doctor } : input;
        try { return await commit(final, ports, p, sent); } catch (e) { const code = failure(e).code; quietLog(ports, code); return { ok: false, code }; }
      },
    };
  } catch (e) {
    const code = failure(e).code;
    quietLog(ports, code);
    return { ok: false, code };
  }
}

/** Both halves in one go, for a caller with nothing to show in between. */
export async function runUpload(input: UploadInput, ports: UploadPorts): Promise<UploadOutcome> {
  const p = await prepareUpload(input, ports);
  return p.ok ? p.commit() : p;
}

interface PreparedState { picked: Uint8Array; stored: Uint8Array; pageCount: number; removedPages: number; notOptimised: boolean; photosAsIs: boolean; texts: string[]; sha256: string; sourceSha256: string }

async function prepare(input: UploadInput, ports: UploadPorts): Promise<PreparedState> {
  const { file } = input;
  // 1. the type and the cap, before the file is read (security R3: no arrayBuffer over the cap)
  if (!isAccepted(file?.type)) throw new Stop('unsupported_type');
  const cap = ports.limits.maxUploadBytes;
  if (cap !== null && file.size > cap) throw new Stop('too_large');
  const kind = KIND[file.type];
  let picked: Uint8Array;
  try { picked = await file.read(); } catch { throw new Stop('unreadable'); }

  // 2. clean: a PDF is stripped first and a refusal is final; a photo has its EXIF, XMP and GPS taken off
  let stored: Uint8Array; let pageCount = 1; let removedPages = 0; let notOptimised = false; let texts: string[] = [];
  if (kind === 'pdf') {
    let cleaned: Awaited<ReturnType<UploadPorts['engines']['strip']>>;
    try { cleaned = await ports.engines.strip(picked); } catch { throw new Stop('unreadable'); }
    if (!cleaned.ok) throw new Stop(cleaned.reason);
    stored = cleaned.bytes; pageCount = cleaned.pageCount;
    const better = await Promise.resolve().then(() => ports.engines.optimise(cleaned.bytes)).catch(() => null);
    if (better && better.ok && better.bytes.length < cleaned.bytes.length) { stored = better.bytes; pageCount = better.pageCount; removedPages = better.removedPages; } else notOptimised = true;
    // the text of the kept pages, read from the bytes that will be stored (security R5.1)
    try { texts = await ports.engines.pageTexts(stored); } catch { texts = []; }
    if (texts.some((t) => typeof t === 'string' && t.length > MAX_PAGE_TEXT)) throw new Stop('page_too_long');
  } else {
    let cleaned: Awaited<ReturnType<UploadPorts['engines']['cleanImage']>>;
    try { cleaned = await ports.engines.cleanImage(picked, file.type); } catch { throw new Stop('unreadable'); }
    if (!cleaned.ok) throw new Stop('unreadable');
    stored = cleaned.bytes;
  }

  // 3. the hashes: the stored copy, and the file as it was picked
  let sha256: string; let sourceSha256: string;
  try { sha256 = await ports.hash(stored); sourceSha256 = await ports.hash(picked); } catch { throw new Stop('save_failed'); }
  return { picked, stored, pageCount, removedPages, notOptimised, photosAsIs: kind !== 'pdf', texts, sha256, sourceSha256 };
}

/** The document whose `complete` got no answer: it may be saved. */
interface Sent { created: { documentId: string; duplicate: boolean } | null }

const saved = (p: PreparedState, c: { documentId: string; duplicate?: boolean }): UploadOutcome =>
  ({ ok: true, documentId: c.documentId, pageCount: p.pageCount, removedPages: p.removedPages, sizes: { before: p.picked.length, after: p.stored.length }, notOptimised: p.notOptimised, photosAsIs: p.photosAsIs, duplicate: c.duplicate === true });
/** `complete`, or null when no answer came. */
const complete = (ports: UploadPorts, documentId: string) => ports.api.complete(documentId).catch(() => null);

async function commit(input: UploadInput, ports: UploadPorts, p: PreparedState, sent: Sent): Promise<UploadOutcome> {
  if (sent.created) {
    const again = await complete(ports, sent.created.documentId);
    if (again === 'ready') return saved(p, sent.created);
    if (again === null) throw new Stop('unconfirmed');
    // only a refused object is a definite "not saved": it is given up. A server error says nothing about it, so it is asked about again next time.
    if (again !== 'invalid') throw new Stop('unconfirmed');
    sent.created = null;
    throw new Stop('save_failed');
  }
  // create the document, the pages while it is `uploading`, the one object, then complete (security R4)
  let created: Awaited<ReturnType<UploadPorts['api']['createUpload']>>;
  try {
    created = await ports.api.createUpload({
      profile_id: input.profileId, size: p.stored.length, sha256: p.sha256, source_sha256: p.sourceSha256, mime: input.file.type, doc_type: input.docType, doc_date: input.docDate, lab_or_hospital: input.labOrHospital, doctor: input.doctor,
      page_count: p.pageCount, removed_page_count: p.removedPages, labels: p.notOptimised ? ['not_optimised'] : [], is_handwritten: input.isHandwritten,
    });
  } catch (e) { throw failure(e); }
  if (!created.ok) throw new Stop(PASS_ON.has(created.code) ? (created.code as UploadCode) : 'save_failed');
  const pages = p.texts.map((text, i) => ({ page_no: i + 1, text, text_source: 'text_layer' as const })).filter((x) => typeof x.text === 'string' && x.text.length > 0);
  try {
    if (pages.length > 0 && !(await ports.api.savePages(created.documentId, pages))) throw new Stop('save_failed');
    if (!(await ports.api.put(created.url, created.headers, p.stored))) throw new Stop('save_failed');
  } catch (e) { throw failure(e); }
  let answer = await complete(ports, created.documentId);
  if (answer === null) answer = await complete(ports, created.documentId);
  // only "ready" or a refused object says what happened: the first request may still be running, and a server error can come after the report became ready
  if (answer === null || answer === 'failed') { sent.created = { documentId: created.documentId, duplicate: created.duplicate }; throw new Stop('unconfirmed'); }
  if (answer !== 'ready') throw new Stop('save_failed');
  return saved(p, created);
}
