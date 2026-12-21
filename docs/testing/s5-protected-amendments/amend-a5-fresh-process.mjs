#!/usr/bin/env node
// Amendment to ONE PROTECTED S5-A5 test (qa-lead, 21 Dec 2026), ADR-010 D3.2 (security's condition): every service call runs in a fresh process. smoke[].freshProcessPerCall becomes REQUIRED and must be
// exactly true: missing, false or any non-boolean value fails the smoke gate. The good report gets the key; the header comment names it; the smoke test gets the failing cases. Nothing else changes.
//
//   node docs/testing/s5-protected-amendments/amend-a5-fresh-process.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a5-fresh-process.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'scripts/ci/check-engines-report.test.mjs', edits: [
    ['firstPageText, rasterised }],', 'firstPageText, rasterised, freshProcessPerCall }],'],
    ["firstPageText: true, rasterised: true }],", "firstPageText: true, rasterised: true, freshProcessPerCall: true }],"],
    ["  fails((d) => { d.report.smoke[0].rasterised = false; }, 'smoke');\n", "  fails((d) => { d.report.smoke[0].rasterised = false; }, 'smoke');\n  // ADR-010 D3.2: one process per call. The key is required and must be exactly true.\n  fails((d) => { delete d.report.smoke[0].freshProcessPerCall; }, 'smoke');\n  for (const bad of [false, 'true', 1, null, 0, {}]) fails((d) => { d.report.smoke[0].freshProcessPerCall = bad; }, 'smoke');\n  fails((d) => { delete d.report.smoke[0].freshProcessPerCall; d.report.smoke.push({ abi: 'arm64-v8a', serviceStarted: true, isolated: true, pageCount: 3, firstPageText: true, rasterised: true, freshProcessPerCall: true }); }, 'smoke'); // every ABI entry, not just one\n"],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 60)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
