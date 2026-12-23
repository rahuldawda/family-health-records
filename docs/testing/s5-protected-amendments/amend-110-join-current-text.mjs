#!/usr/bin/env node
// STORY-110 (team lead, 23 Dec 2026): a join or a handover is accepted only with the CURRENT privacy and family-visibility texts, and the local seed no longer publishes the older
// harness versions at the same moment as the app's drafts. Also: record_my_consent_again answers consent_outdated for a replaced version. The harness must therefore agree to what the app agrees to, and the SQL fixture must say that its own two versions are the
// current ones inside its transaction. Apart from the two STORY-088 expected codes below, it changes TEST DATA only.
// NOT APPLIED by its author: the qa-lead approves it.
//
//   node docs/testing/s5-protected-amendments/amend-110-join-current-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-110-join-current-text.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

// [old, new, how many times the old text is there]
const T = 'backend/supabase/tests/';
// Three files publish their own versions and relied on the tie with the seed. Inside their transaction the pair a join names is made the newest before that join; the other versions stay published, one second older.
const current = (extra = '') => `\nupdate public.consent_text_versions set published_at = now() where text_version in ('privacy-0a1b2c3d', 'family-4e5f6a7b');${extra}`;
const older = (list) => `\nupdate public.consent_text_versions set published_at = now() - interval '1 second' where text_version in (${list});`;
const jobs = {
  // the one changed EXPECTED RESULT: agreeing again with a published but replaced version answers consent_outdated instead of consent_missing (team lead, 23 Dec 2026); still refused, still nothing written
  [`${T}STORY-088_record_consent_again.test.sql`]: [
    ["'err:P0001:consent_missing', 'STORY-088 AC12 an older published privacy text is not the current one: consent_missing'", "'err:P0001:consent_outdated', 'STORY-088 AC12 an older published privacy text is not the current one: consent_outdated'", 1],
    ["'err:P0001:consent_missing', 'STORY-088 AC12 nor an older family text'", "'err:P0001:consent_outdated', 'STORY-088 AC12 nor an older family text'", 1],
  ],
  [`${T}STORY-067_redeem_invite.test.sql`]: [["('privacy_notice', 'privacy-ffffffff') on conflict do nothing;", `('privacy_notice', 'privacy-ffffffff') on conflict do nothing;${current(older("'privacy-ffffffff'"))}`, 1]],
  [`${T}STORY-067_join_activity.test.sql`]: [["('family_visibility', 'family-4e5f6a7b') on conflict do nothing;", `('family_visibility', 'family-4e5f6a7b') on conflict do nothing;${current()}`, 1]],
  // two people join with two different pairs, so each pair is made the current one before its join: the sister's is the newest as the file publishes it; before the brother's, hers is dated one second older
  [`${T}STORY-091_consent_record.test.sql`]: [["select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-brother', 'UTF8'))", `reset role;${older("'privacy-5a5a5a5a', 'family-9f9f9f9f'")}${current()}\nset local role service_role;\nselect lives_ok($$select public.redeem_invite(sha256(convert_to('tok-brother', 'UTF8'))`, 1]],
  'e2e/support/seed.ts': [[
    "export const TEXT_VERSIONS = { privacy_notice: 'privacy-0a1b2c3d', family_visibility: 'family-4e5f6a7b' } as const;",
    'export const TEXT_VERSIONS = { privacy_notice: CONSENT_VERSIONS.privacy_notice, family_visibility: CONSENT_VERSIONS.family_visibility } as const;',
    1,
  ]],
  'backend/supabase/tests/fixtures/rls_fixture.psql': [[
    "('managed_adult', 'managed-985a8bdb'), ('parental', 'parental-2ce4c48d') on conflict do nothing;",
    "('managed_adult', 'managed-985a8bdb'), ('parental', 'parental-2ce4c48d') on conflict (kind, text_version) do update set published_at = now();",
    1,
  ]],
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
