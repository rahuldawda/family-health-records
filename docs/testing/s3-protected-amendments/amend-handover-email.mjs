#!/usr/bin/env node
// Edit to the PROTECTED page docs/testing/SLICE3_ACCEPTANCE.md after the security review of slice 3 PR 4-5 (docs/security/reviews/slice-3-pr4-5.md), prepared by the
// qa-lead on 20 Dec 2026: R13 (handover invites are bound to the email of the person they are for), L10 (limits on create_managed_profile), L11 (the visibility
// helper answers only inside the caller's family) and I13 (create-profile answers 500 when its status lookup fails). Exact text replacements; each old text must
// occur exactly once or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-handover-email.mjs --check
//   node docs/testing/s3-protected-amendments/amend-handover-email.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../SLICE3_ACCEPTANCE.md');
const check = process.argv.includes('--check');

const s34 = `**Handover invites are bound to an email (R13, 20 Dec 2026).** \`invites.handover_email_hmac bytea\`: nullable, exactly 32 bytes, only when \`claim_profile_id\` is not null (a table check, 23514). The value is HMAC-SHA256 keyed with \`RATE_LIMIT_HMAC_KEY\` (UTF-8, at least 32 characters) over \`'handover-email:' || lower(trim(email))\`, computed only in Edge Functions; the typed email is stored nowhere and logged nowhere; without the key the function answers 503 \`service_unavailable\`. SQL, \`service_role\` only: \`create_handover_invite(...)\` (a null or non-32-byte hash is \`invalid_email\`, raised after \`forbidden\`, \`not_found\`, \`invalid_role\`, \`adult_not_confirmed\`, \`handover_invalid\` and \`under_18\`, and then nothing is written; the cap of 20 open invites applies), \`invite_email_matches(p_token_hash, p_email_hmac)\` (a null input hash never matches a bound invite; an ordinary invite and an unknown token match), \`clear_expired_handover_emails(p_now)\` (returns the number cleared; \`invalid_now\` for null or more than 5 minutes ahead), and a trigger that clears the hash when \`used_at\` or \`refused_reason\` is set. The nightly \`purge-rate-limit-hits\` (POST, \`x-job-secret\`) also calls \`clear_expired_handover_emails\`. \`create-invite\`: \`handover_email\` is required with \`claim_profile_id\` (trimmed, email-shaped, at most 254 characters) and forbidden without it; both are 400 \`invalid_email\` and write nothing, so no client route makes an unbound handover invite. Ordinary invites hold no hash. SQL \`create_invite\` with \`claim_profile_id\` is deliberately NOT pinned to \`create_handover_invite\` (protected tests call it directly). Tests: \`STORY-065_handover_email.test.sql\`, \`STORY-065.handover-email.int.test.ts\` (the latter needs \`RATE_LIMIT_HMAC_KEY\`, \`JOB_SECRET\` and \`FUNCTIONS_LOG_FILE\` in the test environment, with the values the functions run with).

**Invite limits (L5, 20 Dec 2026)** stay as above; the same shape is used for managed profiles in 3.6.

### 3.5 Age gate, About you`;

const s36 = `**Limits (L10, 20 Dec 2026).** \`create_managed_profile\` allows 20 an hour per account (\`rate_limited\`; 429 over HTTP) and at most 50 profiles without an account per family (\`too_many_profiles\`; 409). Order: the existing checks, then the cap, then the hourly counter (the cap wins when both are exceeded). Refused calls do not use the hour; the limiter stores no account id in clear; the family row is locked while counting. Test: \`STORY-064_profile_limits.test.sql\`, \`STORY-064.create-profile-limits.int.test.ts\`.

**Visibility helper (L11).** \`app.managed_profile_visible(uuid)\` may be executable by \`authenticated\` (policies use it), but for a profile outside the caller's family, or one that does not exist, it never answers true and answers the same for both; inside the family it answers exactly as the policy rule above. The many-argument version is not executable by \`authenticated\`. Test: \`STORY-064_managed_visibility_security.test.sql\`.

**Status lookup (I13).** \`create-profile\` answers 500 \`{"error":"server_error"}\` when its status lookup (\`public.managed_profile_status(uuid)\`) fails; the integration test provokes that by revoking \`service_role\` EXECUTE for one test and re-granting afterwards, so no fault injection exists in the function.

### 3.7 Handover (STORY-065)`;

const s37 = `**Email binding (R13).** \`prepare-invite\` for an invite with a hash compares it with the hash of the verified Google email (\`invite_email_matches\`); a mismatch answers 400 \`invite_unusable\`, identical to an unknown token, writes no \`invite_claims\` row and gives no hint; a match goes on as before. A used invite still answers \`invite_used\`. The hash is cleared when the invite is used, when it is refused, and, if it expires unused, by the nightly purge. Details in 3.4.

### 3.8 View RLS (STORY-058)`;

const edits = [
  { old: '### 3.5 Age gate, About you', new: s34 },
  { old: '### 3.7 Handover (STORY-065)', new: s36 },
  { old: '### 3.8 View RLS (STORY-058)', new: s37 },
];

let text = readFileSync(file, 'utf8');
let failed = false;
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`FAIL: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const e of edits) text = text.replace(e.old, () => e.new);
process.stdout.write(`${check ? 'ok  ' : 'edit'} docs/testing/SLICE3_ACCEPTANCE.md (${edits.length} changes)\n`);
if (!check) writeFileSync(file, text);
process.stdout.write(check ? 'Found once each. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
