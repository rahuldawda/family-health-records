#!/usr/bin/env node
// Edit to ONE PROTECTED test file after CI run 50598658612 (functions: 232 of 233), prepared by the qa-lead on 20 Dec 2026. Test isolation, not a code defect:
// the STORY-100 save-about-you integration test has no restoreWorld in its afterEach, so the refused invite the first AC8 test leaves is still there when the second AC8
// test counts refused invites in the group (two identical rows, and two entries in the owner's list). The file's own afterEach now removes refused invites, so each
// test starts from none. The assertions (exactly one refused invite, exactly one in the list) are unchanged and stay exact.
// Exact text replacement; the old text must occur exactly once or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-ci-run-3.mjs --check
//   node docs/testing/s3-protected-amendments/amend-ci-run-3.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rel = 'backend/supabase/functions/tests/STORY-100.save-about-you.int.test.ts';
const file = resolve(import.meta.dirname, '../../..', rel);
const check = process.argv.includes('--check');
const edits = [
  {
    old: "delete from auth.users where email like 'age-%@example.test'`); });",
    new: "delete from auth.users where email like 'age-%@example.test'; delete from public.invites where refused_reason is not null`); });",
  },
];
let text = readFileSync(file, 'utf8');
let failed = false;
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`FAIL: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
  text = text.replace(e.old, () => e.new);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
process.stdout.write(`${check ? 'ok  ' : 'edit'} ${rel} (${edits.length} change)\n`);
if (!check) writeFileSync(file, text);
process.stdout.write(check ? 'Found once each. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
