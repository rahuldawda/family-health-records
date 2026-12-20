#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED slice 3 test (STORY-101 AC14, PR S4-4), prepared by the qa-lead for the team lead's fast path.
// The withdraw and undo entries hold the id of the consent record they are about, so `activity_log` gets one new uuid column, `consent_record_id`.
// STORY-070 AC8 pins the exact column list; the only change here is that list (an expected value) and its description. The text-column check on the next line
// is unaffected (the new column is a uuid). No assertion is removed or weakened: the list is still exact, and one id column is added to it.
//
//   node docs/testing/s4-protected-amendments/amend-activity-column.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-activity-column.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
// Apply it in the same PR as the migration that adds the column (S4-4 backend).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-070_activity_log.test.sql';
const edits = [
  {
    old: "array['action', 'actor_account_id', 'at', 'document_id', 'group_id', 'id', 'invite_id', 'new_role', 'old_role', 'profile_id', 'target_account_id'],\n  'STORY-070 AC8 activity_log has exactly these columns: id, group_id, actor_account_id, action, at, target_account_id, profile_id, invite_id, document_id, old_role, new_role');",
    new: "array['action', 'actor_account_id', 'at', 'consent_record_id', 'document_id', 'group_id', 'id', 'invite_id', 'new_role', 'old_role', 'profile_id', 'target_account_id'],\n  'STORY-070 AC8 activity_log has exactly these columns: id, group_id, actor_account_id, action, at, target_account_id, profile_id, invite_id, document_id, consent_record_id (STORY-101 AC14), old_role, new_role');",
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
