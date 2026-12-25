#!/usr/bin/env node
// Change to THREE PROTECTED tests (STORY-028). NEEDS THE QA-LEAD: the pinned sentence changes. Design ruling: the app reads values, so Home's
// "The app has not read any values from them." can be untrue (a checked value that cannot be drawn). `summary.emptyRead` takes the words Trends uses:
// "Your reports are saved. There are no results to show here." Each old text is found exactly once or nothing is written.
//
//   node docs/testing/s5-protected-amendments/amend-s028-summary-empty-read.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s028-summary-empty-read.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const OLD = "'Your reports are saved. The app has not read any values from them.'";
const NEU = "'Your reports are saved. There are no results to show here.'";
const edits = ['apps/web/test/STORY-028.summary-slot.test.tsx', 'apps/mobile/test/STORY-028.summary-slot.test.tsx', 'e2e/web/STORY-028-health-summary.spec.ts'].map((file) => ({ file, old: OLD, neu: NEU }));

const texts = new Map();
for (const e of edits) {
  const text = readFileSync(resolve(root, e.file), 'utf8');
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  texts.set(e.file, text.replace(e.old, () => e.neu));
}
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${texts.size} files (${edits.length} edits)\n`);
