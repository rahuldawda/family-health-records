#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED .int test (STORY-069, S4-6), prepared by the qa-lead for the team lead's fast path. A format fix, not a weaker assertion.
// The two cells compared boolean columns with psql's display form 't'. The `.int` helper `openDb().rows()` (helpers/flow.ts) uses the node-pg client and String(value),
// so a boolean reads 'true' (every other `.int` file expects 'true'); 't' is what the psql-based `db()` of the e2e specs gives. The expected values change from 't' to
// 'true'; the columns, the row counts and what each cell proves are unchanged. The backend is correct.
//
//   node docs/testing/s4-protected-amendments/amend-069-bool.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-069-bool.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/functions/tests/STORY-069.remove-member.int.test.ts';
const edits = [
  { old: "toEqual([['owner', 't', 't']]);", new: "toEqual([['owner', 'true', 'true']]);" },
  { old: "toEqual([['t', 't']]);", new: "toEqual([['true', 'true']]);" },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${e.old}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: every old text is found exactly once (1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
