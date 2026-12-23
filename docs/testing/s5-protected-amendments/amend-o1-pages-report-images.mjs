#!/usr/bin/env node
// Amendment to TWO PROTECTED core test helpers (feat/auto-accept-floors, docproc, 22 Dec 2026): test data only. The embedded-OCR guard now fails closed (text-source.ts): a page claimed `digital`
// stays digital only when it REPORTS its images (an array, possibly empty); a page that does not say is `embedded-ocr` and never auto-accepted. The helpers build born-digital pages (a text-only
// synthetic page; the PDF.js text layer of the synthetic digital fixtures, none of which paints an image), so they now say `images: []`, as a real adapter will for a page with no pictures.
// Nothing else changes.
//
//   node docs/testing/s5-protected-amendments/amend-o1-pages-report-images.mjs --check
//   node docs/testing/s5-protected-amendments/amend-o1-pages-report-images.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const edits = [
  { file: 'packages/core/test/helpers/page.ts',
    old: "return { page: o.page ?? 1, width: o.width ?? 595, height: o.height ?? 842, items };",
    new: "return { page: o.page ?? 1, width: o.width ?? 595, height: o.height ?? 842, items, images: [] };" },
  { file: 'packages/core/test/golden/harness.ts',
    old: "pages.push({ page: p, width: vp.width, height: vp.height, items });",
    new: "pages.push({ page: p, width: vp.width, height: vp.height, items, images: [] }); // the synthetic digital fixtures paint no image; a real adapter reports the page's images" },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
let bad = false;
for (const e of edits) {
  const n = texts.get(e.file).split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: the old text occurs ${n} times, not once: ${e.old.slice(0, 70)}\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${edits.length} edits, ${files.length} files)\n`); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const f of files) { writeFileSync(resolve(root, f), texts.get(f)); process.stdout.write(`amended ${f}\n`); }
