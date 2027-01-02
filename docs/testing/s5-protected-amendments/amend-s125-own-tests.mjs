#!/usr/bin/env node
// Amendment (backend-engineer, 1 Jan 2027; STORY-125, ADR-014), for the qa-lead to read and the team lead to apply. No assertion is removed or loosened: two closed lists learn what is new.
//   1. STORY-057 pins the columns of lab_values: the migration 20261223090000_own_test_name adds own_test_name, and 20261223091000_why_a_value_waits adds printed_name, printed_heading and wait_reason,
//      and 20261223094000_printed_sample adds printed_sample.
//   2. STORY-051 wants every POST endpoint in one of two lists: own_test_names is a read, so it gets the read limit. (save_own_test is a write and stands in api-fetch.ts.)
//   node docs/testing/s5-protected-amendments/amend-s125-own-tests.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s125-own-tests.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  ['backend/supabase/tests/STORY-057_documents_backend.test.sql', "'source_summary', 'version']", "'source_summary', 'version', 'own_test_name', 'printed_name', 'printed_heading', 'wait_reason', 'printed_sample']"],
  ['packages/core/test/STORY-051.read-limit.test.ts', "'my_offline_emergency_cards', 'find_duplicate_documents'];", "'my_offline_emergency_cards', 'find_duplicate_documents', 'own_test_names'];"],
];
const out = new Map(); const problems = [];
for (const [file, oldText, newText] of edits) {
  const text = out.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(oldText).length - 1;
  if (n !== 1) problems.push(`${file}: expected 1, found ${n}: ${oldText}`);
  out.set(file, text.replace(oldText, newText));
}
if (problems.length > 0) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} replacements in ${out.size} files\n`); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
