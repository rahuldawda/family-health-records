#!/usr/bin/env node
// Amendment to PROTECTED S4-10 tests (qa-lead, 20 Dec 2026), test data only, no assertion changes. Two places set `withdrawn_at` back in time on a consent record that was granted
// moments earlier (inside the test, so granted_at is the transaction time); the existing check `consent_records_withdrawn_after_granted` (withdrawn_at >= granted_at) refuses that,
// which stopped the pgTAP file after case 16 of 22 and failed the Edge int case "a withdrawn managed adult is deleted by the job". The check stays; `granted_at` is set back too, so the data is valid.
//
//   node docs/testing/s4/amend-s4-10-backdate.mjs --check
//   node docs/testing/s4/amend-s4-10-backdate.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'backend/supabase/tests/STORY-088_managed_profiles_remain.test.sql', edits: [
    ["update public.consent_records set withdrawn_at = now() - interval '8 days' where subject_profile_id in (pg_temp.id('d1'), pg_temp.id('d2'));",
     "update public.consent_records set granted_at = least(granted_at, now() - interval '9 days'), withdrawn_at = now() - interval '8 days' where subject_profile_id in (pg_temp.id('d1'), pg_temp.id('d2'));"],
  ] },
  { file: 'backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts', edits: [
    ["update public.consent_records set withdrawn_at = now() - interval '7 days' + interval '1 minute' where subject_profile_id = '${pX}'",
     "update public.consent_records set granted_at = now() - interval '9 days', withdrawn_at = now() - interval '7 days' + interval '1 minute' where subject_profile_id = '${pX}'"],
    ["update public.consent_records set withdrawn_at = now() - interval '8 days' where subject_profile_id = '${pX}'",
     "update public.consent_records set granted_at = now() - interval '9 days', withdrawn_at = now() - interval '8 days' where subject_profile_id = '${pX}'"],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
