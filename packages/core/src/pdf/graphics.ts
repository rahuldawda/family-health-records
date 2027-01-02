// S5-A7 (STORY-007, STORY-006): the share of each page that is drawn shapes, measured in plain JavaScript from the PDF's own content streams, so the phone gives the page classifier the same evidence as the web.
// The web measures it from the PDF.js operator list (apps/web/src/engines/inspector.worker.ts): the box of every painted path (the `constructPath` operations, `minMax`, in the page's or the form's own
// user space, the current matrix is not applied), a box at least 20 pt wide AND 20 pt high adds width times height, the sum divided by the area of the scale-1 viewport and capped at 1. This module repeats that
// definition: the same operators that end a path, the same box arithmetic (the box is a Float32Array, curves are bounded exactly, as PDF.js does), Form XObjects read where they are drawn, and the same
// viewport (the crop box inside the media box, the user unit, the page turn). Annotations are not read (the strip has taken them off every file this is given). Bytes in, numbers out, no I/O, never throws.
// Nothing of the file's content is kept or reported: a result is numbers and a reason code.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { inlineImageEnd, isDelim, isSpace, skipObject } from './lex.ts';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';
import { makePace, type Pace, type StripPace } from './pace.ts';
import type { PageImage } from '../extraction/parse.ts';

export type GraphicsReason = 'unreadable' | 'encrypted' | 'too_large' | 'too_many_pages' | 'timeout';
/** One entry per page, in page order. `null` is "not measured" (the page's content uses a filter this module does not read, or its content is damaged): the classifier then treats the area as unknown (no "nothing is drawn" signal), as the phone did before this module. */
export type GraphicsResult = { ok: true; fractions: (number | null)[] } | { ok: false; reason: GraphicsReason };
export interface GraphicsOptions { limits?: Partial<Limits>; signal?: AbortSignal; pace?: StripPace; /** STORY-126: filled with one entry a page. */ drawings?: PageDrawings[] }
/** STORY-126: how large each object that a page draws with `Do` (by the tag of its object) is drawn at most, in points. `known`: everything that the page draws was read and understood. `size`: the area of the page. */
export interface PageDrawings { drawn: Map<string, { w: number; h: number }>; known: boolean; unit: number; size: number }

/** A shape counts only when both its sides are at least this long, in points (hairline rules and tick marks are not graphics): the same number as the web adapter's. */
const MIN_SIDE = 20;
const MAX_DEPTH = 12; // nested Form XObjects
const TOKENS_PER_STEP = 2048; // tokens read between two looks at the clock
const INFLATE_STEP = 262144; // compressed bytes fed to the inflater per call
const FORM_CACHE_BYTES = 8 * 1024 * 1024; // decoded forms kept for the next page that draws them
// The work one page may cost (a small hostile file can ask for millions of images through nested forms). Over any of these the page is not told: unknown, never guessed.
const MAX_PAGE_IMAGES = 200;
const MAX_PAGE_TOKENS = 2_000_000;
const MAX_OPERANDS = 100;
const MAX_SAVED_STATES = 1000;
const MAX_PAGE_FORM_BYTES = 100 * 1024 * 1024;
/** Every operator of a PDF content stream (ISO 32000-1, table A.1). Anything else means the reader has lost its place, or the page uses what this module does not know. */
const OPERATORS = new Set('b B b* B* BDC BI BMC BT BX c cm CS cs d d0 d1 Do DP EI EMC ET EX f F f* G g gs h i ID j J K k l m M MP n q Q re RG rg ri s S SC sc SCN scn sh T* Tc Td TD Tf Tj TJ TL Tm Tr Ts Tw Tz v w W W* y \' "'.split(' '));
/** Words that are values, not operators. */
const KEYWORDS = new Set(['true', 'false', 'null']);

/** The page asks for more work than is allowed: it is not measured and not told. */
class PageTooBig extends Error {}

class Stop extends Error {
  reason: GraphicsReason;
  constructor(reason: GraphicsReason) { super(reason); this.reason = reason; }
}

const isDigit = (c: number): boolean => c >= 0x30 && c <= 0x39;

/** The box arithmetic of PDF.js's `Util` (pdf.worker.mjs, `bezierBoundingBox` and its helpers), with the same constants, so a curve is bounded by its true extremes and not by its control points. */
function curveExtremum(x0: number, x1: number, x2: number, x3: number, y0: number, y1: number, y2: number, y3: number, t: number, mm: Float32Array): void {
  if (t <= 0 || t >= 1) return;
  const mt = 1 - t; const tt = t * t; const ttt = tt * t;
  const x = mt * (mt * (mt * x0 + 3 * t * x1) + 3 * tt * x2) + ttt * x3;
  const y = mt * (mt * (mt * y0 + 3 * t * y1) + 3 * tt * y2) + ttt * y3;
  mm[0] = Math.min(mm[0]!, x); mm[1] = Math.min(mm[1]!, y); mm[2] = Math.max(mm[2]!, x); mm[3] = Math.max(mm[3]!, y);
}
function extremum(x0: number, x1: number, x2: number, x3: number, y0: number, y1: number, y2: number, y3: number, a: number, b: number, c: number, mm: Float32Array): void {
  if (Math.abs(a) < 1e-12) { if (Math.abs(b) >= 1e-12) curveExtremum(x0, x1, x2, x3, y0, y1, y2, y3, -c / b, mm); return; }
  const delta = b ** 2 - 4 * c * a;
  if (delta < 0) return;
  const sq = Math.sqrt(delta); const a2 = 2 * a;
  curveExtremum(x0, x1, x2, x3, y0, y1, y2, y3, (-b + sq) / a2, mm);
  curveExtremum(x0, x1, x2, x3, y0, y1, y2, y3, (-b - sq) / a2, mm);
}
function bezierBox(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, mm: Float32Array): void {
  mm[0] = Math.min(mm[0]!, x0, x3); mm[1] = Math.min(mm[1]!, y0, y3); mm[2] = Math.max(mm[2]!, x0, x3); mm[3] = Math.max(mm[3]!, y0, y3);
  extremum(x0, x1, x2, x3, y0, y1, y2, y3, 3 * (-x0 + 3 * (x1 - x2) + x3), 6 * (x0 - 2 * x1 + x2), 3 * (x1 - x0), mm);
  extremum(x0, x1, x2, x3, y0, y1, y2, y3, 3 * (-y0 + 3 * (y1 - y2) + y3), 6 * (y0 - 2 * y1 + y2), 3 * (y1 - y0), mm);
}

type Arg = number | string | null;
interface Run {
  doc: PDFDocument;
  pace: Pace;
  tick: () => void;
  /** Bytes that may still be decoded (every stream decoded, every time, is charged). */
  left: number;
  area: number;
  tokens: number;
  cache: Map<string, Uint8Array>;
  cached: number;
  /** The boxes (user space: x0, y0, x1, y1) of the images this page paints; only filled for `pageImages`. */
  images: number[][];
  /** STORY-124: for each of them which picture it is (`pictureKey`), or null when that is not known or the page had shown text before it was painted. */
  keys: (string | null)[];
  /** The pictures told apart so far, by the tag of their object; what may still be read of them. */
  known: Map<string, string | null>;
  keyBytes: number;
  /** The page has shown text. */
  shown: boolean;
  /** Something that may paint an image was not read or not understood (another filter, a damaged or too deeply nested form, a tiling pattern, a soft mask, a Type3 font, an operator or operands
   *  that are not of the PDF list, an inline image with no certain end, too much work): the page's images are then unknown. */
  blind: boolean;
  /** Tokens read on the page that is being walked. */
  pageTokens: number;
  /** Bytes of forms walked on the page, each drawing counted. */
  pageWalked: number;
  /** STORY-126: told of every stream that `Do` draws and the matrix it is drawn with. */
  drawn?: ((tag: string, m: Matrix) => void) | undefined;
  /** The page shows text in render mode 3 (or 7, clip only): it is there to be found, not seen, as an OCR layer is. */
  invisibleText: boolean;
}

/** The PDF matrix [a b c d e f]; `times(m, n)` is m applied first, then n. */
type Matrix = readonly [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
/** An image fills the unit square of the current matrix. */
/** Bytes of pictures read in one file to tell them apart (each object once). */
const MAX_KEY_BYTES = 32 * 1024 * 1024;
/** After so many of them the screen gets its turn. */
const KEY_STEP = 256 * 1024;
/** Which picture an image object holds: its size and a hash of its bytes, so that two copies of one picture are one. Null over the budget. */
async function pictureKey(run: Run, tag: string | null, image: PDFStream): Promise<string | null> {
  if (tag === null || run.shown) return null;
  const had = run.known.get(tag);
  if (had !== undefined) return had;
  const bytes = image.getContents();
  run.keyBytes -= bytes.length;
  let key: string | null = null;
  if (run.keyBytes >= 0) {
    let a = 0xdeadbeef; let b = 0x41c6ce57;
    for (let i = 0; i < bytes.length; i++) { if (i > 0 && i % KEY_STEP === 0) await run.pace(); a = Math.imul(a ^ bytes[i]!, 2654435761); b = Math.imul(b ^ bytes[i]!, 1597334677); }
    key = `${bytes.length}:${a >>> 0}:${b >>> 0}`;
  }
  run.known.set(tag, key);
  return key;
}
function paintImage(run: Run, m: Matrix, key: string | null = null): void {
  if (run.images.length >= MAX_PAGE_IMAGES) { run.blind = true; return; }
  const xs = [m[4], m[0] + m[4], m[2] + m[4], m[0] + m[2] + m[4]]; const ys = [m[5], m[1] + m[5], m[3] + m[5], m[1] + m[3] + m[5]];
  run.images.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  run.keys.push(key);
}
const entriesOf = (resources: PDFDict | undefined, kind: string): (PDFObject | undefined)[] => {
  const d = resources?.lookup(PDFName.of(kind));
  return d instanceof PDFDict ? d.keys().map((key) => d.lookup(key)) : [];
};
/** What can paint a picture and is not walked here: a tiling pattern, a soft mask with a group, and a font drawn by content streams (Type3). */
function seesUnwalked(run: Run, resources: PDFDict | undefined): void {
  if (entriesOf(resources, 'Pattern').some((p) => p instanceof PDFStream)) run.blind = true;
  if (entriesOf(resources, 'ExtGState').some((g) => g instanceof PDFDict && (g.lookup(PDFName.of('SMask')) instanceof PDFDict || g.has(PDFName.of('Font'))))) run.blind = true;
  if (entriesOf(resources, 'Font').some((f) => f instanceof PDFDict && f.lookup(PDFName.of('Subtype')) === PDFName.of('Type3'))) run.blind = true;
}

/** How a stream is filtered: none, Flate with no predictor, or something else (not read here). */
function filterOf(dict: PDFDict): 'none' | 'flate' | 'other' {
  let f: PDFObject | undefined = dict.lookup(PDFName.of('Filter'));
  if (f instanceof PDFArray) { if (f.size() === 0) f = undefined; else if (f.size() === 1) f = f.lookup(0); else return 'other'; }
  if (f === undefined) return 'none';
  if (!(f instanceof PDFName)) return 'other';
  const name = f.decodeText();
  if (name !== 'FlateDecode' && name !== 'Fl') return 'other';
  let p: PDFObject | undefined = dict.lookup(PDFName.of('DecodeParms')) ?? dict.lookup(PDFName.of('DP'));
  if (p instanceof PDFArray) p = p.size() === 1 ? p.lookup(0) : undefined;
  if (p instanceof PDFDict) { const pred = p.lookup(PDFName.of('Predictor')); if (pred instanceof PDFNumber && pred.asNumber() > 1) return 'other'; }
  return 'flate';
}

/** The decoded bytes of a content stream, charged to the budget; null when it is not read (another filter, or damaged). */
async function decode(run: Run, stream: PDFStream): Promise<Uint8Array | null> {
  const raw = stream.getContents();
  const kind = filterOf(stream.dict);
  if (kind === 'other') return null;
  const charge = (n: number): void => { run.left -= n; if (run.left < 0) throw new Stop('too_large'); };
  if (kind === 'none') { charge(raw.length); return raw; }
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    const z = new Unzlib((chunk) => { charge(chunk.length); size += chunk.length; chunks.push(chunk); });
    if (raw.length === 0) z.push(raw, true);
    for (let o = 0; o < raw.length; o += INFLATE_STEP) { z.push(raw.subarray(o, Math.min(raw.length, o + INFLATE_STEP)), o + INFLATE_STEP >= raw.length); await run.pace(); }
  } catch (e) { if (e instanceof Stop) throw e; return null; }
  const out = new Uint8Array(size); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** Adds the area of the shapes a content stream paints (and of the forms it draws) to `run.area`. */
async function measure(run: Run, buf: Uint8Array, resources: PDFDict | undefined, depth: number, active: Set<string>, base: Matrix = IDENTITY, baseMode = 0): Promise<void> {
  const n = buf.length; let i = 0;
  let ctm: Matrix = base; let mode = baseMode; const saved: [Matrix, number][] = [];
  seesUnwalked(run, resources);
  let args: Arg[] = [];
  const mm = new Float32Array(4).fill(Infinity, 0, 2).fill(-Infinity, 2, 4);
  const reset = (): void => { mm[0] = Infinity; mm[1] = Infinity; mm[2] = -Infinity; mm[3] = -Infinity; };
  let buffered = false; let cx = 0; let cy = 0; let inInline = false;
  const num = (k: number): number | null => { const v = args[k]; return typeof v === 'number' ? v : null; };
  const point = (x: number, y: number): void => { mm[0] = Math.min(mm[0]!, x); mm[1] = Math.min(mm[1]!, y); mm[2] = Math.max(mm[2]!, x); mm[3] = Math.max(mm[3]!, y); };
  const paint = (closes: boolean): void => {
    if (closes) buffered = true;
    if (buffered) { const w = Math.abs(mm[2]! - mm[0]!); const h = Math.abs(mm[3]! - mm[1]!); if (w >= MIN_SIDE && h >= MIN_SIDE) run.area += w * h; }
    buffered = false; reset();
  };
  while (i < n) {
    if ((++run.tokens % TOKENS_PER_STEP) === 0) await run.pace();
    if (++run.pageTokens > MAX_PAGE_TOKENS) throw new PageTooBig();
    if (args.length > MAX_OPERANDS) { run.blind = true; args = []; }
    const c = buf[i]!;
    if (isSpace(c)) { i++; continue; }
    if (c === 0x25) { while (i < n && buf[i] !== 10 && buf[i] !== 13) i++; continue; }
    if (c === 0x2f) { // a name
      let j = i + 1; while (j < n && !isSpace(buf[j]!) && !isDelim(buf[j]!)) j++;
      let s = ''; for (let k = i + 1; k < j; k++) { const b = buf[k]!; s += String.fromCharCode(b); }
      if (s.includes('#')) s = s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
      args.push(s); i = j; continue;
    }
    if (c === 0x28 || c === 0x3c || c === 0x5b) { i = skipObject(buf, i); args.push(null); if (i < 0) { run.blind = true; break; } continue; }
    if (c === 0x29 || c === 0x3e || c === 0x5d || c === 0x7b || c === 0x7d) { run.blind = true; i++; continue; }
    if (isDigit(c) || c === 0x2b || c === 0x2d || c === 0x2e) { // a number, read the way PDF.js reads it: the longest numeric prefix, then the next token
      let j = i; let sign = 1;
      if (buf[j] === 0x2d) { sign = -1; j++; while (buf[j] === 0x2d) j++; } else if (buf[j] === 0x2b) j++;
      let base = 0; let divide = 1; let seen = false;
      while (j < n && isDigit(buf[j]!)) { base = base * 10 + (buf[j]! - 0x30); j++; seen = true; }
      if (buf[j] === 0x2e) { j++; while (j < n && isDigit(buf[j]!)) { base = base * 10 + (buf[j]! - 0x30); divide *= 10; j++; seen = true; } }
      args.push(seen ? (sign * base) / divide : 0); i = j > i ? j : i + 1; continue;
    }
    let j = i; while (j < n && !isSpace(buf[j]!) && !isDelim(buf[j]!)) j++;
    let op = ''; for (let k = i; k < j; k++) op += String.fromCharCode(buf[k]!);
    i = j;
    if (inInline) {
      if (op === 'ID') {
        if (buf[i] === 13 && buf[i + 1] === 10) i += 2; else if (isSpace(buf[i] ?? 1)) i++;
        const found = inlineImageEnd(buf, i); i = found.end; inInline = false;
        if (!found.sure) run.blind = true;
      }
      args = []; continue;
    }
    if (KEYWORDS.has(op)) { args.push(null); continue; }
    if (!OPERATORS.has(op)) run.blind = true;
    switch (op) {
      // an inline image is a picture, and where its bytes end is a guess that could hide what is painted next: the page is not told
      case 'BI': inInline = true; run.blind = true; paintImage(run, ctm); break;
      case 'q': if (saved.length >= MAX_SAVED_STATES) run.blind = true; else saved.push([ctm, mode]); break;
      case 'Q': { const g = saved.pop(); if (g) [ctm, mode] = g; break; }
      case 'Tr': { const v = num(0); if (args.length !== 1 || v === null) run.blind = true; else mode = v; break; }
      case 'Tj': case 'TJ': case "'": case '"': run.shown = true; if (mode === 3 || mode === 7) run.invisibleText = true; break;
      case 'cm': { const a = [0, 1, 2, 3, 4, 5].map(num); if (args.length === 6 && a.every((v) => v !== null)) ctm = times(a as unknown as Matrix, ctm); else run.blind = true; break; }
      case 'm': case 'l': { const x = num(0); const y = num(1); if (x !== null && y !== null) { cx = x; cy = y; point(x, y); buffered = true; } break; }
      case 're': {
        const x = num(0); const y = num(1); const w = num(2); const h = num(3);
        if (x !== null && y !== null && w !== null && h !== null) { cx = x; cy = y; const xw = x + w; const yh = y + h; mm[0] = Math.min(mm[0]!, x, xw); mm[1] = Math.min(mm[1]!, y, yh); mm[2] = Math.max(mm[2]!, x, xw); mm[3] = Math.max(mm[3]!, y, yh); buffered = true; }
        break;
      }
      case 'c': {
        const a = [0, 1, 2, 3, 4, 5].map(num);
        if (a.every((v) => v !== null)) { const [x1, y1, x2, y2, x, y] = a as number[]; bezierBox(cx, cy, x1!, y1!, x2!, y2!, x!, y!, mm); cx = x!; cy = y!; buffered = true; }
        break;
      }
      case 'v': {
        const a = [0, 1, 2, 3].map(num);
        if (a.every((v) => v !== null)) { const [x1, y1, x, y] = a as number[]; bezierBox(cx, cy, cx, cy, x1!, y1!, x!, y!, mm); cx = x!; cy = y!; buffered = true; }
        break;
      }
      case 'y': {
        const a = [0, 1, 2, 3].map(num);
        if (a.every((v) => v !== null)) { const [x1, y1, x, y] = a as number[]; bezierBox(cx, cy, x1!, y1!, x!, y!, x!, y!, mm); cx = x!; cy = y!; buffered = true; }
        break;
      }
      case 'h': buffered = true; break;
      case 'S': case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'n': paint(false); break;
      case 's': case 'b': case 'b*': paint(true); break; // these close the path first, so even an empty path has something in it
      case 'Do': {
        const name = args[0];
        if (args.length !== 1 || typeof name !== 'string') { run.blind = true; break; }
        if (depth >= MAX_DEPTH) { run.blind = true; break; }
        const xoo = resources?.lookup(PDFName.of('XObject')); const xo = xoo instanceof PDFDict ? xoo : undefined;
        const ref = xo?.get(PDFName.of(name));
        const obj = xo?.lookup(PDFName.of(name));
        if (!(obj instanceof PDFStream)) { run.blind = true; break; }
        if (run.drawn && ref !== undefined && 'tag' in ref) run.drawn(String((ref as { tag: string }).tag), ctm);
        const sub = obj.dict.lookup(PDFName.of('Subtype'));
        if (sub instanceof PDFName && sub.decodeText() === 'Image') { paintImage(run, ctm, await pictureKey(run, ref !== undefined && 'tag' in ref ? String((ref as { tag: string }).tag) : null, obj)); break; }
        if (!(sub instanceof PDFName) || sub.decodeText() !== 'Form') { run.blind = true; break; }
        const tag = ref !== undefined && 'tag' in ref ? String((ref as { tag: string }).tag) : null;
        if (tag !== null && active.has(tag)) break; // a form that draws itself
        let bytes = tag !== null ? run.cache.get(tag) : undefined;
        if (bytes === undefined) {
          const got = await decode(run, obj);
          if (got === null) { run.blind = true; break; }
          bytes = got;
          if (tag !== null && run.cached + got.length <= FORM_CACHE_BYTES) { run.cache.set(tag, got); run.cached += got.length; }
        }
        // every drawing of a form is work, also from the cache (the byte budget counts a form once)
        run.pageWalked += bytes.length; if (run.pageWalked > MAX_PAGE_FORM_BYTES) throw new PageTooBig();
        if (tag !== null) active.add(tag);
        const fr = obj.dict.lookup(PDFName.of('Resources'));
        const mo = obj.dict.lookup(PDFName.of('Matrix'));
        const fm = mo instanceof PDFArray && mo.size() === 6 ? [0, 1, 2, 3, 4, 5].map((k) => numberOf(mo.lookup(k))) : null;
        await measure(run, bytes, fr instanceof PDFDict ? fr : resources, depth + 1, active, fm !== null && fm.every((v) => v !== null) ? times(fm as unknown as Matrix, ctm) : ctm, mode);
        if (tag !== null) active.delete(tag);
        break;
      }
      default: break;
    }
    args = [];
    run.tick();
  }
  if (inInline) run.blind = true;
}

const numberOf = (o: PDFObject | undefined): number | null => (o instanceof PDFNumber ? o.asNumber() : null);
function boxOf(doc: PDFDocument, v: PDFObject | undefined): number[] | null {
  const a = v === undefined ? undefined : doc.context.lookup(v);
  if (!(a instanceof PDFArray) || a.size() < 4) return null;
  const r = [0, 1, 2, 3].map((k) => numberOf(a.lookup(k)));
  if (r.some((x) => x === null)) return null;
  const [x0, y0, x1, y1] = r as number[];
  return [Math.min(x0!, x1!), Math.min(y0!, y1!), Math.max(x0!, x1!), Math.max(y0!, y1!)];
}
/** The size of the page at scale 1, as PDF.js's `getViewport` gives it: the crop box inside the media box (the media box when they do not overlap), times the user unit, with width and height swapped by a quarter turn. */
interface Viewport { width: number; height: number; view: number[]; unit: number; rot: number }
function viewportOf(doc: PDFDocument, node: { getInheritableAttribute(n: PDFName): PDFObject | undefined; lookup?: unknown }): Viewport {
  const at = (k: string): PDFObject | undefined => node.getInheritableAttribute(PDFName.of(k));
  const sane = (b: number[] | null): number[] | null => (b !== null && b[2]! - b[0]! > 0 && b[3]! - b[1]! > 0 ? b : null);
  const media = sane(boxOf(doc, at('MediaBox'))) ?? [0, 0, 612, 792];
  const crop = sane(boxOf(doc, at('CropBox')));
  let view = media;
  if (crop !== null && !(crop[0] === media[0] && crop[1] === media[1] && crop[2] === media[2] && crop[3] === media[3])) {
    const x0 = Math.max(crop[0]!, media[0]!); const x1 = Math.min(crop[2]!, media[2]!); const y0 = Math.max(crop[1]!, media[1]!); const y1 = Math.min(crop[3]!, media[3]!);
    if (x0 <= x1 && y0 <= y1 && x1 - x0 > 0 && y1 - y0 > 0) view = [x0, y0, x1, y1];
  }
  const uu = numberOf(doc.context.lookup(node.getInheritableAttribute(PDFName.of('UserUnit')) as PDFObject));
  const unit = uu !== null && uu > 0 ? uu : 1;
  let rot = numberOf(doc.context.lookup(at('Rotate') as PDFObject)) ?? 0;
  if (rot % 90 !== 0) rot = 0; else rot = ((rot % 360) + 360) % 360;
  const w = (view[2]! - view[0]!) * unit; const h = (view[3]! - view[1]!) * unit;
  return { ...(rot === 90 || rot === 270 ? { width: h, height: w } : { width: w, height: h }), view, unit, rot };
}
/** A box of user space as it lies on the turned page: points, origin top left, as the text items of the adapters. */
function onPage(b: number[], v: Viewport): PageImage {
  const [x0, y0, x1, y1] = v.view as [number, number, number, number]; const [a, c, d, e] = b as [number, number, number, number];
  const [l, t, r, s] = v.rot === 90 ? [c - y0, a - x0, e - y0, d - x0] : v.rot === 180 ? [x1 - d, c - y0, x1 - a, e - y0] : v.rot === 270 ? [y1 - e, x1 - d, y1 - c, x1 - a] : [a - x0, y1 - e, d - x0, y1 - c];
  return { x: l * v.unit, y: t * v.unit, w: (r - l) * v.unit, h: (s - t) * v.unit };
}

/** What a page says about how it was made: where its pictures are, and whether it holds text that is not shown. */
export interface PagePictures { images: PageImage[]; invisibleText: boolean }
interface Walked { area: number | null; pictures: PagePictures | null }
/** STORY-124: says of each picture on how many pages the very same one lies at the very same place under the text. A letterhead does; the scan of a page does not. Only from two pages on. */
function markRepeated(walked: readonly Walked[], keys: readonly (readonly (string | null)[])[]): void {
  const at = (i: PageImage, key: string): string => [key, i.x, i.y, i.w, i.h].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join('|');
  const pages = new Map<string, Set<number>>();
  const each = (see: (image: PageImage, place: string, page: number) => void): void => walked.forEach((w, p) => w.pictures?.images.forEach((image, k) => { const key = keys[p]?.[k] ?? null; if (key !== null) see(image, at(image, key), p); }));
  each((_image, place, p) => (pages.get(place) ?? pages.set(place, new Set()).get(place)!).add(p));
  each((image, place) => { const n = pages.get(place)!.size; if (n > 1) { image.samePicture = place; image.onPages = n; } });
}
/** Every page's content walked once, within the limits of the strip. */
async function walkPages(input: Uint8Array, opts: GraphicsOptions): Promise<{ ok: true; pages: Walked[] } | { ok: false; reason: GraphicsReason }> {
  const limits: Limits = { ...DEFAULT_LIMITS, ...(opts.limits ?? {}) };
  const t0 = Date.now();
  const tick = (): void => { if (opts.signal?.aborted || Date.now() - t0 >= limits.timeoutMs) throw new Stop('timeout'); };
  const pace = makePace(opts.pace, tick);
  try {
    tick();
    if (!(input instanceof Uint8Array) || input.length === 0) throw new Stop('unreadable');
    if (input.length > limits.maxInputBytes) throw new Stop('too_large');
    let doc: PDFDocument;
    try { doc = await PDFDocument.load(input, { updateMetadata: false }); } catch (e) { throw new Stop(e instanceof Error && /encrypt/i.test(e.name + e.message) ? 'encrypted' : 'unreadable'); }
    tick();
    const pages = doc.getPages();
    if (pages.length > limits.maxPages) throw new Stop('too_many_pages');
    if (doc.context.enumerateIndirectObjects().length > limits.maxObjects) throw new Stop('too_large');
    const run: Run = { doc, pace, tick, left: limits.maxInflatedBytes, area: 0, tokens: 0, cache: new Map(), cached: 0, images: [], keys: [], known: new Map(), keyBytes: MAX_KEY_BYTES, shown: false, blind: false, invisibleText: false, pageTokens: 0, pageWalked: 0 };
    const walked: Walked[] = []; const keys: (string | null)[][] = [];
    for (const page of pages) {
      await pace();
      if (opts.drawings) { const own: PageDrawings = { drawn: new Map(), known: false, unit: 1, size: 0 }; opts.drawings.push(own); run.drawn = (tag, m) => { const had = own.drawn.get(tag); own.drawn.set(tag, { w: Math.max(had?.w ?? 0, Math.hypot(m[0], m[1])), h: Math.max(had?.h ?? 0, Math.hypot(m[2], m[3])) }); }; }
      const node = page.node;
      const vp = viewportOf(doc, node);
      const size = vp.width * vp.height;
      const contents = node.lookup(PDFName.of('Contents'));
      const streams: PDFStream[] = [];
      if (contents instanceof PDFStream) streams.push(contents);
      else if (contents instanceof PDFArray) for (let k = 0; k < contents.size(); k++) { const s = contents.lookup(k); if (s instanceof PDFStream) streams.push(s); }
      const parts: Uint8Array[] = []; let readable = true; let total = 0;
      for (const s of streams) { const d = await decode(run, s); if (d === null) { readable = false; break; } parts.push(d); total += d.length + 1; }
      if (!readable || !(size > 0) || !Number.isFinite(size)) { walked.push({ area: null, pictures: null }); keys.push([]); continue; }
      const all = new Uint8Array(total); let at = 0;
      for (const p of parts) { all.set(p, at); at += p.length; all[at++] = 10; }
      run.area = 0; run.images = []; run.keys = []; run.shown = false; run.blind = false; run.invisibleText = false; run.pageTokens = 0; run.pageWalked = 0;
      const resources = node.getInheritableAttribute(PDFName.of('Resources'));
      const rl = resources === undefined ? undefined : doc.context.lookup(resources); const rd = rl instanceof PDFDict ? rl : undefined;
      try { await measure(run, all, rd, 0, new Set()); } catch (e) { if (!(e instanceof PageTooBig)) throw e; walked.push({ area: null, pictures: null }); keys.push([]); continue; }
      // the adapters give text in unturned user space, so on a turned or shifted page a picture cannot be laid over the rows: with a picture there, nothing is known
      if (opts.drawings) Object.assign(opts.drawings.at(-1)!, { known: !run.blind, unit: vp.unit, size });
      const misaligned = run.images.length > 0 && (vp.rot !== 0 || vp.view[0] !== 0 || vp.view[1] !== 0 || vp.unit !== 1);
      walked.push({ area: Math.min(1, run.area / size), pictures: run.blind || misaligned ? null : { images: run.images.map((b) => onPage(b, vp)), invisibleText: run.invisibleText } });
      keys.push(run.keys);
    }
    markRepeated(walked, keys);
    return { ok: true, pages: walked };
  } catch (e) {
    return { ok: false, reason: e instanceof Stop ? e.reason : 'unreadable' };
  }
}

/** The share of each page covered by drawn shapes (0 to 1), in page order. Refuses (`ok: false`) an encrypted or unreadable file, too many pages, more decoded bytes than the limits allow, or more time than the limits allow; the caller then
 *  has no measurement (every page null), which is safe. Hands control back every `pace.sliceMs` (25 ms) so a phone's JS thread is never blocked for long. */
export async function graphicsAreaFractions(input: Uint8Array, opts: GraphicsOptions = {}): Promise<GraphicsResult> {
  const r = await walkPages(input, opts);
  return r.ok ? { ok: true, fractions: r.pages.map((p) => p.area) } : r;
}

/** S5-A12: where each page paints an image (XObjects, also inside forms, image masks and inline images) and whether it holds invisible text, so that an OCR layer over a scanned page is told apart from born-digital text
 *  (extraction/text-source.ts), the same way on the web and on Android. A page is `null` when that cannot be told; the caller then reports no `images`, which reads as not born-digital (fail closed). Same limits and pacing as above. Never throws. */
export async function pageImages(input: Uint8Array, opts: GraphicsOptions = {}): Promise<{ ok: true; pages: (PagePictures | null)[] } | { ok: false; reason: GraphicsReason }> {
  const r = await walkPages(input, opts);
  return r.ok ? { ok: true, pages: r.pages.map((p) => p.pictures) } : r;
}

/** True when an annotation of any page is drawn with an image. The strip removes annotations, so such a picture is gone from the stored copy while the text under it stays. */
function annotationPicture(doc: PDFDocument): boolean {
  let budget = 2000;
  const holdsImage = (o: PDFObject | undefined, depth: number): boolean => {
    if (--budget < 0 || depth > 4) return true;
    if (o instanceof PDFDict) return o.keys().some((k) => holdsImage(o.lookup(k), depth + 1)); // an appearance with several states
    if (!(o instanceof PDFStream)) return false;
    // an appearance is not walked: one that is filtered, or can paint through a pattern, a soft mask or a Type3 font, is taken to hold a picture
    if (o.dict.lookup(PDFName.of('Filter')) !== undefined) return true;
    const res = o.dict.lookup(PDFName.of('Resources'));
    const resources = res instanceof PDFDict ? res : undefined;
    const probe = { blind: false } as Run;
    seesUnwalked(probe, resources);
    const inline = /(^|\s)BI\s/.test(new TextDecoder('latin1').decode(o.getContents()));
    return inline || probe.blind || entriesOf(resources, 'XObject').some((x) => x instanceof PDFStream && (x.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image') || holdsImage(x, depth + 1)));
  };
  return doc.getPages().some((page) => {
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray)) return false;
    return annots.asArray().some((ref) => {
      const a = doc.context.lookup(ref);
      const ap = a instanceof PDFDict ? a.lookup(PDFName.of('AP')) : undefined;
      return ap instanceof PDFDict && holdsImage(ap.lookup(PDFName.of('N')), 0);
    });
  });
}

/** The producer and creator tool named in the XMP metadata stream, when there is one; throws when there is one that cannot be read. */
function xmpNames(doc: PDFDocument): string[] {
  const stream = doc.catalog.lookup(PDFName.of('Metadata'));
  if (stream === undefined) return [];
  if (!(stream instanceof PDFStream) || filterOf(stream.dict) === 'other') throw new Error('unread');
  const raw = stream.getContents();
  if (raw.length > 1024 * 1024) throw new Error('unread');
  let bytes = raw;
  if (filterOf(stream.dict) === 'flate') {
    const chunks: Uint8Array[] = []; let size = 0;
    const z = new Unzlib((chunk) => { size += chunk.length; if (size > 1024 * 1024) throw new Error('unread'); chunks.push(chunk); });
    z.push(raw, true);
    bytes = new Uint8Array(size); let at = 0;
    for (const c of chunks) { bytes.set(c, at); at += c.length; }
  }
  const xml = new TextDecoder().decode(bytes);
  return [...xml.matchAll(/(?:pdf:Producer|xmp:CreatorTool)(?:="([^"<]{0,500})"|>([^<]{0,500})<)/g)].map((m) => m[1] ?? m[2] ?? '');
}

/** The Producer and Creator the document information names (a scanner or an OCR tool says so there). Read it from the file as picked: the strip does not keep them. A field that is missing is null. The XMP names are added to the producer. `unread` is set when this could not be established (the file, or its XMP, cannot be read,
 *  or an annotation paints a picture): the report is then not taken for born-digital. */
export async function pdfMetadata(input: Uint8Array): Promise<{ producer: string | null; creator: string | null; unread?: true }> {
  const unread = { producer: null, creator: null, unread: true as const };
  try {
    if (input.length > DEFAULT_LIMITS.maxInputBytes) return unread;
    const doc = await PDFDocument.load(input, { updateMetadata: false });
    const read = (get: () => string | undefined): string | null => { try { return get() ?? null; } catch { return null; } };
    const xmp = xmpNames(doc);
    const join = (info: string | null): string | null => { const all = [info, ...xmp].filter((s): s is string => typeof s === 'string' && s !== ''); return all.length > 0 ? all.join(' ') : null; };
    // a picture in an annotation is taken off with the annotation: it is reported like a scanner, the whole report waits for a person
    if (annotationPicture(doc)) return { ...unread, producer: join(read(() => doc.getProducer())), creator: read(() => doc.getCreator()) };
    return { producer: join(read(() => doc.getProducer())), creator: read(() => doc.getCreator()) };
  } catch { return unread; }
}
