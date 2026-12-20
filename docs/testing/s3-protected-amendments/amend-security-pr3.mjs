#!/usr/bin/env node
// Edit to the PROTECTED page docs/testing/SLICE3_ACCEPTANCE.md after the security review of slice 3 PR 3 (docs/security/reviews/slice-3-pr3.md), prepared by the
// qa-lead on 20 Dec 2026: H1 (Auth's audit log joins the AC8 "nothing kept" list), M2 (an under-18 founder's profile is deleted; compliance agreed) and L8
// (the age gate helper for clients answers about the caller only). Exact text replacements; each old text must occur exactly once or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-security-pr3.mjs --check
//   node docs/testing/s3-protected-amendments/amend-security-pr3.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../SLICE3_ACCEPTANCE.md');
const check = process.argv.includes('--check');
const edits = [
  {
    old: 'no trace in `auth.users`, `auth.identities`, `accounts`, `profiles`, `memberships`, `consent_records`, `invite_claims`, `activity_log`;',
    new: 'no trace in `auth.users`, `auth.identities`, `auth.audit_log_entries` (rows whose `payload->>\'actor_id\'` is the account: GoTrue writes the email, the Google name and the IP address there and nothing cascades), `accounts`, `profiles` (for a founder: the profile itself), `memberships`, `consent_records`, `invite_claims`, `activity_log`;',
  },
  {
    old: 'Clear `used_by` and set `refused_reason` on the invite first for the same reason.',
    new: 'Clear `used_by` and set `refused_reason` on the invite first for the same reason. **Auth\'s audit log (security review H1, 20 Dec 2026):** delete the account\'s rows in `auth.audit_log_entries` (`payload->>\'actor_id\' = p_account_id::text`) before deleting the auth user; there is no foreign key, so nothing else removes the email, name and IP address kept there. `remove_orphan_auth_users` (slice 2) does the same for every orphan it removes. Tests: `STORY-100_security_pr3.test.sql` and `STORY-100.audit-log.int.test.ts`. **Founder (M2, compliance agreed 20 Dec 2026):** a profile with no manager (`managed_by` null: the one made at redeem for this account, or the pre-made bootstrap profile of a founder) is deleted, so no name remains. **Client helper (L8):** `app.age_gate_open(uuid)` answers for any account id and is not executable by `authenticated`; the `memberships` policy uses `app.my_age_gate_open()`, which takes no argument and is about the caller only.',
  },
  {
    old: 'Only a profile created at redeem for this account is deleted.',
    new: 'Only a profile with no manager is deleted (the one made at redeem for this account, and a bootstrap founder\'s pre-made profile, M2).',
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
process.stdout.write(`${check ? 'ok  ' : 'edit'} docs/testing/SLICE3_ACCEPTANCE.md (${edits.length} changes)\n`);
if (!check) writeFileSync(file, text);
process.stdout.write(check ? 'Found once each. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
