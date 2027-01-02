// STORY-001, STORY-006, STORY-007 (S5-A6; security R3, R4, R5, R8): "add a report" on the web as a job on ports: validate, clean, optimise, read the text of the kept pages, hash, create the document, write the pages
// while it is `uploading`, PUT the one stored copy, complete. No browser, no network and no file name here: the app gives the engines and the API; the job gives the order and the codes. Nothing of a file is ever logged
// or returned: a failure is one registered line with a code. Never throws.

import { canBeDrawn } from '../insights/series.ts';
import type { Thresholds } from './route.ts';
import { findContentDuplicate, type ContentCheck, type ContentRead, type DuplicateCheck } from './duplicates.ts';
import { MAX_PAGE_TEXT } from './page-limit.ts';
import { MAX_VALUES_PER_DOCUMENT, readLayouts, valueRows, type PageLayouts, type PageTextSource, type ReadResult, type ValueRow } from './values.ts';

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
    /** `picked` is the file as picked: what is blank is judged on it (STORY-007). Without it no page is removed. */
    /** "Not optimised" (OD-013) means something failed: `label` on a result whose removal failed, or `ok: false` with any reason but `'nothing_to_remove'`, which is the one answer that says nothing went wrong. */
    optimise(cleaned: Uint8Array, picked?: Uint8Array): Promise<{ ok: true; bytes: Uint8Array; pageCount: number; removedPages: number; label?: 'not_optimised' | null } | { ok: false; reason?: string }>;
    /** STORY-126: the cleaned PDF with smaller pictures and nothing in it twice. `'nothing_to_shrink'` says that nothing went wrong; any other reason is a failure (OD-013) and the file stays as it was. `notOptimised`: no picture could be done, which is a failure too, whatever else was done. Missing: not tried. */
    shrink?(cleaned: Uint8Array): Promise<{ ok: true; bytes: Uint8Array; pageCount: number; notOptimised?: true } | { ok: false; reason?: string; notOptimised?: true }>;
    cleanImage(bytes: Uint8Array, mime: string): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; reason?: string }>;
    pageTexts(finalBytes: Uint8Array): Promise<string[]>;
    /** S5-A12: the pages of the stored PDF with their text in place and their images, and the metadata of the file as picked. Null when it cannot be read. Missing: no value is read. */
    layouts?(finalBytes: Uint8Array, pickedBytes: Uint8Array): Promise<PageLayouts | null>;
  };
  /** The thresholds values are routed with; the shipped file when left out. Tests give their own, to prove the rules with the auto-accept switch on. */
  thresholds?: Thresholds;
  hash(bytes: Uint8Array): Promise<string>;
  api: {
    createUpload(body: Record<string, unknown>): Promise<{ ok: true; documentId: string; url: string; headers: Record<string, string>; duplicate: boolean } | { ok: false; code: string }>;
    savePages(documentId: string, pages: { page_no: number; text: string; text_source: PageTextSource }[]): Promise<boolean>;
    /** S5-A12: every value of the report in one write, so all are stored or none. `pending` counts the stored rows that wait to be checked (the server may hold back an `auto_accepted` one). `retry: false` means the server will not take these rows. */
    saveValues?(rows: ValueRow[]): Promise<{ ok: true; pending: number } | { ok: false; retry: boolean; /** The server's hourly limit. */ limit?: boolean }>;
    put(url: string, headers: Record<string, string>, bytes: Uint8Array): Promise<boolean>;
    complete(documentId: string): Promise<'ready' | 'invalid' | 'failed'>;
    /** S5-A12 (security L-c): gives up an upload that is still `uploading`, so it can never become ready (`abandon_upload`). True when it was given up. */
    abandonUpload?(documentId: string): Promise<boolean>;
    /** S5-A9: the group-wide same-file read, by POST (`find_duplicate_documents`), given the hashes as picked and as stored. It never throws; a failed or offline read is `{ ok: false }`. Missing: no check is made. */
    findDuplicateDocuments?(hashes: string[]): Promise<DuplicateCheck>;
    /** STORY-010: the chosen person's live saved reports with their values, to be compared here on the device. Missing: no check is made. */
    findSameContentReports?(profileId: string): Promise<ContentRead>;
  };
  log(event: string, fields?: { errorCode: string }): void;
}
export type UploadCode = 'too_large' | 'unsupported_type' | 'page_too_long' | 'forbidden' | 'not_found' | 'rate_limited' | 'try_again_later' | 'offline' | 'save_failed' | 'unconfirmed' | StripFailure;
/** What became of the values of the report, for UP-9. `not_read`: by design (photo, scan, bill, handwritten). `none`: read, no lab values. `unreadable`: reading failed. `not_saved`: the server would not take them. */
export interface ValuesOutcome { state: 'not_read' | 'none' | 'saved' | 'unreadable' | 'not_saved'; count: number; toCheck: number; unreadPages: number; unreadRows: number; /** The report was saved with a date. Trends draws no value without one. */ dated: boolean; /** A waiting value cannot be drawn as read (`canBeDrawn`), so no sentence may promise it a place in Trends. */ undrawable?: boolean }
const noValues = (state: ValuesOutcome['state'], dated: boolean, unreadPages = 0, unreadRows = 0): ValuesOutcome => ({ state, count: 0, toCheck: 0, unreadPages, unreadRows, dated });
/** Types whose values are never read in v1: neither is a report (OD-026; STORY-108 question A12-Q1). */
const NOT_READ_TYPES = new Set(['bill', 'insurance_policy']);
/** False for a type whose values are never read, so a screen does not speak of its values. */
export const readsValues = (docType: string): boolean => !NOT_READ_TYPES.has(docType);
export type UploadOutcome =
  | { ok: true; documentId: string; pageCount: number; removedPages: number; sizes: { before: number; after: number }; notOptimised: boolean; photosAsIs: boolean; duplicate: boolean; values: ValuesOutcome }
  | { ok: false; code: UploadCode };

export { MAX_PAGE_TEXT };
const PASS_ON = new Set(['too_large', 'forbidden', 'not_found', 'rate_limited', 'try_again_later', 'offline', 'unsupported_type']);

class Stop extends Error {
  code: UploadCode;
  constructor(code: UploadCode) { super(code); this.code = code; }
}
/** A network failure (a TypeError from fetch) is "offline"; anything else that goes wrong while saving is "save_failed". The error itself is dropped: its text may hold a value. */
const failure = (e: unknown): Stop => (e instanceof Stop ? e : new Stop(e instanceof TypeError ? 'offline' : 'save_failed'));

/** What the check screen shows before anything is stored (UP-7): the sizes, the pages and which of the three result lines applies. */
export interface UploadPreview { kind: 'made_smaller' | 'same_size' | 'not_optimised' | 'photo'; beforeBytes: number; afterBytes: number; keptPages: number; removedPages: number; /** False for a photo and for a PDF with no text layer: the app has not read values from it. */ hasText: boolean; /** Set when lab values were read from the file (they are saved unless the type chosen is one that is not read). */ hasValues?: boolean }
/** "Made smaller" is said of a file that lost no page only when it is more than a tenth smaller than the one picked. */
const madeSmaller = (before: number, after: number): boolean => (before - after) * 10 > before;
/** What the person confirmed on the check screen. When given to `commit`, it replaces the person, type, date, lab and doctor of the input. */
export interface ConfirmedValues { personId: string; docType: string; docDate: string | null; lab: string | null; doctor: string | null }
export type Prepared = { ok: true; preview: UploadPreview; commit(values?: ConfirmedValues): Promise<UploadOutcome>; /** The same-file check made before anything is created (S5-A9); `{ ok: false }` when it could not run or there is no port. */ duplicates: DuplicateCheck; /** Runs the same check again (the connection came back on UP-7). Never throws. */ recheck(): Promise<DuplicateCheck>; /** STORY-010: is a report with this date, lab and the values read from this file already saved for this person? Asked again whenever one of them changes. Never throws. */ sameContent(of: { personId: string; docType: string; docDate: string | null; lab: string | null }): Promise<ContentCheck>; /** The person has left the check screen: an upload whose answer is unknown is given up, now or when its last request ends. Never throws. */ leave?(): void } | { ok: false; code: UploadCode };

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
    const preview: UploadPreview = { kind: p.photosAsIs ? 'photo' : p.notOptimised ? 'not_optimised' : p.removedPages > 0 || madeSmaller(p.picked.length, p.stored.length) ? 'made_smaller' : 'same_size', beforeBytes: p.picked.length, afterBytes: p.stored.length, keptPages: p.pageCount, removedPages: p.removedPages, hasText: p.texts.some((x) => typeof x === 'string' && x.trim() !== ''), ...(p.read !== null && p.read !== 'unreadable' && p.read.values.length > 0 ? { hasValues: true } : {}) };
    const sent: Sent = { created: null, unsure: false, left: false, busy: false };
    return {
      ok: true, preview, duplicates, recheck: check,
      async sameContent(of): Promise<ContentCheck> {
        const find = ports.api.findSameContentReports;
        // no date, no lab, or no value of this file that would be saved: nothing to compare, and nothing is read (AC5)
        if (!find || !of.docDate || !of.lab?.trim() || !readsValues(of.docType) || p.read === null || p.read === 'unreadable') return { ok: true, match: null };
        const values = valueRows(p.read.values, { documentId: '', profileId: of.personId, takenOn: of.docDate }).rows.flatMap((r) => (r.marker_code !== null && r.value_normalised !== null ? [{ markerCode: r.marker_code, normalised: r.value_normalised }] : []));
        if (values.length === 0) return { ok: true, match: null };
        try {
          const saved = await find.call(ports.api, of.personId);
          return saved.ok ? { ok: true, match: findContentDuplicate({ date: of.docDate, lab: of.lab, values }, saved.reports) } : { ok: false };
        } catch { return { ok: false }; }
      },
      leave(): void { sent.left = true; void giveUp(ports, sent); },
      async commit(values?: ConfirmedValues): Promise<UploadOutcome> {
        const final: UploadInput = values ? { ...input, profileId: values.personId, docType: values.docType, docDate: values.docDate, labOrHospital: values.lab, doctor: values.doctor } : input;
        sent.busy = true;
        try { return await commit(final, ports, p, sent); } catch (e) { const code = failure(e).code; quietLog(ports, code); return { ok: false, code }; } finally { sent.busy = false; await giveUp(ports, sent); }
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

/** `read`: null when values are not read by design; `'unreadable'` when reading failed. */
interface PreparedState { picked: Uint8Array; stored: Uint8Array; pageCount: number; removedPages: number; notOptimised: boolean; photosAsIs: boolean; texts: string[]; read: ReadResult | 'unreadable' | null; sha256: string; sourceSha256: string }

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
    const better = await Promise.resolve().then(() => ports.engines.optimise(cleaned.bytes, picked)).catch(() => null);
    if (better?.ok) {
      if (better.bytes.length < cleaned.bytes.length) { stored = better.bytes; pageCount = better.pageCount; removedPages = better.removedPages; }
      notOptimised = better.label === 'not_optimised';
    } else notOptimised = better?.reason !== 'nothing_to_remove'; // anything not positively known as fine is a failure
    // smaller pictures, after the pages that go are gone. Only a file that is smaller and has the same pages replaces the one there is
    if (ports.engines.shrink) {
      const smaller = await Promise.resolve(stored).then((b) => ports.engines.shrink!(b)).catch(() => null);
      if (smaller?.ok) { if (smaller.pageCount === pageCount && smaller.bytes.length < stored.length) stored = smaller.bytes; } else if (smaller?.reason !== 'nothing_to_shrink') notOptimised = true;
      if (smaller?.notOptimised === true) notOptimised = true;
    }
    // the text of the kept pages, read from the bytes that will be stored (security R5.1)
    try { texts = await ports.engines.pageTexts(stored); } catch { texts = []; }
    if (texts.some((t) => typeof t === 'string' && t.length > MAX_PAGE_TEXT)) throw new Stop('page_too_long');
  } else {
    let cleaned: Awaited<ReturnType<UploadPorts['engines']['cleanImage']>>;
    try { cleaned = await ports.engines.cleanImage(picked, file.type); } catch { throw new Stop('unreadable'); }
    if (!cleaned.ok) throw new Stop('unreadable');
    stored = cleaned.bytes;
  }

  // the values, on the device, from the bytes that will be stored. A failure here never stops the report from being saved; the person is told
  let read: PreparedState['read'] = null;
  if (kind === 'pdf' && !input.isHandwritten && ports.engines.layouts && texts.some((t) => typeof t === 'string' && t.trim() !== '')) {
    try { const l = await ports.engines.layouts(stored, picked); read = (l && await readLayouts(l, ports.thresholds)) || 'unreadable'; } catch { read = 'unreadable'; }
  } else if (kind === 'pdf' && !input.isHandwritten && ports.engines.layouts && texts.length === 0) read = 'unreadable'; // not even the text of the pages could be read

  // 3. the hashes: the stored copy, and the file as it was picked
  let sha256: string; let sourceSha256: string;
  try { sha256 = await ports.hash(stored); sourceSha256 = await ports.hash(picked); } catch { throw new Stop('save_failed'); }
  return { picked, stored, pageCount, removedPages, notOptimised, photosAsIs: kind !== 'pdf', texts, read, sha256, sourceSha256 };
}

/** How a page was read: without a layout reader there is no evidence either way and the word stays as before; a reader that failed leaves the page unverified. */
const sourceOf = (p: PreparedState, ports: UploadPorts, i: number): PageTextSource => (p.read && p.read !== 'unreadable' ? p.read.sources[i] ?? 'embedded_ocr' : ports.engines.layouts ? 'embedded_ocr' : 'text_layer');

/** The values go in while the document is `uploading` and after its pages (the server checks a value against its page). A passing failure fails the save, so nothing is lost; a refusal that would repeat saves the report and says so. */
async function saveValues(input: UploadInput, ports: UploadPorts, p: PreparedState, documentId: string): Promise<ValuesOutcome> {
  const dated = input.docDate !== null;
  if (!readsValues(input.docType) || p.read === null) return noValues('not_read', dated);
  if (p.read === 'unreadable') return noValues('unreadable', dated);
  const { rows, leftOut } = valueRows(p.read.values, { documentId, profileId: input.profileId, takenOn: input.docDate });
  // every row left out: the values could not be read, and no other line says anything about them (design, 23 Dec 2026)
  if (rows.length === 0) return leftOut > 0 ? noValues('unreadable', dated) : noValues('none', dated, p.read.unreadPages);
  // only a lab report's values are ever accepted on their own (security M-C): another document can quote an older result
  if (input.docType !== 'lab_report') for (const row of rows) row.verification_status = 'pending';
  if (!ports.api.saveValues || rows.length > MAX_VALUES_PER_DOCUMENT) return noValues('not_saved', dated, p.read.unreadPages, leftOut);
  const r = await ports.api.saveValues(rows);
  // the server never keeps a value it cannot draw as accepted, so every such row is one of those waiting
  if (r.ok) return { state: 'saved', count: rows.length, toCheck: r.pending, unreadPages: p.read.unreadPages, unreadRows: leftOut, dated, ...(r.pending > 0 && !rows.every(canBeDrawn) ? { undrawable: true } : {}) };
  if (r.retry) throw new Stop(r.limit ? 'rate_limited' : 'save_failed');
  return noValues('not_saved', dated, p.read.unreadPages, leftOut);
}

/** The document whose `complete` got no answer: it may be saved. Its values are already in it, so asking again writes none. `left`: the person has left the screen. */
interface Sent { created: { documentId: string; duplicate: boolean; values: ValuesOutcome } | null; /** `created` has no answer yet: false once it is known to be ready. */ unsure: boolean; left: boolean; busy: boolean }

/** After the person has left, an upload whose answer is still unknown is given up, so that it cannot become ready later (security L-c). A ready one is not touched by the server. Best effort: the nightly expiry removes what stays. */
async function giveUp(ports: UploadPorts, sent: Sent): Promise<void> {
  if (!sent.left || sent.busy || !sent.unsure || !sent.created) return;
  try { await ports.api.abandonUpload?.(sent.created.documentId); } catch { /* it expires */ }
}

const saved = (p: PreparedState, c: { documentId: string; duplicate?: boolean; values: ValuesOutcome }): UploadOutcome =>
  ({ ok: true, documentId: c.documentId, pageCount: p.pageCount, removedPages: p.removedPages, sizes: { before: p.picked.length, after: p.stored.length }, notOptimised: p.notOptimised, photosAsIs: p.photosAsIs, duplicate: c.duplicate === true, values: c.values });
/** `complete`, or null when no answer came. */
const complete = (ports: UploadPorts, documentId: string) => ports.api.complete(documentId).catch(() => null);

async function commit(input: UploadInput, ports: UploadPorts, p: PreparedState, sent: Sent): Promise<UploadOutcome> {
  if (sent.created) {
    const again = await complete(ports, sent.created.documentId);
    if (again === 'ready') { sent.unsure = false; return saved(p, sent.created); }
    if (again === null) throw new Stop('unconfirmed');
    // only a refused object is a definite "not saved": it is given up. A server error says nothing about it, so it is asked about again next time.
    if (again !== 'invalid') throw new Stop('unconfirmed');
    sent.created = null; sent.unsure = false;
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
  const pages = p.texts.map((text, i) => ({ page_no: i + 1, text, text_source: sourceOf(p, ports, i) })).filter((x) => typeof x.text === 'string' && x.text.length > 0);
  let values: ValuesOutcome;
  try {
    if (pages.length > 0 && !(await ports.api.savePages(created.documentId, pages))) throw new Stop('save_failed');
    values = await saveValues(input, ports, p, created.documentId);
    if (!(await ports.api.put(created.url, created.headers, p.stored))) throw new Stop('save_failed');
  } catch (e) { throw failure(e); }
  let answer = await complete(ports, created.documentId);
  if (answer === null) answer = await complete(ports, created.documentId);
  // only "ready" or a refused object says what happened: the first request may still be running, and a server error can come after the report became ready
  if (answer === null || answer === 'failed') { sent.created = { documentId: created.documentId, duplicate: created.duplicate, values }; sent.unsure = true; throw new Stop('unconfirmed'); }
  if (answer !== 'ready') throw new Stop('save_failed');
  return saved(p, { documentId: created.documentId, duplicate: created.duplicate, values });
}
