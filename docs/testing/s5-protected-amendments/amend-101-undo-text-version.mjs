#!/usr/bin/env node
// STORY-101 AC10 as decided on 23 Dec 2026 (qa-lead approved the wording, choice A): undoing a withdrawal records the version the screen showed, which the caller sends and which must be the current one.
// public.undo_managed_consent_withdrawal gets p_text_version before p_now, and the form without it is gone; the request gets text_version. This changes CALLS and the SIGNATURE in protected tests.
// No expected result changes. Every call sends the current version of the PROFILE's own kind, so a test that expects a refusal for a wrong method or a missing attestation is still refused for that alone.
// NOT APPLIED by its author: the qa-lead approves it.
//
//   node docs/testing/s5-protected-amendments/amend-101-undo-text-version.mjs --check
//   node docs/testing/s5-protected-amendments/amend-101-undo-text-version.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/tests/';
const I = 'backend/supabase/functions/tests/';
const ADULT = "'managed-985a8bdb'";
const CHILD = "'parental-2ce4c48d'";
// the two child profiles of the shared fixture are ...c9 and ...ca; every other profile these helpers are called with is an adult
const BY_PROFILE = `case when p_profile::text like '%c9' or p_profile::text like '%ca' then ${CHILD} else ${ADULT} end`;
const FIVE = 'undo_managed_consent_withdrawal(uuid,uuid,text,boolean,timestamptz)';
const SIX = 'undo_managed_consent_withdrawal(uuid,uuid,text,boolean,text,timestamptz)';

// [old, new, how many times the old text is there]
const jobs = {
  [`${T}STORY-101_withdraw_managed_consent.test.sql`]: [
    ['p_method text, p_attested boolean, p_now timestamptz default now()) returns void', 'p_method text, p_attested boolean, p_text_version text, p_now timestamptz default now()) returns void', 1],
    ['p_method, p_att, p_now)', `p_method, p_att, ${BY_PROFILE}, p_now)`, 1],
    ["array['uuid', 'uuid', 'text', 'boolean', 'timestamp with time zone'], 'STORY-101 public.undo_managed_consent_withdrawal exists'", "array['uuid', 'uuid', 'text', 'boolean', 'text', 'timestamp with time zone'], 'STORY-101 public.undo_managed_consent_withdrawal exists'", 1],
    [FIVE, SIX, 3],
  ],
  [`${T}STORY-101_withdraw_backend.test.sql`]: [['p_method, p_attested, p_now);', `p_method, p_attested, ${BY_PROFILE}, p_now);`, 1]],
  [`${T}STORY-101_withdraw_hardening.test.sql`]: [
    ["p_profile, 'oral', true, p_now)", `p_profile, 'oral', true, ${ADULT}, p_now)`, 1],
    ["p_profile, 'button', true, p_now)", `p_profile, 'button', true, ${CHILD}, p_now)`, 1],
  ],
  [`${T}STORY-101_recorder_followups.test.sql`]: [["p_method, true, '2026-12-20 12:00:00+00')", `p_method, true, ${BY_PROFILE}, '2026-12-20 12:00:00+00')`, 1]],
  [`${T}STORY-101_recorder_withdraw_after_leave.test.sql`]: [["p_profile, 'oral', true, '2026-12-20 12:00:00+00')", `p_profile, 'oral', true, ${ADULT}, '2026-12-20 12:00:00+00')`, 1]],
  [`${T}STORY-101_withdraw_activity_visibility.test.sql`]: [["'oral', true, '2026-12-20 11:00:00+00')", `'oral', true, ${ADULT}, '2026-12-20 11:00:00+00')`, 1]],
  [`${T}STORY-101_withdrawn_documents.test.sql`]: [["p_profile, 'oral', true, p_now)", `p_profile, 'oral', true, ${ADULT}, p_now)`, 1]],
  [`${T}STORY-101_withdrawn_profile_purge.test.sql`]: [["'button', true, '2026-12-12 10:00:00+00')", `'button', true, ${CHILD}, '2026-12-12 10:00:00+00')`, 1]],
  [`${T}STORY-088_managed_profiles_remain.test.sql`]: [["pg_temp.id('d1'), 'oral', true, now())", `pg_temp.id('d1'), 'oral', true, ${ADULT}, now())`, 1]],
  [`${I}STORY-101.purge-undo-race.int.test.ts`]: [["'oral', true, $3::timestamptz)", `'oral', true, ${ADULT}, $3::timestamptz)`, 2]],
  [`${I}STORY-101.withdraw-consent.int.test.ts`]: [
    ['POST undo-consent-withdrawal   {profile_id, method, attested}   ', 'POST undo-consent-withdrawal   {profile_id, method, attested, text_version}', 1],
    ["attested: unknown = true) => call('undo-consent-withdrawal', who, { profile_id: profile, method, attested });", "attested: unknown = true, version = 'managed-985a8bdb') => call('undo-consent-withdrawal', who, { profile_id: profile, method, attested, text_version: version });", 1],
    ["await undo(w.O, k, 'oral', true)", "await undo(w.O, k, 'oral', true, 'parental-2ce4c48d')", 1],
    ["await undo(w.O, k, 'button', true)", "await undo(w.O, k, 'button', true, 'parental-2ce4c48d')", 1],
  ],
  [`${I}STORY-101.withdraw-read.int.test.ts`]: [["{ profile_id: x, method: 'oral', attested: true })", "{ profile_id: x, method: 'oral', attested: true, text_version: 'managed-985a8bdb' })", 1]],
};

const problems = [];
const texts = Object.entries(jobs).map(([file, edits]) => {
  const text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, , want] of edits) { const n = text.split(old).length - 1; if (n !== want) problems.push(`${file}: expected the old text ${want} time(s), found ${n}: ${old.slice(0, 70)}`); }
  return [file, text, edits];
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, before, edits] of texts) {
  let text = before;
  for (const [old, neu] of edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, file), text);
  process.stdout.write(`amended ${file}\n`);
}
