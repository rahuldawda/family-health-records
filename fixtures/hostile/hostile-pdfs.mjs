// Synthetic hostile PDFs for S5-A3 (STORY-006 AC8, STORY-001 AC9 and AC10, ADR-010 E1). Built here, byte for byte, from plain strings: no library, no real document, no personal data.
// Every function returns a Uint8Array and is deterministic. The core tests import this file; the web e2e writes the same bytes to a temp folder and picks them in the browser.
//   node fixtures/hostile/hostile-pdfs.mjs <folder>   writes every fixture as <name>.pdf (for looking at them; the repository holds no PDF of this kind)
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const enc = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));
export const CANARY_REMOVED_PAGE = 'CANARY-REMOVED-PAGE';
export const MARKERS = {
  orphan: 'ORPHAN-OBJECT-MARKER', embedded: 'EMBEDDED-SECRET-TEXT', xmpCatalog: 'XMP-CATALOG-MARKER', xmpImage: 'XMP-IMAGE-MARKER',
  title: 'Hostile Fixture Title', author: 'Fixture Author', producer: 'Fixture Producer 1.0',
  page1: 'Hemoglobin 13.2 g/dL', page3: 'Total Cholesterol 182 mg/dL',
};
export const IMAGE_BYTES = Uint8Array.from([0x10, 0x32, 0x54, 0x76, 0x98, 0xba, 0xdc, 0xfe, 0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]); // an unfiltered 4x4 gray image, kept byte for byte
export const CANARY_GLOBAL = '__fhr_canary';

const cat = (...parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
/** objects: { [number]: string | { dict: string, stream: Uint8Array } }; trailer: extra trailer keys (Root is always 1 0 R). */
function pdf(objects, { trailer = '', header = '%PDF-1.7\n' } = {}) {
  const parts = [enc(header + '%\xE2\xE3\xCF\xD3\n')]; const offsets = {}; let pos = parts[0].length;
  const nums = Object.keys(objects).map(Number).sort((a, b) => a - b);
  for (const n of nums) {
    const o = objects[n];
    const body = typeof o === 'string' ? [enc(`${n} 0 obj\n${o}\nendobj\n`)] : [enc(`${n} 0 obj\n<< ${o.dict} /Length ${o.stream.length} >>\nstream\n`), o.stream, enc('\nendstream\nendobj\n')];
    offsets[n] = pos; for (const b of body) { parts.push(b); pos += b.length; }
  }
  const size = Math.max(...nums) + 1;
  let xref = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let i = 1; i < size; i++) xref += offsets[i] === undefined ? '0000000000 65535 f \n' : `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  parts.push(enc(`${xref}trailer\n<< /Size ${size} /Root 1 0 R ${trailer} >>\nstartxref\n${pos}\n%%EOF\n`));
  return cat(...parts);
}
const text = (s, y = 700) => enc(`BT /F1 12 Tf 72 ${y} Td (${s}) Tj ET`);
const FONT = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
const STREAM = (dict, s) => ({ dict, stream: typeof s === 'string' ? enc(s) : s });

/** Page-and-object structure shared by several fixtures: n pages, each with one line of text. */
function plainPages(lines) {
  const o = { 1: '<< /Type /Catalog /Pages 2 0 R >>', 2: `<< /Type /Pages /Kids [${lines.map((_, i) => `${3 + i} 0 R`).join(' ')}] /Count ${lines.length} >>` };
  lines.forEach((l, i) => {
    o[3 + i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${3 + lines.length + i} 0 R /Resources << /Font << /F1 ${3 + 2 * lines.length} 0 R >> >> >>`;
    o[3 + lines.length + i] = STREAM('', text(l));
  });
  o[3 + 2 * lines.length] = FONT;
  return o;
}

/** ADR-010 E1, widened: three pages, page 2 holds the canary. Everything an attacker or a scanner can hang on a file is there. */
export function hostileE1() {
  return pdf({
    1: '<< /Type /Catalog /Pages 2 0 R /OpenAction 20 0 R /Names << /JavaScript 21 0 R /EmbeddedFiles 22 0 R >> /AA << /WC 20 0 R >> /Metadata 30 0 R /AcroForm << /Fields [] >> /Outlines 33 0 R >>',
    2: '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 9 0 R >> /XObject << /Im1 12 0 R >> >> /Annots [13 0 R 14 0 R] /AA << /O 20 0 R >> /PieceInfo << /App << /Data (x) >> >> /Thumb 31 0 R /StructParents 0 /Metadata 30 0 R >>',
    4: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 9 0 R >> >> >>',
    5: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 8 0 R /Resources << /Font << /F1 9 0 R >> >> /Annots [15 0 R] >>',
    6: STREAM('', `BT /F1 12 Tf 72 700 Td (${MARKERS.page1}) Tj ET q 100 0 0 100 72 500 cm /Im1 Do Q`),
    7: STREAM('', `BT /F1 12 Tf 72 700 Td (${CANARY_REMOVED_PAGE}) Tj ET`),
    8: STREAM('', `BT /F1 12 Tf 72 700 Td (${MARKERS.page3}) Tj ET`),
    9: FONT,
    12: STREAM(`/Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceGray /BitsPerComponent 8 /Metadata 32 0 R`, IMAGE_BYTES),
    13: '<< /Type /Annot /Subtype /Link /Rect [72 650 200 670] /A << /S /Launch /F (cmd.exe) >> >>',
    14: '<< /Type /Annot /Subtype /FileAttachment /Rect [300 650 320 670] /FS 23 0 R /Contents (attachment) >>',
    15: '<< /Type /Annot /Subtype /Link /Rect [72 650 200 670] /A << /S /J#61vaScript /J#53 (app.alert\\(2\\)) >> >>',
    20: '<< /S /JavaScript /JS (app.alert\\(1\\)) >>',
    21: '<< /Names [(a) 20 0 R] >>',
    22: '<< /Names [(f.txt) 23 0 R] >>',
    23: '<< /Type /Filespec /F (f.txt) /EF << /F 24 0 R >> >>',
    24: STREAM('/Type /EmbeddedFile', MARKERS.embedded),
    30: STREAM('/Type /Metadata /Subtype /XML', `<x:xmpmeta>${MARKERS.xmpCatalog}</x:xmpmeta>`),
    31: STREAM('/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8', Uint8Array.from([0x7f])),
    32: STREAM('/Type /Metadata /Subtype /XML', `<x:xmpmeta>${MARKERS.xmpImage}</x:xmpmeta>`),
    33: '<< /Type /Outlines /Count 0 >>',
    40: `<< /Title (${MARKERS.title}) /Author (${MARKERS.author}) /Producer (${MARKERS.producer}) /CreationDate (D:20261201090000Z) /ModDate (D:20261202090000Z) >>`,
    50: `<< /Orphan (${MARKERS.orphan}) /S /JavaScript /JS (app.alert\\(3\\)) >>`,
  }, { trailer: '/Info 40 0 R' });
}

/** A kept page whose own bytes (an image) contain a forbidden name: the verification fails closed and the file is refused (ADR-010 step 6, a false refusal is the price). */
export function namesInStream(name = '/JavaScript') {
  const o = plainPages(['Hemoglobin 13.2 g/dL']);
  o[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> >>';
  o[6] = STREAM('/Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceGray /BitsPerComponent 8', cat(enc('abc '), enc(name), enc(' xyz'), new Uint8Array(8)));
  return pdf(o);
}
/** The same, inside a Flate stream: only the inflating scan sees it. */
export function namesInFlateStream(name = '/Launch') {
  const o = plainPages(['Hemoglobin 13.2 g/dL']);
  o[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> >>';
  const raw = cat(enc('padding padding '), enc(name), enc(' padding padding'), new Uint8Array(16));
  o[6] = STREAM('/Type /XObject /Subtype /Image /Width 4 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode', deflateSync(raw));
  return pdf(o);
}
/** A reachable Flate stream that inflates to `megabytes` MiB of zeros (a few hundred KB on disk): the verifier must stop at its cap and refuse the file. */
export function flateBomb(megabytes = 64) {
  const o = plainPages(['Hemoglobin 13.2 g/dL']);
  o[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> >>';
  const w = 1024; const h = megabytes * 1024;
  o[6] = STREAM(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`, deflateSync(Buffer.alloc(w * h), { level: 9 }));
  return pdf(o);
}
/** CVE-2024-4367 style: a font whose FontMatrix carries a string that would become code in a vulnerable PDF.js; plus a script action. The canary is `globalThis.__fhr_canary`. */
export function fontMatrixCanary() {
  const payload = `0\\); globalThis.${CANARY_GLOBAL} = 1; //`;
  const o = plainPages(['Hemoglobin 13.2 g/dL']);
  o[1] = '<< /Type /Catalog /Pages 2 0 R /OpenAction 20 0 R >>';
  o[20] = `<< /S /JavaScript /JS (globalThis.${CANARY_GLOBAL} = 2) >>`;
  o[5] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /FontMatrix [0.001 0 0 0.001 0 (${payload})] >>`;
  o[6] = `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 1 1] /FontMatrix [1 0 0 1 0 (${payload})] /CharProcs << /a 7 0 R >> /Encoding << /Type /Encoding /Differences [97 /a] >> /FirstChar 97 /LastChar 97 /Widths [1] >>`;
  o[7] = STREAM('', '1 0 0 0 1 1 d1 0 0 1 1 re f');
  o[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>';
  o[4] = STREAM('', `BT /F1 12 Tf 72 700 Td (${MARKERS.page1}) Tj /F2 12 Tf (a) Tj ET`);
  return pdf(o);
}
/** n pages of one line each (limits). */
export function manyPages(n) { return pdf(plainPages(Array.from({ length: n }, (_, i) => `Page ${i + 1} Hemoglobin 13.2 g/dL`))); }
/** A document with /Encrypt (the dictionary is a stub: refusal comes from the trailer, before any decryption). */
export function encrypted() {
  const o = plainPages(['Hemoglobin 13.2 g/dL']);
  o[10] = `<< /Filter /Standard /V 1 /R 2 /O <${'00'.repeat(32)}> /U <${'00'.repeat(32)}> /P -4 >>`;
  return pdf(o, { trailer: `/Encrypt 10 0 R /ID [<${'11'.repeat(16)}> <${'11'.repeat(16)}>]` });
}
/** Not a PDF at all, and a PDF cut in half. */
export const notPdf = () => enc('this is not a pdf, it is a note\n');
export const truncated = () => hostileE1().slice(0, 700);
/** A clean three-page document: the control (kept pages, text unchanged, nothing to remove). */
export function clean(n = 3) { return manyPages(n); }

export const ALL = { hostileE1, namesInStream, namesInFlateStream, flateBomb: () => flateBomb(8), fontMatrixCanary, manyPages: () => manyPages(3), encrypted, notPdf, truncated, clean };
if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = resolve(process.argv[2] ?? 'hostile-out'); mkdirSync(dir, { recursive: true });
  for (const [name, f] of Object.entries(ALL)) writeFileSync(resolve(dir, `${name}.pdf`), f());
  process.stdout.write(`wrote ${Object.keys(ALL).length} files to ${dir}\n`);
}
