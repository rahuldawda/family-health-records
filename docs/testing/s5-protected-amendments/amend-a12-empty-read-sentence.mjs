#!/usr/bin/env node
// Change to TWO PROTECTED tests (S5-A12, STORY-108). NEEDS THE QA-LEAD: the pinned sentence changes. Design ruling: the app now reads values, so
// "The app has not read any values from them." can be untrue (every row may have been left out). `trends.emptyRead` becomes
// "Your reports are saved. There are no results to show here." Each old text is found exactly once or nothing is written.
//
//   node docs/testing/s5-protected-amendments/amend-a12-empty-read-sentence.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-empty-read-sentence.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const OLD = "'Your reports are saved. The app has not read any values from them.'";
const NEU = "'Your reports are saved. There are no results to show here.'";
const edits = ['packages/core/test/STORY-026.trends-summary.test.ts', 'e2e/web/STORY-026-trend-chart.spec.ts'].map((file) => ({ file, old: OLD, neu: NEU }));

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
