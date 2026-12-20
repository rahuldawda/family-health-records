# Security review: PR #19, slice 4 S4-4 (STORY-101, withdrawing a managed person's consent, 7-day undo)

Reviewer: security-engineer · 20 Dec 2026.

Reviewed branch `feat/s4-4-consent-withdrawal` at `45a141b`, which includes `c273243` (activity log visibility) and `6a4c33e` (undo payload):
- migrations `20261220190000_slice4_consent_withdrawal.sql`, `20261220200000_slice4_withdrawal_reads.sql` and `20261220210000_slice4_withdrawal_activity_visibility.sql`;
- Edge Functions `withdraw-consent`, `undo-consent-withdrawal`, `withdraw-consent-preview` and `list-withdrawn-profiles`, and `_shared/authed.ts`;
- the client changes in `packages/core`, `apps/web` and `apps/mobile`;
- `docs/adr/ADR-003-addendum-slice4-consent-withdrawal.md`.

## Verdict

**CHANGES REQUESTED.** One High finding (H2): the withdrawal can be reversed through a handover invite, with no 7-day limit and no fresh
managed consent. The rest is Low or informational.

## How it was checked

All 13 migrations were applied to a throwaway `supabase/postgres:17.12.0.009` container with a unique name, no published port and 768 MB of
memory. The container was removed afterwards. Two changes were made to suit the bare image:
- `auth.uid()` was changed to read `request.jwt.claims`, as the CLI stack does;
- a stub `auth.identities` table was added.

These pgTAP files pass there:

| File | Checks |
| --- | --- |
| `STORY-101_withdraw_managed_consent` | 100 |
| `STORY-101_withdraw_backend` | 54 |
| `STORY-101_withdraw_activity_visibility` | 13 |
| `STORY-070_activity_log` | 47 |
| `STORY-058_rls_all_tables` | 5 |

`STORY-065_handover` fails only because of the stub identities table. The probes below ran as `service_role` and, through the fixture's
`act()`, as `authenticated`, on the shared RLS fixture plus a synthetic account. All data was synthetic. Not run here: the Edge Functions
under `supabase functions serve`, and the contract and UI suites. CI covers them.

## The points asked about

| Point | Result |
| --- | --- |
| Definer functions: empty `search_path`, grants, fixed error words | Yes, for all five new functions and the new helper. `withdraw_managed_consent`, `undo_managed_consent_withdrawal`, `withdraw_managed_consent_preview` and `list_withdrawn_managed_profiles` can be executed by `service_role` only. `app.managed_consent_target` can be executed by its owner only. The functions raise only `not_found`, `forbidden`, `invalid_target`, `not_withdrawn`, `undo_expired` and `consent_missing`, with an empty DETAIL. One check-constraint path is still reachable: see L15. |
| Who may withdraw | The owner, any caregiver, or a recorder whatever their role now (`managed_consent_target`, lines 37-42). Probed: M was refused with `forbidden`; C, demoted to viewer, could withdraw as the recorder; O2 got `not_found`. |
| Who may see and undo | Undo is limited to the owner and `managed_by` (lines 115-118). Visibility is the unchanged `app.managed_profile_visible` (STORY-058 cell 14). After a withdrawal M and V get 0 rows; O and C still see the profile. Note L18 on a creator who has been demoted. |
| 7-day window on the server | Yes. `p_now >= withdrawn_at + 7 days` raises `undo_expired` (line 124). The Edge Function does not pass a clock, and `strictBody` refuses any extra key, so a client cannot send `p_now`. Probed at t + 10 days: `undo_expired`. Only `service_role` can inject a clock: see I18. **But the window can be bypassed: see H2.** |
| Undo writes a fresh record | Yes. It inserts a new row with the same kind, capacity and text version, recorded by the person who undoes it, with method and attestation checked first. The old row keeps `withdrawn_at`. |
| Activity entries are ids only | Yes. They hold actor, group, `profile_id` and `consent_record_id`; nothing else is set. The new policy (c273243) hides `consent_withdraw` and `consent_undo` entries from everyone except the owner and the creator. Probed: O and C read the entry, while M, V and O2 do not. Other entries about the profile stay visible: see L17. |
| What a withdrawn profile hides through RLS | `profiles`, and through it `documents`, `document_pages` and `lab_values` (STORY-101_withdrawn_documents, which runs once S4-3 is merged). Open handover invites are deleted. Also see L17. |
| Edge Functions: JWT and service_role | They follow the slice 3 pattern. Auth verifies the bearer (`userIdOf`), and only the user id is passed, as `p_actor`, to a `service_role` RPC. Switching to the caller's JWT would not stop rows being logged. The writes happen inside SECURITY DEFINER functions, so the current user at the moment of a constraint failure is the owner, `postgres`, which has BYPASSRLS. Postgres therefore includes "Failing row contains" either way. The rule from the S4-3 review still applies: validate before any check constraint. One path is not validated (L15). |
| CORS, WEB_ORIGIN | CORS is `*` from `_shared/invite.ts`, for bearer tokens with no cookies, so there are no ambient credentials and no CSRF. `WEB_ORIGIN` is used only to build invite links and is not needed here. See I19. |
| Rate limits | None on the four functions or the SQL. See L16. |
| No personal data in responses or logs | Responses hold ids, dates, booleans and fixed codes only. The functions call no `console.*`, and `authedPost` returns a bare 500. The client diff adds no logging, storage or analytics. It reads `relationship` (already readable under RLS), and the person's id appears in the web path `/family/person/<uuid>` (an id, not personal data). |

## Findings

### H2 (High): a handover invite revives a withdrawn profile after the undo window and skips the deletion

`20261220140000_slice3_handover.sql:39-41` (`create_invite`) and `:120-124` (`redeem_invite`, the claim branch) check only that the profile is in
the family and has no account. Neither checks that its managed consent is live. AC8 deletes the invites that are open at withdrawal time, but
nothing stops a new one.

Probed on the fixture:
1. O withdrew P_X at t.
2. At t + 10 days, `undo_managed_consent_withdrawal` answered `undo_expired`.
3. In the same state, `create_invite(..., claim_profile_id = P_X, t + 10d)` returned an invite id.
4. `redeem_invite` with a matching claim succeeded. P_X now had the new account's id.
5. M could read P_X again, with its documents through RLS.
6. `list_withdrawn_managed_profiles` no longer listed P_X. Its filter is `account_id is null`, so S4-10's deletion would not pick the profile up.

Impact:
- The withdrawal that the agreed texts promise ("hidden from the family and the information is deleted", CONSENT.md 4.1, OD-012) can be
  reversed by one owner action at any time before the deletion runs, including after the 7-day window that AC10 and AC12 set.
- No fresh managed consent is recorded and no `consent_undo` entry is written.
- The owner chooses the email the invite is bound to (R13), so the account that receives the profile need not be the person's own. A
  compromised owner session (THREAT_MODEL actor) gets a lasting copy that the deletion job skips.
- During the 7 days, the same path also skips the undo rules (method and attestation).

Fix (this PR):
- Add a definer helper with an empty `search_path`, executable by nobody, for example `app.managed_consent_live(p_profile uuid)`. It is true
  when a live `managed_adult` record exists, or when the profile is approved and a live `parental` record exists. This is the same
  expression as in `managed_profile_visible`.
- `create_invite`, claim branch: also require `app.managed_consent_live(p.id)`, otherwise `handover_invalid`.
- `redeem_invite`, claim branch: the same, otherwise `handover_invalid`. Or answer `invite_unusable`, so that it matches AC8 and does not reveal
  the state.
- pgTAP (qa-lead):
  - withdraw, then `create_handover_invite` gives `handover_invalid`;
  - an invite inserted directly for a withdrawn profile cannot be redeemed;
  - after an undo, a handover works again.
- S4-10: `process-deletions` should select profiles by their withdrawn consent, not by `account_id is null`, so a profile that was handed over
  in some other way is not skipped silently. If such a profile turns up, log the count only.

### L15 (Low): one check-constraint path logs the whole consent row

`20261220190000_slice4_consent_withdrawal.sql:74`: `update ... set withdrawn_at = p_now`. If `p_now` is earlier than the live record's
`granted_at`, `consent_records_withdrawn_after_granted` fails. Because the function runs as `postgres` (BYPASSRLS), the error carries "Failing
row contains (id, account_id, subject_profile_id, parental, parent, parental-2ce4c48d, button, null, granted_at, withdrawn_at)", and the
Postgres log records it. That is ids, the kind (it shows the subject is a child) and dates. Probed with an earlier `p_now`.

How it is reached without an injected clock: an undo (T1) and a withdrawal (T2) race for the same profile. If T2's transaction starts before
T1's, T2 waits on the `for update` lock and then re-reads the new record. T1's `now()` is then later than T2's, and T2 fails with 23514, which the
caller sees as a 500. The window is small, but nothing else stops it.

Fix: `set withdrawn_at = greatest(p_now, granted_at)`, as `withdraw_my_consent` already does
(`20261219130100_slice2_functions_policies.sql:259`). Return the stored value as `t`.

### L16 (Low): no rate limit on withdraw and undo

Each withdraw and undo cycle adds one `consent_records` row and two `activity_log` rows. Probed: 200 cycles by the owner gave 201 records and
400 entries, with no limit. This is the same database-filling risk as the S4-3 review's M4 and slice 3's L10. Withdraw is also open to every
caregiver.

Fix: after every other check in both functions, call
`public.rate_limit_hit(sha256(convert_to('consent_withdraw:' || p_actor::text, 'UTF8')), 20, 3600, p_now)` and raise `rate_limited`. Use
`consent_undo:` as the prefix for undo. `rate_limited` is already mapped to 429. The read-only functions need no limit.

### L17 (Low): the other activity entries of a withdrawn profile remain readable by every member

The new policy hides only the two consent actions. Entries with the withdrawn profile's `profile_id`, or with one of its `document_id`s, stay
readable by M and V during the 23 days. Examples: `view`, `upload`, `handover`, and later S4-7/S4-8 entries. Probed: M still read a `view`
entry for P_X. They are ids only, and the profile name no longer resolves for them, so the exposure is small. Still, AC6 says "0 rows for the
profile ... in every profile-scoped table", and the consent text says "hidden from the family".

Fix (team lead to decide, because it changes STORY-070): extend the policy with
`and (profile_id is null or profile_id in (select p.id from public.profiles p))`, which uses the caller's own RLS on profiles. Do the same for
`document_id` once S4-3 is merged.

### L18 (Low, question for the team lead): a creator who has been demoted can still undo

Undo allows `managed_by = actor` whatever the actor's role is now (`20261220190000_slice4_consent_withdrawal.sql:115`). Probed: C was demoted to
viewer, withdrew P_K2 as the recorder, and then undid it. The undo recorded a fresh parental consent as a viewer, which made the child visible
to the whole family again. Creating a profile needs the owner or a caregiver (`create_managed_profile`), and AC10 says "as at creation". If the
owner demoted C to take that authority away, undo gives it back.

Options:
- (a) Keep it as decided ("the owner and the creator").
- (b) Allow undo for the owner, or for `managed_by` while their role is owner or caregiver.

**Recommendation: (b)**. A demoted creator would still see the profile, through `managed_profile_visible`, but could not reverse the
withdrawal.

## Informational

- **I16:** `withdraw_managed_consent_preview` answers for a profile that is already withdrawn. It gives the dates of a new withdrawal, not the
  real ones. The UI does not show it in that state, but `invalid_target` or `not_live` would be clearer.
- **I17:** `app.can_read_consent_entry` (`20261220210000_slice4_withdrawal_activity_visibility.sql:10-22`) is SECURITY DEFINER and STABLE, with an
  empty `search_path`. Anon has no execute; authenticated does. The policy keeps `group_id = my_group_id()`, so it is correct.
  - As a direct call, the owner branch returns true for any id, including another family's profile. Probed: O2 on P_X gave `true`.
  - It reveals nothing: the answer does not depend on the id.
  - For a non-owner it is true only for profiles they created in their own family.
  - The header comment ("answers only inside the caller's own family") is slightly loose. Optionally, add the `group_id` condition to the
    owner branch too.
- **I18:** `p_now` is a parameter that only `service_role` can set. An injected past clock would reopen undo. The Edge Functions never pass
  it. Keep it that way, and do not add `p_now` to any request body. `purge_activity_log` has a guard against future clocks; a similar guard is
  not proposed, because the tests inject past times.
- **I19:** CORS `*` is acceptable for bearer-only endpoints (ASVS v4 14.5.3 asks for an allowlist when there are credentials). Hardening for
  later: answer only `WEB_ORIGIN`, and allow requests that carry no `Origin` (the Android app).
- **I20:** lock order. Withdraw locks the profile, then deletes invites. `redeem_invite` locks the invite, then the profile. If both run at
  once, Postgres detects a deadlock (40P01) and one of them fails with nothing half-done. The DETAIL names tuples, not values. This is
  acceptable; the app shows "Nothing was changed".
- **I21:** after a withdrawal, a repeat call by someone who may withdraw but can no longer see the profile (C2, or a recorder who is now a
  member) returns the original dates. This reveals when the profile was withdrawn to someone who already knows its id. Acceptable.
- **Retention note for S4-10:** `consent_records.account_id` has `on delete cascade`. If the recorder deletes their account (STORY-088), the
  managed profile's consent rows go with it. The profile then becomes `invalid_target` for withdraw and undo, and `list_withdrawn` no longer
  lists it. This is outside this PR. Track it with the retention question that is open in DATA_INVENTORY section 4.

## Required before merge

1. H2: a live-consent check in the claim branches of `create_invite` and `redeem_invite`, with pgTAP cells.
2. L15 and L16: small changes to the same migration. Strongly recommended in this PR.
3. L17 and L18: team-lead decisions. If deferred, record them in TRACEABILITY.

## Re-check at `acfb339` (20 Dec 2026)

**Verdict: APPROVED.** H2 and L15 to L18 are fixed (commit `018d6a3`, migration `20261220220000_slice4_withdrawal_handover_guard.sql`, and
edits to 190000 and 210000). One new Medium, M6, is a condition for S4-10. It does not block this PR, because nothing can reach it until
STORY-088's account deletion exists.

How it was checked: a fresh throwaway `supabase/postgres:17.12.0.009` container (unique name, 768 MB, no published port), removed afterwards.
All 14 migrations were applied.
- **Pass:** STORY-101 (managed_consent 100, backend 54, activity_visibility 13, hardening 37), STORY-065_handover (59) and handover_email (62),
  STORY-100_handover_refusal (45), STORY-067 (82), STORY-070 (47), STORY-064 (133), STORY-092 (89), STORY-058 (62).
- **Skipped:** STORY-101_withdrawn_documents, as designed, until S4-3 is merged.
- **Environment only:** STORY-065_profile_delete_audit_purge and STORY-100_age_gate/security_pr3 error, because the bare image lacks
  `auth.sessions` and `audit_log_entries.ip_address`. The backend reports them passing on the real stack.

| Finding | Result |
| --- | --- |
| H2 | After a withdrawal, `create_invite` for the profile answers `handover_invalid`, also at t + 10 days. An invite inserted directly after the withdrawal cannot be redeemed (`invite_unusable`), and the profile keeps `account_id` null. The helper `app.managed_consent_live` is SECURITY DEFINER with an empty `search_path`; nobody can execute it, `service_role` included. The redeem check runs after the profile is locked `for update`, so a redeem that waited on a withdrawal sees the withdrawal. |
| H2, the narrowing | Sound for every state that can be reached today. A withdrawn profile always keeps its withdrawn record, because records are never deleted on this path, so "has records and none is live" covers it. Not blocking the founder's pre-made profile (no record) or a waiting child (live record, then `under_18`) is right. The one gap is M6. |
| L15 | A clock earlier than `granted_at` now stores `withdrawn_at = granted_at` and answers normally, with no 23514 and no row in any error. The activity entry uses the stored time. Undo's `greatest(p_now, withdrawn_at)` keeps `granted_at` in order. |
| L16 | Probed: 20 withdraw and undo cycles in an hour succeed, and the 21st withdrawal answers `rate_limited`. It comes after every other check, and the raise rolls the count back. |
| L17 | Dropped by the team lead, accepted as Low (STORY-071 AC5: an entry about a profile the reader cannot see is shown without the name, so the name stays protected). Only `consent_withdraw` and `consent_undo` entries are hidden (H1). Condition: entries with a `document_id` (S4-7, S4-8) stay ids-only, and the activity screen never resolves a name from cached or offline data. |
| L18 | Probed: C, demoted to viewer, gets `forbidden` on undo; C as caregiver can undo; the owner still can. |

Editing migrations 190000 and 210000 in place is fine only because they have never been applied to the hosted project. Once this PR is
merged, they are forward-only.

### M6 (Medium, a condition for S4-10): deleting the recorder's account erases the withdrawal

`consent_records.account_id` is `on delete cascade` (`20261219130000_slice2_accounts_invites_consent.sql:48`). Probed: C recorded P_X's consent;
O withdrew it; then C's account was deleted, which is the STORY-088 path. P_X was left with 0 managed records. After that:
- `app.managed_consent_live` answers true, so `create_invite` for P_X succeeded;
- `list_withdrawn_managed_profiles` no longer listed P_X;
- S4-10's selection "by withdrawn consent" would not find P_X, so it would never be deleted.

The same cascade on a live consent leaves a managed profile with no consent record, which the owner can then hand over.

This cannot happen today. The only account deletion, the under-18 refusal in `save_about_you`, removes accounts that never passed the age gate,
and such accounts cannot record managed consent (`app.group_of` requires the gate). It becomes reachable with STORY-088 in S4-10.

Fix, in S4-10 before STORY-088 ships. Pick one:
- (a) Record the withdrawal on the profile, for example `profiles.consent_withdrawn_at`, set by withdraw and cleared by undo. Use it in
  `managed_consent_live` and in the S4-10 selection.
- (b) Keep subject-scoped consent records when their recorder is deleted: `on delete set null` on `account_id` for rows with
  `subject_profile_id`. This needs the open retention decision in DATA_INVENTORY section 4.
- (c) Have delete-account first deal with the managed profiles whose only managed records belong to that account.

Recommendation: (a). It does not depend on the retention decision. Add a pgTAP cell: withdraw, delete the recorder's account, and then the
profile is still not handover-able and is still deleted by t + 23 days.
