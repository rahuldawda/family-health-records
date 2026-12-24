#!/usr/bin/env node
// Amendment to ONE of the qa-lead's STORY-108 tests (branch fix/range-two-lines; document-processing, 24 Dec 2026). TWO CHANGED ASSERTIONS, for the qa-lead to judge.
// The parser now joins the lines of a printed range (team lead's task: "Male: 13.0 - 17.0" alone on a woman's result looks complete). Both assertions expected the first line only:
//   1. the eight two-line cases:          ref_range_text: range   ->   `${range}; ${second}`
//   2. the two method-note cases:         the same change
// Unchanged in the same tests and in the whole file: no bound (ref_low and ref_high null), no status ("no_range", "unclear" for a signed value), one row, and every control.
//
//   node docs/testing/s5-protected-amendments/amend-range-two-lines.mjs --check
//   node docs/testing/s5-protected-amendments/amend-range-two-lines.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-108.range-second-line.test.ts';

const edits = [
  ['{ raw_name: name, ref_low: null, ref_high: null, ref_range_text: range }', '{ raw_name: name, ref_low: null, ref_high: null, ref_range_text: `${range}; ${second}` }'],
  ['{ ref_range_text: range, ref_low: null, ref_high: null }', '{ ref_range_text: `${range}; ${second}`, ref_low: null, ref_high: null }'],
];

let text = readFileSync(resolve(root, file), 'utf8');
let bad = false;
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from}\n`); bad = true; continue; }
  text = text.replace(from, () => to);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts, each found exactly once, in 1 file\n`); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
