#!/usr/bin/env node
// Edits to PROTECTED files after the security review of slice 3 PR 1 and PR 2 (docs/security/reviews/slice-3-pr1-2.md), prepared by the qa-lead on 20 Dec 2026.
//  1. docs/testing/SLICE3_ACCEPTANCE.md sections 3.2, 3.3, 3.4: the L3 wording (service_role has SELECT and INSERT only), L4 (invalid_now), M1 (a live target),
//     L1 (lock order), L5 (the two limits and their statuses), L6 (Cache-Control: no-store).
//  2. backend/supabase/tests/STORY-070_activity_log.test.sql: the retention check passes p_now = 2026-12-20 10:00 UTC, which L4 refuses until that moment has
//     passed (the real clock on 20 Dec 2026 is earlier). The test is moved one day back, every date with it, so it no longer depends on the clock.
// Each old text must occur exactly the stated number of times or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-security.mjs --check   # verify only
//   node docs/testing/s3-protected-amendments/amend-security.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const DOC = 'docs/testing/SLICE3_ACCEPTANCE.md';
const T070 = 'backend/supabase/tests/STORY-070_activity_log.test.sql';
const edits = [
  { file: DOC, times: 1,
    old: '`service_role` insert, update, delete (the retention function deletes). No client TRUNCATE.',
    new: '`service_role` SELECT and INSERT only: no UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER (the log is append-only; Supabase\'s default privileges hand `service_role` everything on a new table, so the migration revokes it and grants back the two; the retention function is `SECURITY DEFINER` and deletes as the table owner, so it needs no grant). Nobody but the table owner and a superuser can TRUNCATE (security review L3; `STORY-062_admin_security.test.sql`).' },
  { file: DOC, times: 1,
    old: 'deletes `at < p_now - interval \'12 months\'`, returns the count.',
    new: 'deletes `at < p_now - interval \'12 months\'`, returns the count; a `p_now` more than 5 minutes after `now()`, or null, is refused with P0001 `invalid_now` and deletes nothing (L4).' },
  { file: DOC, times: 1,
    old: 'A transfer demotes the actor before it promotes the target',
    new: '**The target must be live (security review M1, 20 Dec 2026):** after `forbidden`, `app.group_of(p_target)` must be the actor\'s group (consent not withdrawn; from PR 3 the age confirmed), else `invalid_target`, for both functions; nothing changes and nothing is logged. A target in another family is still `not_found` and a non-owner still gets `forbidden` first. **Lock order (L1):** both memberships are locked in one statement in a fixed order (`order by account_id for update`) before any check, so a transfer and a role change cannot deadlock (a `40P01` would be a 500). A transfer demotes the actor before it promotes the target' },
  { file: DOC, times: 1,
    old: 'one `invite` entry in the same transaction.',
    new: 'one `invite` entry in the same transaction. **Limits (security review L5, team lead 20 Dec 2026):** after those checks, at most 20 invites an hour per account (P0001 `rate_limited`; a fixed window on `p_now`, keyed by an HMAC of the account through `rate_limit_hit`, so no account id is stored) and at most 20 open invites per group (unused and not expired at `p_now`; P0001 `too_many_open_invites`). A refused call writes nothing and logs nothing, and `forbidden`, `not_found`, `invalid_role` and `adult_not_confirmed` come before the limits. Tests: `STORY-066_invite_limits.test.sql`, `STORY-066.create-invite-security.int.test.ts`.' },
  { file: DOC, times: 1,
    old: 'handover: 409 `handover_invalid`, 403 `under_18`.',
    new: 'handover: 409 `handover_invalid`, 403 `under_18`; limits: 429 `rate_limited`, 409 `too_many_open_invites`.' },
  { file: DOC, times: 1,
    old: 'stores only its SHA-256, and logs neither the token nor the hash nor the link.',
    new: 'stores only its SHA-256, and logs neither the token nor the hash nor the link. Every response of `create-invite` carries `Cache-Control: no-store` (the 200 holds a bearer secret, security review L6).' },
  // STORY-070: no dependence on the real clock (L4 refuses a p_now in the future)
  { file: T070, times: 2, old: "public.purge_activity_log('2026-12-20 10:00:00+00')", new: "public.purge_activity_log('2026-12-19 10:00:00+00')" },
  { file: T070, times: 1, old: "'2025-12-20 10:00:00+00'::timestamptz - interval '1 second'", new: "'2025-12-19 10:00:00+00'::timestamptz - interval '1 second'" },
  { file: T070, times: 1, old: "'2025-12-20 10:00:00+00'::timestamptz + interval '1 day'", new: "'2025-12-19 10:00:00+00'::timestamptz + interval '1 day'" },
  { file: T070, times: 1, old: "'join', '2026-12-19 10:00:00+00');\nset local role service_role;", new: "'join', '2026-12-18 10:00:00+00');\nset local role service_role;" },
];

let failed = false;
const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
const results = [];
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== e.times) { process.stderr.write(`FAIL ${file}: expected the old text ${e.times} time(s), found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
    text = text.split(e.old).join(e.new);
  }
  results.push([file, text, list.length]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text, n] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file} (${n} changes)\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'All old texts found as expected. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
