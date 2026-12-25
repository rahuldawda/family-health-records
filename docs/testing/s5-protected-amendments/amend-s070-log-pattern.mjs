#!/usr/bin/env node
// Amendment for a flaky STORY-070 test (qa-lead, 25 Dec 2026). ONE ASSERTION CHANGES: the AC8 search of the activity log ("test 29", failed once with have 3, want 0).
// Cause: the number 1234 (of the new value 1234.5678) was searched in the text of whole rows, so it also matched an entry's time and its ids. All entries of one test share one transaction time, so a time
// whose microseconds hold 1234 matches all three rows at once (have 3); an id is random and can hold 1234 too (have 1). Both reproduced by forcing such a row.
// Fix: the words are searched in the whole row, as before. The number is searched in every column except the id and time columns, which are typed uuid or timestamptz and cannot hold a value. A column added later is searched.
//
//   node docs/testing/s5-protected-amendments/amend-s070-log-pattern.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s070-log-pattern.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'backend/supabase/tests/STORY-070_edit_confirm_log.test.sql';
const edits = [[
  "where to_jsonb(a)::text ~* '(canary|prescription|1234|mg/dl|chol|xavier|xtra|olive|synthetic)'),",
  "where to_jsonb(a)::text ~* '(canary|prescription|mg/dl|chol|xavier|xtra|olive|synthetic)'\n    or (to_jsonb(a) - array['id', 'at', 'group_id', 'actor_account_id', 'target_account_id', 'profile_id', 'document_id', 'invite_id', 'consent_record_id'])::text ~ '1234'),",
]];

let text = readFileSync(resolve(root, FILE), 'utf8');
for (const [old, next] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${FILE}: an old text occurs ${n} times, not once\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => next);
}
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'ok' : 'amended'}: ${FILE}\n${check ? 'nothing was changed\n' : ''}`);
