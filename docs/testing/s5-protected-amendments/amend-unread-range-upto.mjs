#!/usr/bin/env node
// Amendment to ONE of the qa-lead's STORY-108 tests (branch fix/unread-range; document-processing, 24 Dec 2026). A CHANGED EXPECTATION, for the qa-lead to judge: "upto 200" as one word was a control that
// gives no bound, and the parser now reads it as "up to 200" (team lead's task: the same meaning as the "Up to 200" that already parses). It moves to the list of upper bounds, so it is still tested.
// Every other control of that list stays unread. Such a value still waits for a person (hold range_in_words), as "up to 200" does.
//
//   node docs/testing/s5-protected-amendments/amend-unread-range-upto.mjs --check
//   node docs/testing/s5-protected-amendments/amend-unread-range-upto.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-108.word-bounds.test.ts';

const edits = [
  ["it.each(['below 200', 'less than 200', 'up to 200', 'Below 200', 'UP TO 200'])", "it.each(['below 200', 'less than 200', 'up to 200', 'Below 200', 'UP TO 200', 'upto 200'])"],
  ["'below 1,50,000', 'upto 200', 'below',", "'below 1,50,000', 'below',"],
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
