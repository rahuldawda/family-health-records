// STORY-007 (team lead, 23 Dec 2026): the only pages that are removed are those PROVABLY blank. A page is blank here when everything it could show has been looked at and there is nothing: no annotation (a
// stamp, a note, a form field), and a page content that decodes completely and holds only operators that set state or build a path without painting it. So any text (seen or not: white on white, a hidden
// layer, render mode 3), any painted shape (a white fill too), any picture, form or shading, and anything this module does not know, keeps the page. Deliberately narrow: a wrong "blank" loses a page for good.
// It reads the file AS PICKED, before the strip takes annotations off. Bytes in, booleans out, no I/O, never throws; nothing of the file's content is kept or reported.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { Unzlib } from 'fflate';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';
import { makePace, type StripPace } from './pace.ts';

export interface BlankOptions { limits?: Partial<Limits>; signal?: AbortSignal; pace?: StripPace }
/** One answer per page, in page order: true only for a page proven blank. */
export type BlankResult = { ok: true; blank: boolean[] } | { ok: false };

/** A page that draws nothing has a short content: a longer one is not looked at, and is kept. */
const MAX_CONTENT_BYTES = 64 * 1024;
/** Operators that show nothing: graphics state, colour, text state (without showing), marked content, and path building, ended without paint (`n`). */
const SILENT = new Set(['q', 'Q', 'cm', 'w', 'J', 'j', 'M', 'd', 'ri', 'i', 'gs', 'CS', 'cs', 'SC', 'SCN', 'sc', 'scn', 'G', 'g', 'RG', 'rg', 'K', 'k', 'BT', 'ET', 'Tf', 'Td', 'TD', 'Tm', 'T*', 'TL', 'Tc', 'Tw', 'Tz', 'Tr', 'Ts', 'BDC', 'BMC', 'EMC', 'MP', 'DP', 'm', 'l', 'c', 'v', 'y', 'h', 're', 'W', 'W*', 'n', 'true', 'false', 'null']);

/** White space, comments, names, numbers, brackets, dictionary marks and the silent operators. A string, a hex string or any other word means "not blank". */
const TOKEN = /[\t\n\f\r ]+|%[^\r\n]*|\/[^\t\n\f\r ()<>[\]{}/%]*|[+-]?(?:\d+(?:\.\d*)?|\.\d+)|<<|>>|[[\]]|([A-Za-z*'"]+)/y;
function silent(source: string): boolean {
  const content = source.split('\0').join(' '); // NUL is white space in a PDF
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < content.length) {
    const m = TOKEN.exec(content);
    if (m === null || (m[1] !== undefined && !SILENT.has(m[1]))) return false;
  }
  return true;
}

function adler32(bytes: Uint8Array): number {
  let a = 1; let b = 0;
  for (const x of bytes) { a = (a + x) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}

/** The whole decoded stream, or null: another filter or a predictor, too long, damaged, or a Flate stream whose checksum does not match (cut short). */
function decoded(stream: PDFStream): Uint8Array | null {
  const raw = stream.getContents();
  let f: PDFObject | undefined = stream.dict.lookup(PDFName.of('Filter'));
  if (f instanceof PDFArray) f = f.size() === 0 ? undefined : f.size() === 1 ? f.lookup(0) : f;
  if (f === undefined) return raw.length <= MAX_CONTENT_BYTES ? raw : null;
  if (!(f instanceof PDFName) || f.decodeText() !== 'FlateDecode' || stream.dict.has(PDFName.of('DecodeParms')) || raw.length < 6 || raw.length > MAX_CONTENT_BYTES) return null;
  const chunks: Uint8Array[] = []; let size = 0;
  const z = new Unzlib((chunk) => { size += chunk.length; if (size > MAX_CONTENT_BYTES) throw new Error('too long'); chunks.push(chunk); });
  z.push(raw, true);
  const out = new Uint8Array(size); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  const end = raw.subarray(raw.length - 4);
  return adler32(out) === ((end[0]! << 24) | (end[1]! << 16) | (end[2]! << 8) | end[3]!) >>> 0 ? out : null;
}

function pageIsBlank(page: ReturnType<PDFDocument['getPages']>[number]): boolean {
  const node = page.node;
  if (node.get(PDFName.of('Annots')) !== undefined) {
    const annots = node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray) || annots.size() !== 0) return false;
  }
  if (node.get(PDFName.of('Contents')) === undefined) return true;
  const contents = node.lookup(PDFName.of('Contents'));
  const streams: (PDFObject | undefined)[] = contents instanceof PDFArray ? contents.asArray().map((_, i) => contents.lookup(i)) : [contents];
  let all = '';
  for (const s of streams) {
    if (!(s instanceof PDFStream)) return false; // a missing or damaged part: the page was not read completely
    const bytes = decoded(s);
    if (bytes === null) return false;
    for (const b of bytes) all += String.fromCharCode(b);
    all += '\n';
    if (all.length > MAX_CONTENT_BYTES) return false;
  }
  return silent(all);
}

/** A form with fields can hold values that are not in any page's content, and an XFA form draws its pages itself: with either, no page is called blank. */
function holdsForm(doc: PDFDocument): boolean {
  if (doc.catalog.get(PDFName.of('AcroForm')) === undefined) return false;
  const form = doc.catalog.lookup(PDFName.of('AcroForm'));
  if (!(form instanceof PDFDict) || form.has(PDFName.of('XFA'))) return true;
  const fields = form.lookup(PDFName.of('Fields'));
  return !(fields instanceof PDFArray) || fields.size() !== 0;
}

export async function blankPages(input: Uint8Array, opts: BlankOptions = {}): Promise<BlankResult> {
  const limits: Limits = { ...DEFAULT_LIMITS, ...(opts.limits ?? {}) };
  const t0 = Date.now();
  const tick = (): void => { if (opts.signal?.aborted || Date.now() - t0 >= limits.timeoutMs) throw new Error('timeout'); };
  const pace = makePace(opts.pace, tick);
  try {
    tick();
    if (!(input instanceof Uint8Array) || input.length === 0 || input.length > limits.maxInputBytes) return { ok: false };
    const doc = await PDFDocument.load(input, { updateMetadata: false });
    const pages = doc.getPages();
    if (pages.length > limits.maxPages || doc.context.enumerateIndirectObjects().length > limits.maxObjects) return { ok: false };
    const form = holdsForm(doc);
    const blank: boolean[] = [];
    for (const page of pages) {
      await pace();
      let is = false;
      try { is = !form && pageIsBlank(page); } catch { is = false; }
      blank.push(is);
    }
    return { ok: true, blank };
  } catch {
    return { ok: false };
  }
}
