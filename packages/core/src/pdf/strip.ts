// S5-A3 (STORY-006 AC8 and AC9, STORY-007, STORY-001 AC10), ADR-010 D1 "the SR-40 algorithm": a PDF in, a PDF with no active content out, or a refusal. Bytes in and bytes out, no I/O, never throws.
// Steps: refuse encrypted files; copy only the kept pages into a new document (a new catalog, so the old one's actions, names, forms, outlines and XMP are gone); rebuild each page from an
// allow-list of keys; drop /Metadata and the other action keys from every object that is left; sweep every object that is no longer reachable; save in full; then verify, with three
// independent checks, that nothing is left. A kept stream that happens to hold a forbidden name fails closed. Nothing in a result carries text of the file.
// Before the save, the pictures of the kept pages lose their EXIF, XMP, IPTC and comments (pictures.ts), also those drawn inside the content (inline-pictures.ts), with their pixels as they were.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFObjectCopier, PDFPage, PDFRef, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { INFLATE_STEP, deflate, packingOf, predicted, setPacking, unpack } from './filters.ts';
import { cleanInlinePictures, inlineDetails } from './inline-pictures.ts';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';
import { latin1, latin1Sync, makePace, type Pace, type StripPace } from './pace.ts';
import { cleanPicture, hasDetailSegment, hasDetailWords, join } from './pictures.ts';

/** What the engine (PDF.js on the web) says about a file, supplied by the app: the strip function asks it about the source and about the exact bytes it returns. */
export interface Inspected { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
export type Inspect = (bytes: Uint8Array) => Promise<Inspected>;
export type { Limits, StripPace };
export { DEFAULT_LIMITS };
export type StripReason = 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages';
export type StripResult = { ok: true; bytes: Uint8Array; pageCount: number; keptPages: number[] } | { ok: false; reason: StripReason };
export interface StripOptions { inspect: Inspect; keepPages?: number[]; limits?: Partial<Limits>; signal?: AbortSignal; pace?: StripPace }

/** Names that must not be in an output (ADR-010 step 6b), and the page and catalog keys the allow-list drops. A key or a name value in either list is a failure. */
const FORBIDDEN = ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'EmbeddedFiles', 'FileAttachment', 'Filespec', 'AA', 'RichMedia', 'SubmitForm', 'ImportData', 'GoToR', 'Metadata',
  'Annots', 'PieceInfo', 'Thumb', 'StructParents', 'AcroForm', 'Outlines', 'Names', 'StructTreeRoot', 'URI', 'EF', 'Dests', 'OCProperties', 'Perms', 'Collection'] as const;
const FORBIDDEN_SET = new Set<string>(FORBIDDEN);
/** Keys removed from every object that stays: the places a script, an action or XMP can hang. */
const STRIP_KEYS = new Set<string>(['Metadata', 'PieceInfo', 'AA', 'OpenAction', 'JS', 'JavaScript', 'EF', 'RichMedia', 'Thumb', 'StructParents', 'Annots']);
const PAGE_KEYS = new Set<string>(['Type', 'Parent', 'MediaBox', 'CropBox', 'Rotate', 'UserUnit', 'Resources', 'Contents']);
/** The keys a picture needs to be shown (ISO 32000-2 table 87, with the short names some viewers read). Others go: /OPI names files of the print shop, /PtData and /Measure a place on a map, and a program can add its own. */
const PICTURE_KEYS = new Set<string>(['Type', 'Subtype', 'Name', 'Width', 'W', 'Height', 'H', 'ColorSpace', 'CS', 'BitsPerComponent', 'BPC', 'Intent', 'ImageMask', 'IM', 'Mask', 'SMask', 'SMaskInData', 'Matte', 'Decode', 'D',
  'Interpolate', 'I', 'Alternates', 'OC', 'Length', 'Filter', 'F', 'DecodeParms', 'DP']);
const INHERITED = ['MediaBox', 'CropBox', 'Rotate', 'Resources'] as const;

class Refuse extends Error {
  reason: StripReason;
  constructor(reason: StripReason) { super(reason); this.reason = reason; }
}

const WINDOW = 1048576; // characters scanned for names per call
const OVERLAP = 64; // longer than any forbidden name written with #xx escapes (13 letters of 3 characters) plus the look-ahead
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

/** Is a forbidden name, or a picture's EXIF, XMP or IPTC block, in the file outside its streams, in each stream as it is, or in each stream inflated (one budget for everything inflated; over it is a refusal)? Nothing is kept: each piece is scanned when it is met. */
async function scanFile(bytes: Uint8Array, cap: number, tick: () => void, pace: Pace): Promise<boolean> {
  const text = await latin1(bytes, pace); let last = 0; let inflated = 0; let found = false;
  await eachStream(text, pace, tick, async (_at, start, end) => {
    found = (await hasName(text.slice(last, start), pace)) || found; last = end;
    const own = text.slice(start, end);
    found = (await hasName(own, pace)) || hasDetailSegment(own) || found;
    const chunks: Uint8Array[] = [];
    const ok = await inflate(bytes.subarray(start, end), (chunk) => { inflated += chunk.length; if (inflated > cap) throw new Refuse('too_large'); chunks.push(chunk); }, pace);
    if (ok && chunks.length > 0) {
      const open = await latin1(join(chunks), pace);
      found = (await hasName(open, pace)) || hasDetailSegment(open) || found;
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

// ---------- the pictures
type Charge = (n: number) => void;
const refuse = (): never => { throw new Refuse('verification_failed'); };
const isNamed = (o: PDFObject | undefined, name: string): boolean => o instanceof PDFName && o.decodeText() === name;
/** Adds what draws: a form, a tiling pattern, and the glyphs of a font that is made of drawings. The content of the pages is added by `contentOfPages`. */
function collectContent(o: PDFObject, to: Set<PDFStream>): void {
  const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null; if (!d) return;
  const pattern = d.lookup(PDFName.of('PatternType'));
  if (o instanceof PDFStream) { if (isNamed(d.lookup(PDFName.of('Subtype')), 'Form') || (pattern instanceof PDFNumber && pattern.asNumber() === 1)) to.add(o); return; }
  const glyphs = isNamed(d.lookup(PDFName.of('Subtype')), 'Type3') ? d.lookup(PDFName.of('CharProcs')) : undefined;
  if (glyphs instanceof PDFDict) for (const k of glyphs.keys()) { const g = glyphs.lookup(k); if (g instanceof PDFStream) to.add(g); }
}
/** The content of each page, in the pieces it is stored in. */
const contentOfPages = (doc: PDFDocument): PDFStream[][] => doc.getPages().map(({ node }) => {
  const c = node.lookup(PDFName.of('Contents'));
  return (c instanceof PDFArray ? Array.from({ length: c.size() }, (_, i) => c.lookup(i)) : [c]).filter((x) => x instanceof PDFStream);
});

/**
 * Takes the hidden details out of a stream that is a JPEG or a JPEG 2000 picture, alone or packed in other filters, and out of the pictures that a content stream draws itself. A stream with nothing to take out is not
 * touched; a picture that was packed is written unpacked. A picture that cannot be read stays as it is when nothing in it looks like such details, and is a refusal when something does, or when it cannot even be
 * unpacked to look.
 */
async function cleanStream(stream: PDFStream, isContent: boolean, charge: Charge, pace: Pace): Promise<void> {
  const { dict } = stream; const p = packingOf(dict);
  if (!p) return refuse();
  if (!p.picture && !isContent) return;
  const open = await unpack(p.packed, p.parms, stream.getContents(), charge, pace);
  if (!p.picture) {
    // content that cannot be unpacked draws nothing; a picture in content with a fault in its packing is left for the check of the output
    const clean = open && !open.damaged ? await cleanInlinePictures(open.bytes, charge, pace, refuse) : null;
    if (!clean) return;
    const packed = p.packed.length > 0;
    stream.updateContents(packed ? await deflate(clean, pace) : clean); // the save writes the new /Length
    if (packed) setPacking(dict, 'FlateDecode');
    return;
  }
  if (!open) return refuse();
  const clean = await cleanPicture(p.picture, open.bytes, pace);
  if (clean === 'crowded' || (clean === 'unclear' && hasDetailWords(await latin1(open.bytes, pace)))) return refuse();
  if (!(clean instanceof Uint8Array)) return;
  if (open.damaged) return refuse(); // what follows the fault is not known here, so it cannot be written back
  stream.updateContents(clean);
  if (p.packed.length > 0) setPacking(dict, p.picture === 'jpeg' ? 'DCTDecode' : 'JPXDecode', p.parms[p.packed.length]);
}
/** The check of the output: no picture with hidden details in any content, in the pieces it is stored in put together as a viewer does, and none in a stream that is packed in more than Flate (scanFile sees the others). */
async function picturesLeft(doc: PDFDocument, content: Set<PDFStream>, charge: Charge, pace: Pace): Promise<boolean> {
  const pages = contentOfPages(doc); const seen = new Set(pages.flat());
  for (const pieces of [...pages, ...[...content].filter((s) => !seen.has(s)).map((s) => [s])]) {
    const all: Uint8Array[] = [];
    for (const s of pieces) { const p = packingOf(s.dict); if (!p || p.picture || p.parms.some(predicted)) return true; const open = await unpack(p.packed, p.parms, s.getContents(), charge, pace); if (open) all.push(open.bytes); }
    if (await inlineDetails(join(all), charge, pace)) return true;
  }
  for (const [, s] of doc.context.enumerateIndirectObjects()) {
    if (!(s instanceof PDFStream)) continue;
    const p = packingOf(s.dict); if (!p) return true;
    if (p.packed.length === 0 || p.packed.join() === 'FlateDecode') continue;
    const open = await unpack(p.packed, p.parms, s.getContents(), charge, pace);
    if (open && hasDetailSegment(await latin1(open.bytes, pace))) return true;
  }
  return false;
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
    const content = new Set(contentOfPages(out).flat());
    const reached = await walk(out, true, (o) => {
      const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
      if (d) for (const key of [...d.keys()]) if (STRIP_KEYS.has(key.decodeText())) d.delete(key);
      if (o instanceof PDFStream) {
        if (isNamed(o.dict.lookup(PDFName.of('Subtype')), 'Image')) { for (const key of [...o.dict.keys()]) if (!PICTURE_KEYS.has(key.decodeText())) o.dict.delete(key); } else o.dict.delete(PDFName.of('OPI'));
      }
      collectContent(o, content);
    }, pace);
    let swept = 0;
    for (const [ref] of out.context.enumerateIndirectObjects()) { if (!reached.has(ref.tag)) out.context.delete(ref); if ((++swept & 255) === 0) await pace(); }
    const budget = (): Charge => { let spent = 0; return (n) => { spent += n; if (spent > limits.maxInflatedBytes) throw new Refuse('too_large'); }; };
    const charge = budget();
    for (const [, o] of out.context.enumerateIndirectObjects()) if (o instanceof PDFStream) { await cleanStream(o, content.has(o), charge, pace); await pace(); }
    tick();
    const bytes = await out.save({ useObjectStreams: false });
    tick();

    // verification, three independent checks (ADR-010 step 6): the parsed graph, the raw and inflated bytes, and the engine's own view
    let bad = await scanFile(bytes, limits.maxInflatedBytes, tick, pace);
    if (!bad) {
      const check = await PDFDocument.load(bytes, { updateMetadata: false }); const drawn = new Set<PDFStream>();
      await walk(check, false, (o) => {
        collectContent(o, drawn);
        if (o instanceof PDFName) { if (FORBIDDEN_SET.has(o.decodeText())) bad = true; return; }
        const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
        if (d) for (const key of d.keys()) if (FORBIDDEN_SET.has(key.decodeText())) bad = true;
      }, pace);
      bad = bad || await picturesLeft(check, drawn, budget(), pace);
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
