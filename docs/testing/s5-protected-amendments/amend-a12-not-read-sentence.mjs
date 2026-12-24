#!/usr/bin/env node
// Fix of a web UI test (document-processing-engineer, S5-A12, STORY-108, 23 Dec 2026), for the qa-lead: the sentence of UP-9 for a file that is not read changed with design contract
// S5-A12 section 3 (`upload.savedNotRead`), because v1 reads a file once and "not ... yet" is not true. The assertion stays as strict: the whole sentence, for the same two results.
// UNAPPLIED: the team lead applies it. Each old text is found exactly once.
//
//   node docs/testing/s5-protected-amendments/amend-a12-not-read-sentence.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-not-read-sentence.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/web/test/STORY-006.upload-dialog.test.tsx';
const edits = [
  { file, old: 'says the app has not read the values yet', neu: 'says the app did not read values from it' },
  { file, old: "toContain('The app has not read the values in this file yet.');", neu: "toContain('The app did not read values from this file. If it has test results, check them on your own copy.');" },
];

const texts = new Map();
let bad = 0;
for (const e of edits) {
  const t = texts.get(e.file) ?? readFileSync(resolve(root, e.file), 'utf8');
  const n = t.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: expected the old text exactly once, found ${n}.\n`); bad++; continue; }
  texts.set(e.file, t.replace(e.old, () => e.neu));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [f, t] of texts) writeFileSync(resolve(root, f), t);
process.stdout.write(`ok: ${edits.length} edits applied\n`);
