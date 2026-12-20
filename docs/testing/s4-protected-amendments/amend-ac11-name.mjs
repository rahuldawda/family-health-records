#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED slice 3 test name (STORY-070 AC11), prepared by the qa-lead for the team lead's fast path.
// Since S4-4 the `consent_withdraw` and `consent_undo` entries are read only by the owner and the profile's creator (STORY-101 AC6, H1), so "every role reads the whole
// group log" is no longer true as written. Only the description changes: the assertion (a viewer sees the same two entries) is untouched; the two entries in that file are
// ordinary actions. The consent entries are pinned in STORY-101_withdraw_activity_visibility.test.sql.
//
//   node docs/testing/s4-protected-amendments/amend-ac11-name.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-ac11-name.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-070_activity_log.test.sql';
const edits = [
  {
    old: "'STORY-070 AC11 a viewer sees the same two entries (every role reads the whole group log)'",
    new: "'STORY-070 AC11 a viewer sees the same two entries (every role reads the group log, except consent_withdraw and consent_undo: STORY-101 AC6)'",
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
