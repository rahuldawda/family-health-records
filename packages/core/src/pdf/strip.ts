// S5-A3 (STORY-006 AC8 and AC9, STORY-007, STORY-001 AC10), ADR-010 D1 "the SR-40 algorithm": a PDF in, a PDF with no active content out, or a refusal. Bytes in and bytes out, no I/O, never throws.
// Steps: refuse encrypted files; copy only the kept pages into a new document (a new catalog, so the old one's actions, names, forms, outlines and XMP are gone); rebuild each page from an
// allow-list of keys; drop /Metadata and the other action keys from every object that is left; sweep every object that is no longer reachable; save in full; then verify, with three
// independent checks, that nothing is left. A kept stream that happens to hold a forbidden name fails closed. Nothing in a result carries text of the file.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';

/** What the engine (PDF.js on the web) says about a file, supplied by the app: the strip function asks it about the source and about the exact bytes it returns. */
export interface Inspected { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
export type Inspect = (bytes: Uint8Array) => Promise<Inspected>;
export type { Limits };
export { DEFAULT_LIMITS };
export type StripReason = 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages';
export type StripResult = { ok: true; bytes: Uint8Array; pageCount: number; keptPages: number[] } | { ok: false; reason: StripReason };
export interface StripOptions { inspect: Inspect; keepPages?: number[]; limits?: Partial<Limits>; signal?: AbortSignal }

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

const latin1 = (b: Uint8Array): string => {
  const parts: string[] = [];
  for (let i = 0; i < b.length; i += 16384) parts.push(String.fromCharCode(...b.subarray(i, Math.min(b.length, i + 16384))));
  return parts.join('');
};
/** `/J#61vaScript` is the name `/JavaScript`: names are read the way a PDF reader reads them. */
const decodeNames = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const NAME_RE = new RegExp(`/(${FORBIDDEN.join('|')})(?![A-Za-z0-9_.\\-])`);

/** The raw file text outside the streams, each stream as it is and inflated when it is Flate, with one budget for everything inflated; over the budget is a refusal (a Flate bomb). */
function scanText(bytes: Uint8Array, cap: number, tick: () => void): string[] {
  const text = latin1(bytes); const texts: string[] = []; let last = 0; let inflated = 0;
  const re = /(?<!end)stream\r?\n/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    tick();
    const start = m.index + m[0].length; const end = text.indexOf('endstream', start);
    if (end < 0) break;
    texts.push(text.slice(last, start)); last = end;
    const raw = bytes.subarray(start, end);
    texts.push(text.slice(start, end));
    const chunks: Uint8Array[] = []; let ok = true;
    try {
      const z = new Unzlib((chunk) => { inflated += chunk.length; if (inflated > cap) throw new Refuse('too_large'); chunks.push(chunk); });
      z.push(raw, true);
    } catch (e) { if (e instanceof Refuse) throw e; ok = false; } // not a Flate stream: the raw text above is what there is to scan
    if (ok && chunks.length > 0) { const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; } texts.push(latin1(all)); }
    re.lastIndex = end + 9;
  }
  texts.push(text.slice(last));
  return texts;
}
/** Before the source is parsed: the object streams (/ObjStm) are inflated within the budget, so one that inflates without end is refused instead of loaded (a bomb in the parser itself). */
function objectStreamBudget(bytes: Uint8Array, cap: number, tick: () => void): void {
  const text = latin1(bytes); let inflated = 0;
  const re = /(?<!end)stream\r?\n/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    tick();
    const start = m.index + m[0].length; const end = text.indexOf('endstream', start);
    if (end < 0) break;
    re.lastIndex = end + 9;
    if (!/\/ObjStm/.test(decodeNames(text.slice(Math.max(0, m.index - 400), m.index)))) continue;
    try { const z = new Unzlib((chunk) => { inflated += chunk.length; if (inflated > cap) throw new Refuse('too_large'); }); z.push(bytes.subarray(start, end), true); } catch (e) { if (e instanceof Refuse) throw e; }
  }
}
const hasForbiddenName = (texts: string[]): boolean => texts.some((t) => NAME_RE.test(decodeNames(t)));

/** Every object of a document, reached from the root only (the swept set), as a visitor over the parsed graph. */
function walk(doc: PDFDocument, fromRoot: boolean, visit: (o: PDFObject) => void): Set<string> {
  const ctx = doc.context; const seen = new Set<string>(); const stack: PDFObject[] = [];
  if (fromRoot) { const root = ctx.trailerInfo.Root; if (root) stack.push(root); } else for (const [ref] of ctx.enumerateIndirectObjects()) stack.push(ref);
  while (stack.length > 0) {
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
  try {
    tick();
    if (!(input instanceof Uint8Array) || input.length === 0) throw new Refuse('unreadable');
    if (input.length > limits.maxInputBytes) throw new Refuse('too_large');
    if (latin1(input.subarray(0, 1024)).indexOf('%PDF-') < 0) throw new Refuse('unreadable');

    objectStreamBudget(input, limits.maxInflatedBytes, tick);
    let src: PDFDocument;
    try { src = await PDFDocument.load(input.slice(), { updateMetadata: false }); } catch (e) { throw new Refuse(e instanceof Error && /encrypt/i.test(e.name + e.message) ? 'encrypted' : 'unreadable'); }
    tick();
    const pageCount = src.getPageCount();
    if (pageCount > limits.maxPages) throw new Refuse('too_many_pages');
    if (src.context.enumerateIndirectObjects().length > limits.maxObjects) throw new Refuse('too_many_objects');
    const keep = opts.keepPages ?? Array.from({ length: pageCount }, (_, i) => i + 1);
    if (keep.length === 0 || keep.some((p, i) => !Number.isInteger(p) || p < 1 || p > pageCount || (i > 0 && p <= keep[i - 1]!))) throw new Refuse('bad_pages');

    // the engine's own view of the source: the text that every kept page must still have
    let before: Inspected;
    try { before = await opts.inspect(input.slice()); } catch { throw new Refuse('unreadable'); }
    tick();

    // an inherited attribute becomes the page's own before the copy, so a page keeps its fonts, its size and its rotation
    const srcPages = src.getPages();
    for (const i of keep.map((p) => p - 1)) {
      const node = srcPages[i]!.node;
      for (const k of INHERITED) { const name = PDFName.of(k); if (node.get(name) === undefined) { const v = node.getInheritableAttribute(name); if (v !== undefined) node.set(name, v); } }
    }
    const out = await PDFDocument.create({ updateMetadata: false });
    const copies = await out.copyPages(src, keep.map((p) => p - 1));
    for (const page of copies) {
      for (const key of [...page.node.keys()]) if (!PAGE_KEYS.has(key.decodeText())) page.node.delete(key);
      out.addPage(page);
    }
    tick();
    // drop the action and metadata keys from every object that stays, then sweep what is not reachable
    const reached = walk(out, true, (o) => {
      const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
      if (d) for (const key of [...d.keys()]) if (STRIP_KEYS.has(key.decodeText())) d.delete(key);
    });
    for (const [ref] of out.context.enumerateIndirectObjects()) if (!reached.has(ref.tag)) out.context.delete(ref);
    tick();
    const bytes = await out.save({ useObjectStreams: false });
    tick();

    // verification, three independent checks (ADR-010 step 6): the parsed graph, the raw and inflated bytes, and the engine's own view
    const texts = scanText(bytes, limits.maxInflatedBytes, tick);
    let bad = hasForbiddenName(texts);
    if (!bad) {
      const check = await PDFDocument.load(bytes.slice(), { updateMetadata: false });
      walk(check, false, (o) => {
        if (o instanceof PDFName) { if (FORBIDDEN_SET.has(o.decodeText())) bad = true; return; }
        const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
        if (d) for (const key of d.keys()) if (FORBIDDEN_SET.has(key.decodeText())) bad = true;
      });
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
