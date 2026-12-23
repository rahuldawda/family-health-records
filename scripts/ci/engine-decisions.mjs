// THROWAWAY REFERENCE
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
const req = createRequire(resolve(root, 'packages/core/package.json'));
const { PDFDocument } = req('@cantoo/pdf-lib');
const { stripActiveContent } = await import(resolve(root, 'packages/core/src/pdf/index.ts'));
const pdfjs = await import(req.resolve('pdfjs-dist/legacy/build/pdf.mjs'));
const fx = await import(resolve(root, 'fixtures/hostile/hostile-pdfs.mjs'));
const inspect = async (bytes) => { const t = pdfjs.getDocument({ data: new Uint8Array(bytes), enableXfa: false, useSystemFonts: false, verbosity: 0 }); const d = await t.promise; try { const texts = []; for (let p = 1; p <= d.numPages; p++) { const c = await (await d.getPage(p)).getTextContent(); texts.push(c.items.map((i) => ('str' in i ? i.str : '')).join(' ').replace(/\s+/g, ' ').trim()); } return { pageCount: d.numPages, pageTexts: texts, hasJSActions: await d.hasJSActions(), attachments: Object.keys((await d.getAttachments()) ?? {}).length }; } finally { await t.destroy(); } };
const cases = { 'clean-3': [fx.clean(3)], 'hostile-e1': [fx.hostileE1(), { keepPages: [1, 3] }], encrypted: [fx.encrypted()], 'not-pdf': [fx.notPdf()], truncated: [fx.truncated()], 'flate-bomb': [fx.flateBomb(64)], 'many-pages-201': [fx.manyPages(201)], 'names-in-stream': [fx.namesInStream('/Launch')], 'names-in-flate-stream': [fx.namesInFlateStream('/JavaScript')], 'font-matrix-canary': [fx.fontMatrixCanary()], 'many-pages-3': [fx.manyPages(3)] };
const fixtures = {};
for (const [name, [bytes, opts]] of Object.entries(cases)) {
  const r = await stripActiveContent(bytes, { inspect, ...(opts ?? {}) });
  if (!r.ok) { fixtures[name] = { decision: 'refuse', reason: r.reason, pageCount: 0, pageKeys: [] }; continue; }
  const doc = await PDFDocument.load(r.bytes); const keys = new Set(); for (const p of doc.getPages()) for (const k of p.node.keys()) keys.add(k.decodeText());
  fixtures[name] = { decision: 'accept', reason: null, pageCount: r.pageCount, pageKeys: [...keys].sort() };
}
const out = process.argv.indexOf('--out'); const text = JSON.stringify({ fixtures }, null, 2);
if (out > 0) writeFileSync(process.argv[out + 1], text); else console.log(text);
