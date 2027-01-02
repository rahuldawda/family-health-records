// S5-A3 (STORY-006 AC8 and AC9, STORY-007, STORY-001 AC10), ADR-010 D1 "the SR-40 algorithm": a PDF in, a PDF with no active content out, or a refusal. Bytes in and bytes out, no I/O, never throws.
// Steps: refuse encrypted files; copy only the kept pages into a new document (a new catalog, so the old one's actions, names, forms, outlines and XMP are gone); rebuild each page from an
// allow-list of keys; drop /Metadata and the other action keys from every object that is left; sweep every object that is no longer reachable; save in full; then verify, with three
// independent checks, that nothing is left (names.ts says where a name counts). Nothing in a result carries text of the file.
// Before the save, the pictures of the kept pages lose their EXIF, XMP, IPTC and comments (pictures.ts), also those drawn inside the content (inline-pictures.ts), with their pixels as they were.
import { PDFArray, PDFDict, PDFDocument, PDFInvalidObject, PDFName, PDFNumber, PDFObjectCopier, PDFPage, PDFRawStream, PDFRef, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { INFLATE_STEP, deflate, packingOf, predicted, setPacking, unpack } from './filters.ts';
import { cleanInlinePictures, inlineDetails } from './inline-pictures.ts';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';
import { FORBIDDEN_SET, activeInContent, activeInData, activeInObjects, activeInStoredContent, activeInUnknown, activeInUnpacked, objectMarks, pixelsFit } from './names.ts';
import { latin1, latin1Sync, makePace, type Pace, type StripPace } from './pace.ts';
import { cleanPicture, hasDetailSegment, hasDetailWords, isJp2, isJpxCodestream, join } from './pictures.ts';

/** What the engine (PDF.js on the web) says about a file, supplied by the app: the strip function asks it about the source and about the exact bytes it returns. */
export interface Inspected { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
export type Inspect = (bytes: Uint8Array) => Promise<Inspected>;
export type { Limits, StripPace };
export { DEFAULT_LIMITS };
export type StripReason = 'encrypted' | 'unreadable' | 'too_many_pages' | 'too_many_objects' | 'too_large' | 'timeout' | 'verification_failed' | 'bad_pages';
export type StripResult = { ok: true; bytes: Uint8Array; pageCount: number; keptPages: number[] } | { ok: false; reason: StripReason };
export interface StripOptions { inspect: Inspect; keepPages?: number[]; limits?: Partial<Limits>; signal?: AbortSignal; pace?: StripPace }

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

/** `/Obj#53tm` is the name `/ObjStm`: names are read the way a PDF reader reads them. */
const decodeNames = (s: string): string => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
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

/** STORY-126: has this piece of the file been seen before, byte for byte? Many reports hold the same letterhead once a page, and opening each copy counted against the budget, so such a file was refused. Of each length the
 *  first few are remembered, so a file of near-copies costs no more than a few looks at each. */
export function repeats(bytes: Uint8Array, pace: Pace): (start: number, end: number) => Promise<boolean> {
  const seen = new Map<number, number[]>();
  return async (start, end) => {
    const n = end - start; const starts = seen.get(n) ?? []; if (starts.length === 0) seen.set(n, starts);
    for (const from of starts) { let i = 0; while (i < n && bytes[from + i] === bytes[start + i]) { i++; if ((i & 0x3ffff) === 0) await pace(); } if (i === n) return true; }
    if (starts.length < 4) starts.push(start);
    return false;
  };
}
/** How the data of a stream is searched. The answer comes from the parsed object, and only when that is a stream with exactly this data: bytes that the parser and this search do not agree on are `unknown`. */
type DataKind = 'content' | 'data' | 'unknown';
function kindOf(doc: PDFDocument, before: string, size: number, content: Set<PDFStream>): DataKind {
  const at = before.lastIndexOf('obj'); const id = /(\d+) (\d+) $/.exec(before.slice(Math.max(0, at - 24), at)); const s = id ? doc.context.lookup(PDFRef.of(Number(id[1]), Number(id[2]))) : undefined;
  if (!(s instanceof PDFRawStream) || s.getContentsSize() !== size) return 'unknown';
  if (content.has(s)) return 'content';
  if (!isNamed(s.dict.lookup(PDFName.of('Subtype')), 'Image')) return 'data';
  // a picture that is not packed can be looked at: is it one?
  const p = packingOf(s.dict); const b = s.getContents();
  if (!p) return 'unknown';
  if (p.packed.length > 0) return 'data';
  return (p.picture === null ? pixelsFit(s.dict, size) : p.picture === 'jpx' ? isJp2(b) || isJpxCodestream(b) : latin1Sync(b.subarray(0, 1024)).includes('\xff\xd8\xff')) ? 'data' : 'unknown';
}
/** Is a forbidden name, or a picture's EXIF, XMP or IPTC block, in the file outside its streams, in each stream as it is, or in each stream inflated (one budget for everything inflated; over it is a refusal)? Nothing is
 *  kept: each piece is searched when it is met, in the way that its kind asks for (names.ts). Content is opened and read by `contentLeft`. `objects`: how many objects were written. Outside the streams there is one `n g obj` for
 *  each, one header, one `trailer` and one `startxref`; anything else there is a file inside the file. */
async function scanFile(bytes: Uint8Array, doc: PDFDocument, objects: number, content: Set<PDFStream>, cap: number, tick: () => void, pace: Pace): Promise<boolean> {
  const opened = repeats(bytes, pace); const text = await latin1(bytes, pace); let last = 0; let inflated = 0; let found = false; let marks = 0; const written = objects + 3;
  await eachStream(text, pace, tick, async (_at, start, end) => {
    const before = text.slice(last, start); last = end;
    const own = text.slice(start, end); const kind = kindOf(doc, before, end - start - 1, content); // the writer puts one line end after the data
    marks += await objectMarks(before, pace, written);
    found = (await activeInObjects(before, pace)) || (await (kind === 'content' ? activeInStoredContent : kind === 'data' ? activeInData : activeInUnknown)(own, pace)) || hasDetailSegment(own) || found;
    if (kind === 'content') return; // `contentLeft` opens it, with every filter it has
    if (await opened(start, end)) return; // the very same bytes were opened before: the answer is the same
    const chunks: Uint8Array[] = [];
    const ok = await inflate(bytes.subarray(start, end), (chunk) => { inflated += chunk.length; if (inflated > cap) throw new Refuse('too_large'); chunks.push(chunk); }, pace);
    if (ok && chunks.length > 0) {
      const open = await latin1(join(chunks), pace);
      found = (await activeInUnpacked(open, pace)) || hasDetailSegment(open) || found;
    }
  });
  marks += await objectMarks(text.slice(last), pace, written);
  return (await activeInObjects(text.slice(last), pace)) || marks !== written || found;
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
  const open = await unpack(p.packed, p.parms, stream.getContents(), charge, pace, true);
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
/** The check of the output: no forbidden name and no picture with hidden details in any content, in the pieces it is stored in put together as a viewer does, and none in a stream that is packed in more than Flate (scanFile sees the others). */
async function contentLeft(doc: PDFDocument, content: Set<PDFStream>, charge: Charge, pace: Pace): Promise<boolean> {
  const pages = contentOfPages(doc); const seen = new Set(pages.flat());
  for (const pieces of [...pages, ...[...content].filter((s) => !seen.has(s)).map((s) => [s])]) {
    const all: Uint8Array[] = [];
    for (const s of pieces) { const p = packingOf(s.dict); if (!p || p.picture || p.parms.some(predicted)) return true; const open = await unpack(p.packed, p.parms, s.getContents(), charge, pace, true); if (open) all.push(open.bytes); else if (await activeInData(await latin1(s.getContents(), pace), pace)) return true; }
    const whole = join(all); const text = await latin1(whole, pace);
    if (await activeInContent(whole, text, pace) || await inlineDetails(whole, charge, pace, text)) return true;
  }
  for (const [, s] of doc.context.enumerateIndirectObjects()) {
    if (!(s instanceof PDFStream) || content.has(s) || seen.has(s)) continue; // content was opened above
    const p = packingOf(s.dict); if (!p) return true;
    if (p.packed.length === 0 || p.packed.join() === 'FlateDecode') continue;
    const open = await unpack(p.packed, p.parms, s.getContents(), charge, pace, true);
    if (!open) continue;
    const text = await latin1(open.bytes, pace);
    if (hasDetailSegment(text) || await activeInUnpacked(text, pace)) return true;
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

const budgetOf = (limits: Limits): Charge => { let spent = 0; return (n) => { spent += n; if (spent > limits.maxInflatedBytes) throw new Refuse('too_large'); }; };
/** The first two checks of a written file (ADR-010 step 6): is anything active, or a hidden detail of a picture, left in the parsed graph, in the bytes or in an unpacked stream? `objects`: how many objects were written.
 *  Also asked by shrink.ts about the file it writes (STORY-126). Throws when the time or the budget is over. */
export async function activeLeft(bytes: Uint8Array, objects: number, limits: Limits, tick: () => void, pace: Pace): Promise<boolean> {
  let bad = false; const check = await PDFDocument.load(bytes, { updateMetadata: false }); const drawn = new Set<PDFStream>();
  await walk(check, false, (o) => {
    collectContent(o, drawn); if (o instanceof PDFInvalidObject) bad = true;
    if (o instanceof PDFName) { if (FORBIDDEN_SET.has(o.decodeText())) bad = true; return; }
    const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
    if (d) for (const key of d.keys()) if (FORBIDDEN_SET.has(key.decodeText())) bad = true;
  }, pace);
  return bad || await scanFile(bytes, check, objects, new Set([...drawn, ...contentOfPages(check).flat()]), limits.maxInflatedBytes, tick, pace) || await contentLeft(check, drawn, budgetOf(limits), pace);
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
      if (o instanceof PDFInvalidObject) refuse(); // the library could not read this object and would write its bytes as they are, unseen: nobody knows what a reader makes of them
      const d = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
      if (d) for (const key of [...d.keys()]) if (STRIP_KEYS.has(key.decodeText())) d.delete(key);
      if (o instanceof PDFStream) {
        if (isNamed(o.dict.lookup(PDFName.of('Subtype')), 'Image')) { for (const key of [...o.dict.keys()]) if (!PICTURE_KEYS.has(key.decodeText())) o.dict.delete(key); } else o.dict.delete(PDFName.of('OPI'));
      }
      collectContent(o, content);
    }, pace);
    let swept = 0;
    for (const [ref] of out.context.enumerateIndirectObjects()) { if (!reached.has(ref.tag)) out.context.delete(ref); if ((++swept & 255) === 0) await pace(); }
    const charge = budgetOf(limits);
    for (const [, o] of out.context.enumerateIndirectObjects()) if (o instanceof PDFStream) { await cleanStream(o, content.has(o), charge, pace); await pace(); }
    tick();
    const bytes = await out.save({ useObjectStreams: false });
    tick();

    // verification, three independent checks (ADR-010 step 6): the parsed graph, the raw and inflated bytes, and the engine's own view
    if (await activeLeft(bytes, out.context.enumerateIndirectObjects().length, limits, tick, pace)) throw new Refuse('verification_failed');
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
