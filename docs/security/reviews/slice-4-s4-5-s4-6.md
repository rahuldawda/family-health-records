# Security review: PR #26 (S4-6, STORY-069, the owner removes a member) and PR #27 (S4-5, STORY-068, leave with the owner's approval)

Reviewer: security-engineer · 20 Dec 2026.

Reviewed:
- PR #26: `feat/s4-6-remove-member-be` at `baa0f32`, diffed against `origin/feat/s4-3-documents-schema`. The files are:
  - `backend/supabase/migrations/20261221010000_slice4_remove_member.sql`;
  - `functions/remove-member`;
  - `packages/core/src/group-guard.ts`;
  - the tests and the README.
- PR #27: `feat/s4-5-leave-be` at `13b47d8`, diffed against `origin/feat/s4-6-remove-member-be`. The files are:
  - `20261221020000_slice4_leave.sql`;
  - `functions/request-leave` and `functions/decide-leave`;
  - `_shared/authed.ts` (two new codes);
  - `scripts/ci/restore-fixture.sql`;
  - the tests.
- For the interactions: S4-4 at `742150d` (`feat/s4-4-consent-withdrawal-be`, PR #19) and S4-7's `sign-download` and `complete-upload`
  (`feat/s4-7-storage-links-be`).

## Verdicts

| PR | Verdict | Why |
| --- | --- | --- |
| #26 (S4-6) | **APPROVED** | No High or Critical. The move is correct, and access ends at once in both directions. Two Medium findings (M5, M6) are design consequences of the working assumptions B-Q6 and B-Q15: the team lead decides them, and they should be settled before release. L21 to L24 are small fixes. |
| #27 (S4-5) | **APPROVED** | No High or Critical. RLS, the actor checks, the 5-a-day limit and the trigger hold. L19 (a deadlock that aborts cleanly) and L20 (retention) are small fixes. M5 and M6 apply here too, because both PRs share the move. |

## How it was checked

All 17 migrations were applied, in timestamp order, to a throwaway `supabase/postgres:17.12.0.009` container:
- the 15 migrations on `feat/s4-5-leave-be`, which include S4-6;
- S4-4's four migrations from `742150d`, so that the merged state was tested.

The container had a unique name, no published port and 768 MB of memory, and was removed afterwards. Two changes were made to suit the
bare image, as in the S4-4 review:
- `auth.uid()` was changed to read `request.jwt.claims`;
- a stub `auth.identities` table was added.

These pgTAP files pass there:

| File | Checks |
| --- | --- |
| `STORY-069_remove_member` | 55/55 |
| `STORY-068_leave` | 74/74 |
| `STORY-058_rls_all_tables` | 5/5 |
| `STORY-058_rls_view_documents` | 31/31 |
| `STORY-062_rls_admin` | 101/101 |

`STORY-070_activity_log` fails one check, the column list, only because S4-4 adds `consent_record_id`. S4-4's branch updates that test, so this
is not a finding.

The probes below ran as `service_role` and, through the fixture's `act()`, as `authenticated`. They used the shared fixture and synthetic
data only. The race used two concurrent sessions on committed fixture data. `group-guard.ts` was run under Node with strip-types. Not run here:
the Edge Functions under `supabase functions serve`, the `.int` suites and the e2e specs. CI covers them.

## The points asked about

### 1. `app.move_member_to_new_group` (`20261221010000_slice4_remove_member.sql:13-46`)

| Point | Result |
| --- | --- |
| What moves | The person's membership: `group_id` changes to the new group and `role` becomes `owner`. Their own profile (`own_profile_id`) moves, with `managed_by` cleared. Documents, pages and values are keyed by `profile_id` and carry no `group_id`, so they follow the profile; nothing is copied. A handover profile is the person's own and goes with them (S4-Q4). Every document on the profile moves, whoever uploaded it, the trash included. |
| What stays | Documents the person uploaded for other profiles stay, with `uploaded_by` unchanged. Activity entries stay in the old group. Invites the person created stay open (L22). Their consent records about other profiles stay (M5). |
| Managed profiles they created | These stay in the old group with `managed_by` = the leaver. Every check that reads `managed_by` is scoped to the caller's own group: `managed_profile_visible`, `can_read_consent_entry`, `list_withdrawn_managed_profiles` and S4-4's undo (`group_of`). Probed: a removed C reads none of P_X, P_Y, P_K and P_K2. The leaver can no longer act for these people: see M5 and L24. |
| Consent records | The person's own `privacy_notice` and `family_visibility` records move with the account, because they are keyed by account. The records they gave for others stay live, and they can still read them but not withdraw them: see M5. The old owner can no longer read the leaver's own records (`in_my_group` is false). |
| Activity entries | All of them stay in the old group, with ids only. With S4-4's L17 rule, entries that name the moved profile become unreadable for everyone. Probed: before the move O read 1 `view` entry for P_M; afterwards O reads 0 and M reads 0. See I24. |
| Object keys unchanged | Safe in the MVP. On `feat/s4-7-storage-links-be`, `sign-download` and `complete-upload` read the row with the **caller's JWT** each time, so RLS decides at signing time. The link lives at most 300 s (`SIGNED_URL_TTL_SECONDS`, 1 to 300). The residual risk is a link signed just before the move, which works for up to 300 s; R2 and B2 presigned URLs cannot be revoked. Old-family members could have read `object_key` values, but a key is useless without the signing secret. v1.1: see I23. |
| Zero old-family rows afterwards | Yes, for profiles, documents, pages, values, memberships, `activity_log` and `groups` (pgTAP, 7 tables). The person still reads two of their own kinds of row that mention the old family: `consent_records` they recorded (ids, kind, dates; M5) and their own `leave_requests` rows (ids). The old family reads 0 of the moved profile's rows. |
| `move_failed` | Probed with a temporary NOT VALID check on `profiles` that the move violates. The caller got `move_failed` with an empty DETAIL, and the server log held no "Failing row". Without the handler the same failure carries "Failing row contains (..., Vik Viewer, 1990-07-04, ...)". The whole of class 23 is caught, including the profiles guard's 23514. No constraint in the schema is DEFERRABLE, so none is checked at COMMIT, outside the handler. Outside the handler sit the `activity_log` insert and the `leave_requests` update; their rows are ids and times only. |

### 2. `remove_member` and `decide_leave`

| Point | Result |
| --- | --- |
| Grants | Both functions, and `request_leave`, can be executed by `service_role` only. `app.move_member_to_new_group` and `app.leave_requests_on_move` can be executed by nobody (probed: `service_role` false, `authenticated` false). All are SECURITY DEFINER with an empty `search_path`, and raise fixed words only. |
| Actor checks | Owner only. The actor's group comes from `app.group_of`, so a live-consent, age-confirmed owner is required. `remove_member` finds the target through `memberships` directly, so the owner can remove someone who withdrew consent or has not confirmed their age. |
| Check order | `remove_member`, lines 63-71: no group, then the target is not in the family (`not_found`), then the actor is not the owner (`forbidden`), then the target is the actor (`invalid_target`). `decide_leave`, lines 108-117: `not_found` for an unknown request or another family's, then `forbidden` (the requester included), then `not_pending`. Cross-family is 404 for every role. |
| Can the owner be removed, or remove themself? | No. A caregiver who tries to remove the owner gets `forbidden`. The owner removing themself gets `invalid_target`. The move also refuses an owner (line 31), as a second layer. |
| Races | Both functions lock the actor's and the target's membership rows in one statement, ordered by account id, as `change_member_role` and `transfer_ownership` do. Roles are read in a later statement, so READ COMMITTED gives a fresh snapshot after the lock:<br>- **transfer first:** the old owner is now a caregiver, so the call answers `forbidden`;<br>- **removal first:** the target is no longer in the family, so a role change or transfer answers `not_found`;<br>- **two removals at once:** the second is `not_found`, and it writes no entry.<br>`decide_leave` against `remove_member` on the same person can deadlock: see L19. |
| `owner_must_transfer` | `request_leave` refuses the owner before counting toward the limit. `decide_leave` refuses to approve a requester who has become the owner in the meantime; the owner can still decline. See I26. |

### 3. `leave_requests` (`20261221020000_slice4_leave.sql:7-55`)

| Point | Result |
| --- | --- |
| RLS | Enabled and forced. Clients have SELECT only, and anon has nothing. The requester reads their own rows from any group; the family's owner reads the family's rows. Probed after an approval: C reads 1 row and O reads 1. A caregiver, a viewer and O2 read none of the others. |
| 5 a day | Probed: the 6th new request in a day answers `rate_limited` (429). An ask while one is pending returns the same id before the counter is touched. A refused call rolls its increment back. The window is UTC days, and `purge_rate_limit_hits` keeps a window for exactly one day, so the count is not reset early. At a window boundary a person can make up to 10 requests; that is acceptable. |
| Trigger on a group change | `after update of group_id` with `old is distinct from new` deletes the account's **pending** rows. An approval sets its own row to `approved` before the move, so that row survives (pgTAP). The trigger function is definer, has an empty `search_path`, and nobody can execute it. The only writer of `memberships.group_id` is the move. |
| Retention of decided rows | Not implemented. DATA_INVENTORY row 15 says "leave requests 1 year": see L20. |

### 4. Edge Functions

The three functions `remove-member`, `request-leave` and `decide-leave` all follow the same pattern:
- `authedPost` gives 401 before anything else, and the actor is the verified session;
- `strictBody` takes exact keys, and ids must be UUIDs, otherwise 400;
- `p_now` is never passed;
- only known codes map to a status: `owner_must_transfer` and `not_pending` give 409, `rate_limited` gives 429, and `move_failed` or a
  deadlock gives a bare 500;
- responses are `{ok}`, `{request_id}` or `{status}`;
- no `console.*`, and a thrown error becomes a bare 500.

Nothing else is returned or logged.

### 5. `createGroupGuard` (`packages/core/src/group-guard.ts`)

- The wipe runs before the sign-out, and the sign-out runs even when the wipe fails.
- Offline means nothing is wiped.
- Nothing is logged or rethrown.
- A later sync after `left` does nothing.

Two gaps (L21):
- Two **concurrent** `sync()` calls both wipe and sign out. Probed: `['wipe','signOut','wipe','signOut']`.
- A read that throws because the session was refused (401) answers `offline`, so a revoked or deleted session never wipes. THREAT_MODEL 6.6
  and D11 say the wipe runs on 401 as well.

The guard has no consumer in `apps/mobile/src` yet: see I27.

### 6. Interactions with S4-4 and S4-3

- **The moved person and the old family's data.** Nothing found that lets them keep reading it. The remaining paths are their own
  `consent_records` and `leave_requests` rows, which hold ids and dates (M5).
- **The old family and the moved person's data.** Nothing found that lets them keep reading it after the move. Signed links run out within 300 s.
  Cached copies are not a concern: the offline cache holds only each member's own profile (THREAT_MODEL D2 and D11), so no other phone holds
  the moved profile.
- **A withdrawn profile in the old family** has no account, so it never moves. If its creator leaves, only the owner can see it or undo
  it, and S4-10 still deletes it.
- **A removed caregiver's open upload.** If a caregiver was uploading to the moved profile, the row moves. `complete-upload` then answers 403 for
  them, because `can_i_write_document` runs under their JWT. The nightly expiry removes the row.
- **A concurrent insert by the remover**, racing the move, can land one document on the moved profile. Its `upload` entry goes into the old
  group. This is harmless.

## Findings

### M5 (Medium, both PRs; decision D1): a leaver loses control of the consent they gave for the people they leave behind

`20261221010000_slice4_remove_member.sql:35-39` moves only the person's own profile. The managed adults and children they created stay in the old
family. The visibility of those profiles still rests on a `managed_adult` or `parental` record whose `account_id` is the leaver. S4-4's
`app.managed_consent_target` (`20261220190000_slice4_consent_withdrawal.sql:34`) requires the profile to be in the actor's family.

Probed: C was removed. Afterwards C:
- still reads the 4 consent records C gave for G1 profiles (`managed_adult`, `managed_adult`, `parental`, `parental`: subject id, kind,
  dates, and later the old family's own withdrawal time);
- gets `not_found` from `withdraw_managed_consent` for P_K, C's own child.

Impact:
- A parent who is removed or leaves cannot withdraw consent for their own child's health data. That data stays visible to the old family under
  the parent's consent. Removal by the owner in a family conflict is exactly this case. DPDP s.6(4) and CONSENT.md 4.1 require withdrawal to be
  as easy as giving consent.
- The old family keeps processing on a consent given by someone who is no longer part of it.
- The leaver keeps reading metadata about people in a family they are no longer in (ids, kinds, dates).

Options:
- **(a)** Keep as is, the literal B-Q6 working assumption. Record the gap, and let the leaver ask the old owner.
- **(b)** Let a consent **recorder** withdraw from outside the family: withdraw only, never read the profile or undo. In S4-4's
  `managed_consent_target`, allow `exists (select 1 from consent_records c where c.subject_profile_id = p_profile and c.account_id =
  p_actor and c.kind in ('managed_adult','parental'))` without the group match, with the same `not_found` otherwise. Hide those records from the
  recorder's own reads (`consent_records_select_own` and `subject_profile_id is null or` the profile is visible), apart from a minimal "you
  gave consent for N people" count.
- **(c)** A child with a live parental record by the leaver goes with the parent, or the move is refused with a fixed code until the owner
  re-records consent (a new protected cell; the owner decides B-Q6).

**Recommendation: (b) now**, as a small S4-4 follow-up with qa-lead cells. Put (c) to the owner as part of B-Q6: "when a parent leaves, do their
children go with them?" The protected tests pin only where the managed profiles go, so (b) does not conflict with them.

### M6 (Medium, both PRs; decision D2): a removed person becomes an owner who can invite others

The move makes the person `owner` of a new group (`:34`, `:39`). This is the first path, other than the bootstrap script, that creates a group
and an owner. Probed: right after removal, M's `create_invite` for the new group succeeded.

Removal is the case where the family has stopped trusting someone. That person now holds an owner seat on the same free-tier project:
- the 0.5 GB database;
- R2's 10 GB, then B2;
- the auth quotas.

They can invite anyone, up to 20 open invites at a time with no lifetime limit. Each new account gets its own 50-documents-an-hour allowance.
The invite-only gate still holds technically (every sign-up needs an invite), but the family's $0 capacity is now shared with a group the
owner has no control over.

Options:
- **(a)** Keep as is, the B-Q6 working assumption.
- **(b)** A group created by a move cannot create invites until the deployment owner allows it, for example with a
  `groups.can_invite boolean not null default true` that the move sets to false. `create_invite` and `create_handover_invite` then refuse
  with `forbidden`.
- **(c)** A deployment-wide cap in `redeem_invite`, for example 30 accounts and 5 groups, with a fixed code.

**Recommendation: (b) for removal, and (c) as a backstop for both routes.** An approved leave is a voluntary departure, so (a) is defensible
there if the owner prefers.

### L19 (Low, PR #27): `decide_leave` and `remove_member` on the same person can deadlock

The two functions take their locks in opposite orders:
- `decide_leave` locks the request (`20261221020000_slice4_leave.sql:109`), then the two memberships (`:112`);
- `remove_member` locks the memberships (`20261221010000…:65`), then the move's trigger deletes the pending request (`:48`).

Probed with two sessions. Postgres reported `deadlock detected`. The removal aborted cleanly and the approval went through. The DETAIL and the
log hold pids, xids and the two calls with ids only. Nothing was half done; the losing caller gets a 500.

Fix: make both functions take the memberships first. In `decide_leave`:
1. read the request without a lock to learn `account_id`;
2. lock the memberships;
3. then `select … for update` the request, and re-check `group_id = v_group` and `status`.

Optionally, add a pgTAP cell with `pg_temp` locks, or a comment explaining the order.

### L20 (Low, PR #27): decided `leave_requests` rows are kept forever

DATA_INVENTORY row 15 sets a one-year limit for leave requests. Nothing removes decided rows. After an approval, the old owner keeps the leaver's
account id, and the dates of the request and decision, for as long as the group exists.

Fix: in `purge_activity_log`, or in a sibling run by the same job, add
`delete from public.leave_requests where status <> 'pending' and decided_at < p_now - interval '12 months'`. Use the same future-clock guard.
Add a pgTAP cell for it.

### L21 (Low, PR #26): the guard can wipe twice, and never wipes on a refused session

`packages/core/src/group-guard.ts:26-38`.

First gap: the `left` flag is checked before the `await`, so two overlapping `sync()` calls (app resume plus a pull-to-refresh) both wipe and
sign out. Probed.

Second gap: every exception from `readGroupId` means `offline`. The port's adapter will usually be a Supabase call, which throws or errors on
401 or 403 too. A phone whose session was revoked, or whose account was deleted, then keeps its cache indefinitely. That contradicts
THREAT_MODEL 6.6 and D11 ("wipe on sign-out, deletion, 401 and removal").

Fix:
- keep one in-flight promise (`let running: Promise<GroupSyncResult> | null`), or re-check `left` after the `await`;
- have `readGroupId` answer `string | null | 'unauthorized'`, or document that an adapter must map 401 and 403 to `null`, and treat that
  answer as `left`.

qa-lead adds two unit cells: concurrent syncs wipe once, and a refused session wipes.

### L22 (Low, PR #26): invites the person created stay open in the old family

Only owners create invites, so this matters when a former owner, who has transferred ownership, leaves or is removed. Their open invites,
including handover invites, stay usable for up to 7 days. The person holds the links and can pass them to someone else. No function exists for
revoking invites, so the new owner cannot close them.

Fix: in the move, add
`update public.invites set expires_at = least(expires_at, now()) where group_id = v_old and created_by = p_target and used_at is null`.
The nightly `clear_expired_handover_emails` then clears the email hash of an expired handover invite. Also delete the
`invite_claims` of those invites.

### L23 (Low, PR #26, defensive): the move trusts `own_profile_id` and does not check that the profile moved

`:35-38` moves the profile only through `memberships.own_profile_id`, with `and group_id = v_old`, and ignores the row count. Probed with
`own_profile_id` set to null: the membership moved, but V's profile, documents included, stayed in G1, and G1's owner still read it. Today
every redeem path sets both values, so this state cannot be reached; but if it ever is, the move fails open.

Fix:
1. `update … where (id = v_profile or account_id = p_target) and group_id = v_old`;
2. then `if exists (select 1 from public.profiles where account_id = p_target and group_id = v_old) then raise exception 'move_failed'`.

### L24 (Low, PR #26): `managed_by` on old-family profiles keeps naming the leaver

This is harmless today, because every check that reads `managed_by` is scoped to the group (listed in section 1). But creator rights are
then anchored to someone outside the family:
- S4-4's undo for a caregiver who is the creator;
- the "creator always sees" branch;
- `list_withdrawn`.

When REQ-207 drops `memberships_account_id_key`, `group_of` is no longer single-valued, and these paths reopen.

Fix: in the move, add
`update public.profiles set managed_by = null where group_id = v_old and managed_by = p_target`. The owner branch keeps the owner's view and
undo, and no protected test reads `managed_by`. Decide this together with D1.

## Informational

- **I22:** `move_failed` maps to a bare 500 (it is not in `DB_STATUS`). That is acceptable. Optionally map it to 409 `try_again`, so the app
  can show "Nothing was changed". Keep the schema free of DEFERRABLE constraints on `profiles`, `memberships` and `groups`: a deferred
  check runs at COMMIT, outside the handler, and would log the row.
- **I23:** `ADR-encryption-readiness.md`, Flows, describes "Leaver takes own profile": re-wrap the DEKs, then rotate. Add the same text for
  **removal**. With object keys unchanged, old-group devices that kept wrapped DEKs and ciphertext could still decrypt the moved documents.
  For a hostile removal, the OPEN "re-encrypt" item should apply to the moved profile's documents: new object keys, then delete the old
  objects.
- **I24 (decision D3):** activity entries about the moved profile become unreadable for everyone once S4-4 is merged (probed). The person loses
  the history of who viewed their records (REQ-026), until the 12-month purge removes the entries. Options:
  - (a) leave as is and say so in the privacy text;
  - (b) the move re-homes entries with `profile_id` = the moved profile into the new group, so the person sees them; the ids of old-family
    actors are already known to the person.

  Recommend (b), but it can wait for a later slice.
- **I25:** someone who withdrew their own consent can still ask to leave. The owner then sees a `leave_requests` row with an account id they
  cannot resolve: the membership and profile are hidden from them under STORY-091 AC5. On approval, a `leave` entry becomes visible to the
  family. This is ids only and was deliberate (comment at `:67-69`). The UI needs a "a member" fallback for the name.
- **I26:** a pending request survives when its requester becomes the owner through a transfer. It cannot be approved, only declined. Optionally,
  `transfer_ownership` could delete the target's pending request.
- **I27:** AC2 is met at unit level only. Nothing in `apps/mobile/src` calls `createGroupGuard`. Track the wiring, with L21's fixes, in
  STORY-080.
- **I28 (nit, qa-lead):** the headers of `STORY-068_leave.test.sql` and `STORY-068.leave.int.test.ts` cite `SLICE4_ACCEPTANCE.md`; the
  section is in `SLICE4B_ACCEPTANCE.md`.
- **I29 (outside these PRs):** if a person who has not yet confirmed their age is removed and then answers FS-1 as under 18, `save_about_you`
  deletes their profile. If anyone uploaded documents to it, that delete hits `documents.profile_id on delete restrict` and the call fails
  with a 500 (ids only). The same is true without a move. Route it to S4-10 or the purge design.

## Decisions for the team lead

1. **D1 (M5):** recommend (b): a recorder may withdraw from outside the family, cannot read the profile, and the old records are hidden from them.
   Put "do children go with the leaving parent?" to the owner as part of B-Q6.
2. **D2 (M6):** recommend that a group created by a **removal** cannot invite until allowed, plus a deployment-wide account and group cap.
3. **D3 (I24):** recommend re-homing the moved profile's activity entries to the new group (later slice).

## Required or recommended before merge

- Neither PR is blocked.
- PR #27: L19 and L20 are small; fix them in this PR if possible.
- PR #26: L21 to L23 are small; fix them in this PR if possible. L24 goes with D1.
- M5 and M6 need decisions D1 and D2 before release. Record them in TRACEABILITY if they are deferred.
