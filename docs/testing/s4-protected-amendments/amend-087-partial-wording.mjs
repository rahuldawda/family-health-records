#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED web spec (qa-lead; decision: the design-manager's wording wins). The partial-export notice reads "Saved, but 1 report could not be added. The rest is in your file."
// (design review of #49); the spec expected "1 file could not be added". Product vocabulary says "report". One expectation changes; nothing else in the spec does.
//
//   node docs/testing/s4-protected-amendments/amend-087-partial-wording.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-087-partial-wording.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-087-owner-export.spec.ts';
const edits = [
  { old: "toContainText('1 file could not be added')", new: "toContainText('1 report could not be added')" },
];

let text = readFileSync(resolve(root, file), 'utf8');
let bad = 0;
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${e.old.slice(0, 70)}\n`); bad++; continue; }
  text = text.replace(e.old, () => e.new);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once (1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
