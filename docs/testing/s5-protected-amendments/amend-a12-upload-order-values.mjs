#!/usr/bin/env node
// Amendment to the STORY-006 R4 browser case (qa-lead, 23 Dec 2026). S5-A12 writes the values between the page text and the file (docs/architecture/S5-A12-plan.md section 1: createUpload,
// savePages, saveValues, PUT, complete), so the exact order now has 'values' in its place. The order is still checked exactly; the other checks of the case (no auto_accepted, no hash in a URL,
// no text of a removed page in any request) now cover the values request too.
//
//   node docs/testing/s5-protected-amendments/amend-a12-upload-order-values.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-upload-order-values.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/web/STORY-006-optimise.spec.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const pairs = [
  [`test('STORY-006 R4 the requests go create-upload, pages, PUT, complete-upload in that order;`, `test('STORY-006 R4 the requests go create-upload, pages, values, PUT, complete-upload in that order;`],
  [`expect(order).toEqual(['create-upload', 'pages', 'put', 'complete-upload']);`, `expect(order).toEqual(['create-upload', 'pages', 'values', 'put', 'complete-upload']);`],
];

let text = readFileSync(path, 'utf8');
for (const [old, neu] of pairs) {
  const found = text.split(old).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found ${found}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, text);
process.stdout.write(`amended ${file}\n`);
