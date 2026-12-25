#!/usr/bin/env node
// Test-data fix to ONE PROTECTED helper (STORY-108 and STORY-117, web e2e), team lead fast path (25 Dec 2026). No assertion changes.
// Cause (PR 181, web shards 7 and 10, jobs 160014374195 and 160014374232): since the STORY-117 holds, a line above a table that the app does not know makes the values under it wait
// (packages/core/src/extraction/parse.ts, holdUnderUnknown). The synthetic PDF of this helper is headed "Synthetic test report", which no rule knows, so all its values wait, which is right,
// and the tests that need a sure value find none, in every browser. It now carries the plain title of a laboratory report. "Synthetic" stays in the name of the made-up patient.
//
//   node docs/testing/s5-protected-amendments/amend-117-values-pdf-title.mjs --check
//   node docs/testing/s5-protected-amendments/amend-117-values-pdf-title.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/support/values-pdf.ts';
const old = "      ops.push(text(50, 800, 'Synthetic test report'));\n";
const next = "      ops.push(text(50, 800, 'Laboratory Report')); // a title the app does not know makes every value under it wait (parse.ts, holdUnderUnknown)\n";
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the title line exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the title line is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
