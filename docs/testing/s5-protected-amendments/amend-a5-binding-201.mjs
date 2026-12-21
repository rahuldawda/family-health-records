#!/usr/bin/env node
// Expected-value amendment to ONE PROTECTED S5-A5 test (qa-lead, 21 Dec 2026): the Android binding is pinned to io.legere:pdfiumandroid 2.0.1, not 2.0.3, because 2.0.2 and 2.0.3 carry Kotlin 2.4
// metadata which Expo SDK 58's Kotlin 2.2 cannot read, while 2.0.1 is Kotlin 2.3 (team lead, #74). The test stays as strict as before: exact version, no range, no alpha, no snapshot. Three places change:
// the header comment, the test title and the pinning regex. Also updates the contract docs/testing/s5/S5-A5.md.
//
//   node docs/testing/s5-protected-amendments/amend-a5-binding-201.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a5-binding-201.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'apps/mobile/test/STORY-006.android-service-isolation.test.ts', edits: [
    ['the binding is the exact 2.0.3 release', 'the binding is the exact 2.0.1 release'],
    ['at exactly 2.0.3: no alpha', 'at exactly 2.0.1: no alpha'],
    ['/io\\.legere:pdfiumandroid(-core|-api)?:2\\.0\\.3[\'"]/', '/io\\.legere:pdfiumandroid(-core|-api)?:2\\.0\\.1[\'"]/'],
  ] },
  { file: 'docs/testing/s5/S5-A5.md', edits: [['the binding is `io.legere:pdfiumandroid:2.0.3`', 'the binding is `io.legere:pdfiumandroid:2.0.1` (2.0.2 and 2.0.3 carry Kotlin 2.4 metadata, which Expo SDK 58 cannot read)']] },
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
