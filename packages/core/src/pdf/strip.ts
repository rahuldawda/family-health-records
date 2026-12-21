// S5-A3 (STORY-006 AC8 and AC9, STORY-007, STORY-001 AC10), ADR-010 D1 "the SR-40 algorithm": a PDF in, a PDF with no active content out, or a refusal. Bytes in and bytes out, no I/O, never throws.
// Steps: refuse encrypted files; copy only the kept pages into a new document (a new catalog, so the old one's actions, names, forms, outlines and XMP are gone); rebuild each page from an
// allow-list of keys; drop /Metadata and the other action keys from every object that is left; sweep every object that is no longer reachable; save in full; then verify, with three
// independent checks, that nothing is left. A kept stream that happens to hold a forbidden name fails closed. Nothing in a result carries text of the file.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFObjectCopier, PDFPage, PDFRef, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';

/** What the engine (PDF.js on the web) says about a file, supplied by the app: the strip function asks it about the source and about the exact bytes it returns. */
export interface Inspected { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
export type Inspect = (bytes: Uint8Array) => Promise<Inspected>;
export type { Limits };
export { DEFAULT_LIMITS };
export type StripReason = 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages';
export type StripResult = { ok: true; bytes: Uint8Array; pageCount: number; keptPages: number[] } | { ok: false; reason: StripReason };
/** Cooperative scheduling: every step that works over the whole input hands control back to the event loop after `sliceMs` of work (default 25), by `yieldNow` (default: a zero-delay timer), so a phone's JS thread
 * never blocks for seconds on a large file. Nothing about the result depends on it: `sliceMs: Infinity` never yields and gives the same bytes. */
export interface StripPace { sliceMs?: number; yieldNow?: () => Promise<void> }
export interface StripOptions { inspect: Inspect; keepPages?: number[]; limits?: Partial<Limits>; signal?: AbortSignal; pace?: StripPace }

/** Names that must not be in an output (ADR-010 step 6b), and the page and catalog keys the allow-list drops. A key or a name value in either list is a failure. */
const FORBIDDEN = ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'EmbeddedFiles', 'FileAttachment', 'Filespec', 'AA', 'RichMedia', 'SubmitForm', 'ImportData', 'GoToR', 'Metadata',
  'Annots', 'PieceInfo', 'Thumb', 'StructParents', 'AcroForm', 'Outlines', 'Names', 'StructTreeRoot', 'URI', 'EF', 'Dests', 'OCProperties', 'Perms', 'Collection'] as const;
const FORBIDDEN_SET = new Set<string>(FORBIDDEN);
/** Keys removed from every object that stays: the places a script, an action or XMP can hang. */
const STRIP_KEYS = new Set<string>(['Metadata', 'PieceInfo', 'AA', 'OpenAction', 'JS', 'JavaScript', 'EF', 'RichMedia', 'Thumb', 'StructParents', 'Annots']);
const PAGE_KEYS = new Set<string>(['Type', 'Parent', 'MediaBox', 'CropBox', 'Rotate', 'UserUnit', 'Resources', 'Contents']);
const INHERITED = ['MediaBox', 'CropBox', 'Rotate', 'Resources'] as const;

class Refuse extends Error {
  reason: StripReason;
  constructor(reason: StripReason) { super(reason); this.reason = reason; }
}

const SLICE_MS = 25; // work between two hand-backs
const BYTES_PER_STEP = 16384; // bytes turned into text per call
const INFLATE_STEP = 262144; // compressed bytes fed to the inflater per call
const WINDOW = 1048576; // characters scanned for names per call
const OVERLAP = 64; // longer than any forbidden name written with #xx escapes (13 letters of 3 characters) plus the look-ahead
type Pace = () => Promise<void>;
function makePace(p: StripPace | undefined, tick: () => void): Pace {
  const slice = p?.sliceMs ?? SLICE_MS; const yieldNow = p?.yieldNow ?? (() => new Promise<void>((r) => setTimeout(r, 0)));
  let last = Date.now();
  // every call checks the deadline and the abort signal, and so does every hand-back: on a phone this is the only limit on how long the strip may run
  return async () => { tick(); if (Date.now() - last >= slice) { await yieldNow(); last = Date.now(); tick(); } };
}
/** Bytes as one character each. `apply` is several times faster than spreading the bytes, and the text is built a slice at a time with a hand-back between slices. */
const latin1Sync = (b: Uint8Array): string => String.fromCharCode.apply(null, b as unknown as number[]);
async function latin1(b: Uint8Array, pace: Pace): Promise<string> {
  const parts: string[] = [];
  for (let i = 0; i < b.length; i += BYTES_PER_STEP) { parts.push(latin1Sync(b.subarray(i, Math.min(b.length, i + BYTES_PER_STEP)))); await pace(); }
  return parts.join('');
}
/** `/J#61vaScript` is the name `/JavaScript`: names are read the way a PDF reader reads them. */
const decodeNames = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const NAME_RE = new RegExp(`/(${FORBIDDEN.join('|')})(?![A-Za-z0-9_.\\-])`);
/** A forbidden name anywhere in the text, read in windows that overlap, so that the answer is that of the whole text. */
async function hasName(text: string, pace: Pace): Promise<boolean> {
  if (text.length <= WINDOW) return NAME_RE.test(decodeNames(text));
  for (let i = 0; i < text.length; i += WINDOW - OVERLAP) {
    if (NAME_RE.test(decodeNames(text.slice(i, i + WINDOW)))) return true;
    await pace();
  }
  return false;
}
/** The streams of a file, as the pattern `stream` (not `endstream`) followed by an optional CR and a LF: `at` is where the keyword starts, `start` and `end` bound the data. */
async function eachStream(text: string, pace: Pace, tick: () => void, on: (at: number, start: number, end: number) => Promise<boolean | void>): Promise<void> {
  let pos = 0;
  for (;;) {
    const at = text.indexOf('stream', pos);
    if (at < 0) return;
    pos = at + 1;
    if (at >= 3 && text.startsWith('end', at - 3)) continue;
    let start = at + 6;
    if (text[start] === '\r') start++;
    if (text[start] !== '\n') continue;
    start++;
    const end = text.indexOf('endstream', start);
    if (end < 0) return;
    tick();
    if ((await on(at, start, end)) === false) return;
    pos = end + 9;
    await pace();
  }
}
/** Inflates a stream into `sink`, a slice of the compressed bytes at a time, with one budget for all streams; a stream that is not Flate is left (false). Over the budget is a refusal (a Flate bomb). */
async function inflate(raw: Uint8Array, sink: (chunk: Uint8Array) => void, pace: Pace): Promise<boolean> {
  try {
    const z = new Unzlib(sink);
    if (raw.length === 0) z.push(raw, true);
    for (let o = 0; o < raw.length; o += INFLATE_STEP) { z.push(raw.subarray(o, Math.min(raw.length, o + INFLATE_STEP)), o + INFLATE_STEP >= raw.length); await pace(); }
    return true;
  } catch (e) { if (e instanceof Refuse) throw e; return false; }
}

/** Is a forbidden name in the file outside its streams, in each stream as it is, or in each stream inflated (one budget for everything inflated; over it is a refusal)? Nothing is kept: each piece is scanned when it is met. */
async function scanFile(bytes: Uint8Array, cap: number, tick: () => void, pace: Pace): Promise<boolean> {
  const text = await latin1(bytes, pace); let last = 0; let inflated = 0; let found = false;
  await eachStream(text, pace, tick, async (_at, start, end) => {
    found = (await hasName(text.slice(last, start), pace)) || found; last = end;
    found = (await hasName(text.slice(start, end), pace)) || found;
    const chunks: Uint8Array[] = [];
    const ok = await inflate(bytes.subarray(start, end), (chunk) => { inflated += chunk.length; if (inflated > cap) throw new Refuse('too_large'); chunks.push(chunk); }, pace);
    if (ok && chunks.length > 0) {
      const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.length; }
      found = (await hasName(await latin1(all, pace), pace)) || found;
    }
  });
  found = (await hasName(text.slice(last), pace)) || found;
  return found;
}
/** Before the source is parsed: the object streams (/ObjStm) are inflated within the budget, so one that inflates without end is refused instead of loaded (a bomb in the parser itself). */
async function objectStreamBudget(text: string, bytes: Uint8Array, cap: number, tick: () => void, pace: Pace): Promise<void> {
  let inflated = 0;
  await eachStream(text, pace, tick, async (at, start, end) => {
    if (!/\/ObjStm/.test(decodeNames(text.slice(Math.max(0, at - 400), at)))) return;
    await inflate(bytes.subarray(start, end), (chunk) => { inflated += chunk.length; if (inflated > cap) throw new Refuse('too_large'); }, pace);
  });
}

/** Every object of a document, reached from the root only (the swept set), as a visitor over the parsed graph. */
async function walk(doc: PDFDocument, fromRoot: boolean, visit: (o: PDFObject) => void, pace: Pace): Promise<Set<string>> {
  const ctx = doc.context; const seen = new Set<string>(); const stack: PDFObject[] = []; let n = 0;
  if (fromRoot) { const root = ctx.trailerInfo.Root; if (root) stack.push(root); } else for (const [ref] of ctx.enumerateIndirectObjects()) stack.push(ref);
  while (stack.length > 0) {
    if ((++n & 255) === 0) await pace();
    const o = stack.pop()!;
    if (o instanceof PDFRef) { if (seen.has(o.tag)) continue; seen.add(o.tag); const t = ctx.lookup(o); if (t) stack.push(t); continue; }
    visit(o);
    if (o instanceof PDFStream) stack.push(o.dict);
    else if (o instanceof PDFDict) for (const [, v] of o.entries()) stack.push(v);
    else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) stack.push(o.get(i));
  }
  return seen;
}

export async function stripActiveContent(input: Uint8Array, opts: StripOptions): Promise<StripResult> {
  const limits: Limits = { ...DEFAULT_LIMITS, ...(opts.limits ?? {}) };
  const t0 = Date.now();
  const tick = (): void => { if (opts.signal?.aborted || Date.now() - t0 >= limits.timeoutMs) throw new Refuse('timeout'); };
  const pace = makePace(opts.pace, tick);
  try {
    tick();
    if (!(input instanceof Uint8Array) || input.length === 0) throw new Refuse('unreadable');
    if (input.length > limits.maxInputBytes) throw new Refuse('too_large');
    if (latin1Sync(input.subarray(0, 1024)).indexOf('%PDF-') < 0) throw new Refuse('unreadable');
    // one copy on entry: the budget scan, the parser and the engine all see the same bytes, even if the caller changes its buffer while the strip hands control back
    const data = input.slice();

    await objectStreamBudget(await latin1(data, pace), data, limits.maxInflatedBytes, tick, pace);
    let src: PDFDocument;
    // the parser only reads the bytes, so it gets the entry copy and no other
    try { src = await PDFDocument.load(data, { updateMetadata: false }); } catch (e) { throw new Refuse(e instanceof Error && /encrypt/i.test(e.name + e.message) ? 'encrypted' : 'unreadable'); }
    tick();
    const pageCount = src.getPageCount();
    if (pageCount > limits.maxPages) throw new Refuse('too_many_pages');
    if (src.context.enumerateIndirectObjects().length > limits.maxObjects) throw new Refuse('too_many_objects');
    const keep = opts.keepPages ?? Array.from({ length: pageCount }, (_, i) => i + 1);
    if (keep.length === 0 || keep.some((p, i) => !Number.isInteger(p) || p < 1 || p > pageCount || (i > 0 && p <= keep[i - 1]!))) throw new Refuse('bad_pages');

    // the engine's own view of the source: the text that every kept page must still have
    let before: Inspected;
    try { before = await opts.inspect(data.slice()); } catch { throw new Refuse('unreadable'); }
    tick();

    // an inherited attribute becomes the page's own before the copy, so a page keeps its fonts, its size and its rotation
    const srcPages = src.getPages();
    for (const i of keep.map((p) => p - 1)) {
      const node = srcPages[i]!.node;
      for (const k of INHERITED) { const name = PDFName.of(k); if (node.get(name) === undefined) { const v = node.getInheritableAttribute(name); if (v !== undefined) node.set(name, v); } }
    }
    const out = await PDFDocument.create({ updateMetadata: false });
    // what `copyPages` does (one copier for all pages, so shared fonts and images are copied once), a page at a time with a hand-back between pages
    await src.flush();
    const copier = PDFObjectCopier.for(src.context, out.context);
    const nodes = [];
    for (const i of keep.map((p) => p - 1)) { nodes.push(copier.copy(srcPages[i]!.node)); await pace(); }
    const copies: PDFPage[] = nodes.map((copy) => PDFPage.of(copy, out.context.register(copy), out)); // registered after all are copied, as `copyPages` does, so the object numbers are the same
    for (const page of copies) {
      for (const key of [...page.node.keys()]) if (!PAGE_KEYS.has(key.decodeText())) page.node.delete(key);
      out.addPage(page);
    }
    tick();
    // drop the action and metadata keys from every object that stays, then sweep what is not reachable
    const reached = await walk(out, true, (o) => {
      const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
      if (d) for (const key of [...d.keys()]) if (STRIP_KEYS.has(key.decodeText())) d.delete(key);
    }, pace);
    let swept = 0;
    for (const [ref] of out.context.enumerateIndirectObjects()) { if (!reached.has(ref.tag)) out.context.delete(ref); if ((++swept & 255) === 0) await pace(); }
    tick();
    const bytes = await out.save({ useObjectStreams: false });
    tick();

    // verification, three independent checks (ADR-010 step 6): the parsed graph, the raw and inflated bytes, and the engine's own view
    let bad = await scanFile(bytes, limits.maxInflatedBytes, tick, pace);
    if (!bad) {
      const check = await PDFDocument.load(bytes, { updateMetadata: false });
      await walk(check, false, (o) => {
        if (o instanceof PDFName) { if (FORBIDDEN_SET.has(o.decodeText())) bad = true; return; }
        const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
        if (d) for (const key of d.keys()) if (FORBIDDEN_SET.has(key.decodeText())) bad = true;
      }, pace);
    }
    if (bad) throw new Refuse('verification_failed');
    tick();
    let after: Inspected;
    try { after = await opts.inspect(bytes.slice()); } catch { throw new Refuse('verification_failed'); }
    if (after.pageCount !== keep.length || after.hasJSActions || after.attachments !== 0 || after.pageTexts.length !== keep.length
      || keep.some((p, i) => after.pageTexts[i] !== before.pageTexts[p - 1])) throw new Refuse('verification_failed');
    return { ok: true, bytes, pageCount: keep.length, keptPages: keep };
  } catch (e) {
    return { ok: false, reason: e instanceof Refuse ? e.reason : 'unreadable' };
  }
}
