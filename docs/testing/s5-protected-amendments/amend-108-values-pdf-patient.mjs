#!/usr/bin/env node
// Test-data fix to ONE PROTECTED helper (STORY-108, web e2e), team lead fast path (24 Dec 2026). No assertion changes.
// Cause (PR 170, web shard 10, job 159123679754): a file's values are accepted without a check only when the file names one patient and one day (packages/core/src/extraction/certain-file.ts).
// The synthetic PDF of this helper names no patient, so all its values wait, which is right, and STORY-108 AC-4 finds none that is accepted. The tests that expect values to wait for another
// reason (a scan with an OCR layer) could no longer fail for their own reason either. Every page with rows now carries the patient line the core tests use (test/helpers/identity.ts).
//
//   node docs/testing/s5-protected-amendments/amend-108-values-pdf-patient.mjs --check
//   node docs/testing/s5-protected-amendments/amend-108-values-pdf-patient.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/support/values-pdf.ts';
const old = '      if (n === 0 && o.date) ops.push(text(50, 780, `Report Date: ${o.date}`));\n';
const next = `${old}      ops.push(text(50, 762, 'Patient Name: Alpha Synthetic')); // without a name every value waits (certain-file.ts)\n`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1 || text.includes('Patient Name:')) { process.stderr.write(`${file}: expected the date line exactly once and no patient line yet, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the date line is found exactly once and there is no patient line\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
