#!/usr/bin/env node
// Amendment to PROTECTED tests of STORY-028 (S5-B8; needs the qa-lead): the words of `summary.outNone` changed, approved by design on 23 Dec 2026 after the clinical review:
//   "No High or Low results to show."  ->  "No High or Low in the latest results."     ("results to show" can read as "never"; "the", because Home can show another person)
// Only that sentence changes, where the tests expect it and where the two no-literal-string checks look for it. No other assertion changes.
//   node docs/testing/s5-protected-amendments/amend-s5b8-latest-results-words.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s5b8-latest-results-words.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const FILES = [
  'apps/web/test/STORY-028.summary-slot.test.tsx', 'apps/web/test/STORY-028.out-none-waiting.test.tsx', 'apps/web/test/STORY-028.summary-no-leak.test.ts',
  'apps/mobile/test/STORY-028.summary-slot.test.tsx', 'apps/mobile/test/STORY-028.out-none-waiting.test.tsx', 'apps/mobile/test/STORY-028.summary-secure.test.ts',
  'e2e/web/STORY-028-health-summary.spec.ts',
];
// the sentence as written, and as the two checks write it in a regular expression
const SWAPS = [['No High or Low results to show.', 'No High or Low in the latest results.'], ['No High or Low results to show\\.', 'No High or Low in the latest results\\.']];
const out = [];
for (const f of FILES) {
  let text = readFileSync(resolve(root, f), 'utf8');
  let n = 0;
  for (const [from, to] of SWAPS) { n += text.split(from).length - 1; text = text.split(from).join(to); }
  if (n === 0) { process.stderr.write(`${f}: the old words are not there (already amended?). Nothing was changed.\n`); process.exit(1); }
  out.push([f, text, n]);
}
for (const [f, text, n] of out) {
  if (!process.argv.includes('--check')) writeFileSync(resolve(root, f), text);
  process.stdout.write(`${process.argv.includes('--check') ? 'ok' : 'amended'}: ${f} (${n})\n`);
}
