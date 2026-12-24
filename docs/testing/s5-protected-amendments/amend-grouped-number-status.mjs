#!/usr/bin/env node
// Amendment (clinical-data-specialist, 24 Dec 2026) for STORY-014.printed-status: two lines pinned the old behaviour.
// 1. '1,50,000' was expected to be no number. The report parser reads it as 150000, and so must the status (else platelets "90,000" against "1,50,000 - 4,10,000" reads "No range on report").
//    It is replaced by '1,50' (not a grouping the parser reads), and '1,50,000' is now asserted to be 150000.
// 2. 'trace' against 1 to 2 was expected to be 'no_range' ("No range on report"), which is not true when the report prints a range: it is 'unclear' ("Can't tell"). No result at all stays 'no_range'.
// Node only: node docs/testing/s5-protected-amendments/amend-grouped-number-status.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'packages/core/test/STORY-014.printed-status.test.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const changes = [
  ["'<1.5', '1,50,000', 'trace']", "'<1.5', '1,50', 'trace']"],
  [".toBe(text === '<1.5' ? 'unclear' : 'no_range');", ".toBe((text ?? '').trim() === '' ? 'no_range' : 'unclear');"],
  ["expect(printedNumber(' 142 ')).toBe(142);", "expect(printedNumber(' 142 ')).toBe(142);\n    expect(printedNumber('1,50,000')).toBe(150000);"],
];
let text = readFileSync(path, 'utf8');
for (const [old, next] of changes) {
  const found = text.split(old).length - 1;
  if (found !== 1) {
    process.stderr.write(`${file}: expected 1 of ${JSON.stringify(old)}, found ${found}. Nothing was changed.\n`);
    process.exit(1);
  }
  text = text.replace(old, () => next);
}
const check = process.argv.includes('--check');
if (!check) writeFileSync(path, text);
process.stdout.write(`${check ? 'would change' : 'changed'} 1 file\n`);
