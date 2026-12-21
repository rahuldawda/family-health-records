// S5-A3 test helpers (qa-lead): an independent look at a PDF's bytes and at what PDF.js makes of them, so the strip function is judged by two views that do not share its code
// (ADR-010 step 6: a raw scan of the output and of every inflatable stream, and a parse by PDF.js). Nothing here is product code.
import { inflateSync } from 'node:zlib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

/** The names that must not survive in an output (ADR-010 step 6b), and the page and catalog keys the allow-list drops. */
export const ACTIVE_NAMES = ['JS', 'JavaScript', 'Launch', 'OpenAction', 'EmbeddedFile', 'EmbeddedFiles', 'FileAttachment', 'Filespec', 'AA', 'RichMedia', 'SubmitForm', 'ImportData', 'GoToR', 'Metadata'] as const;
export const DROPPED_KEYS = ['Annots', 'PieceInfo', 'Thumb', 'StructParents', 'AcroForm', 'Outlines', 'Names', 'StructTreeRoot', 'URI', 'EF', 'Dests', 'OCProperties', 'Perms', 'Collection'] as const;

const latin1 = (b: Uint8Array) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('latin1');
/** `/J#61vaScript` is the name `/JavaScript`: the scan reads names the way a PDF reader does. */
const decodeNames = (s: string) => s.replace(/#([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));

export interface Segments { outside: string; streams: string[]; truncated: boolean }
/** The file text outside streams, and every stream inflated when it can be (capped, so a bomb in a test fixture cannot take the runner down). Streams that do not inflate are read as they are. */
export function segments(bytes: Uint8Array, capPerStream = 16 * 1024 * 1024): Segments {
  const text = latin1(bytes); const streams: string[] = []; let outside = ''; let last = 0; let truncated = false;
  const re = /(?<!end)stream\r?\n/g; let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index + m[0].length; const end = text.indexOf('endstream', start);
    if (end < 0) break;
    outside += text.slice(last, start); last = end;
    const raw = bytes.subarray(start, end);
    streams.push(latin1(raw));
    try { streams.push(latin1(inflateSync(raw, { maxOutputLength: capPerStream }))); } catch (e) { if ((e as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') truncated = true; }
    re.lastIndex = end + 9;
  }
  outside += text.slice(last);
  return { outside, streams, truncated };
}
/** Names found anywhere: outside streams, inside streams, inside inflated streams. A name ends at a delimiter, so /JS does not match /JSON. */
export function namesIn(bytes: Uint8Array, names: readonly string[]): string[] {
  const s = segments(bytes); const all = [decodeNames(s.outside), ...s.streams.map(decodeNames)];
  return names.filter((n) => all.some((t) => new RegExp(`/${n}(?![A-Za-z0-9_.\\-])`).test(t)));
}
/** Plain strings found anywhere (raw or inflated). */
export function stringsIn(bytes: Uint8Array, needles: readonly string[]): string[] {
  const s = segments(bytes); const all = [s.outside, ...s.streams];
  return needles.filter((n) => all.some((t) => t.includes(n)));
}
export function containsBytes(bytes: Uint8Array, needle: Uint8Array): boolean { return Buffer.from(bytes).includes(Buffer.from(needle)); }
export const count = (bytes: Uint8Array, s: string) => latin1(bytes).split(s).length - 1;

export interface View { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number; annotations: number; info: Record<string, unknown>; xmp: boolean }
/** What PDF.js (legacy build, Node) sees: the second, independent view. XFA is off, as in the product (scripting needs an annotation layer, which is never built). */
export async function view(bytes: Uint8Array): Promise<View> {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), enableXfa: false, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    const pageTexts: string[] = []; let annotations = 0;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      pageTexts.push((await page.getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ').replace(/\s+/g, ' ').trim());
      annotations += (await page.getAnnotations()).length;
    }
    const attachments = Object.keys((await doc.getAttachments()) ?? {}).length;
    const md = await doc.getMetadata();
    return { pageCount: doc.numPages, pageTexts, hasJSActions: await doc.hasJSActions(), attachments, annotations, info: (md.info ?? {}) as Record<string, unknown>, xmp: md.metadata !== null && md.metadata !== undefined };
  } finally { await task.destroy(); }
}
/** The `inspect` port the strip function is given in tests: PDF.js, as the web adapter will do it. */
export const inspect = async (bytes: Uint8Array) => { const v = await view(bytes); return { pageCount: v.pageCount, pageTexts: v.pageTexts, hasJSActions: v.hasJSActions, attachments: v.attachments }; };
