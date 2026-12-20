#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED slice 1 test (STORY-099 AC6, PR S4-7), prepared by the qa-lead for the team lead's fast path.
// ops-usage now also answers the documents' bytes per provider (r2_bytes, b2_docs_bytes: STORY-099 AC5 and the PR S4-7 plan). The slice 1 test pins the answer as exactly
// {db_bytes}. The only change is that expected key list and the test's title; every other expectation (integer, positive, plausible size, 401s) is unchanged, and the new keys are
// pinned, with their values, in STORY-099.ops-usage-documents.int.test.ts.
//
//   node docs/testing/s4-protected-amendments/amend-ops-usage-keys.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-ops-usage-keys.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/functions/tests/STORY-099.ops-usage.int.test.ts';
const edits = [
  {
    old: "it('STORY-099 AC6 POST with the job secret returns 200 and exactly {\"db_bytes\": <positive integer>}', async () => {",
    new: "it('STORY-099 AC6 POST with the job secret returns 200 and {\"db_bytes\": <positive integer>} with the documents totals beside it (slice 4)', async () => {",
  },
  {
    old: "    expect(Object.keys(body)).toEqual(['db_bytes']);",
    new: "    expect(Object.keys(body).sort()).toEqual(['b2_docs_bytes', 'db_bytes', 'r2_bytes']);",
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
