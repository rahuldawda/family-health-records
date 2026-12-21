#!/usr/bin/env node
// Flake fix in ONE PROTECTED pgTAP assertion (qa-lead, 21 Dec 2026), no change of intent. STORY-088_purge_account.test.sql line 95 checks that the deletion request row names nobody, with the regex
// 'a2|caregiver|carol|@' over the whole row as text. The row's id is a random UUID in hex, which contains "a2" about 11% of the time, so the test failed by chance. The id is a random key, not a name,
// so it is taken out of the text before the regex runs; every other column (account_id, the dates, the channel) is still matched, and the regex is unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-088-uuid-flake.mjs --check
//   node docs/testing/s5-protected-amendments/amend-088-uuid-flake.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-088_purge_account.test.sql';
const old = "select is(to_jsonb((select r from public.deletion_requests r))::text !~* 'a2|caregiver|carol|@', true,";
const neu = "select is((to_jsonb((select r from public.deletion_requests r)) - 'id')::text !~* 'a2|caregiver|carol|@', true,";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
