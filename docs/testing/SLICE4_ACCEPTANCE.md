# Slice 4 acceptance contract (PRs S4-1 to S4-4)

Owner: qa-lead. Written 20 Dec 2026, before any code, from the stories on `s4/stories` (TRACEABILITY "Slice plan") and the approved designs (`docs/design/reviews/slice-4-design.md`). Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit, weaken or delete the tests: ask qa-lead and the team lead.

How to run: `.test.ts(x)` need no network and no Docker. pgTAP: `supabase test db` (the files run inside one transaction and roll back; synthetic people only). `.int.test.ts` need the stack, the functions server and the stand-in (CI job `functions`). Playwright: `pnpm e2e:web`. Maestro files are unrun until an emulator is available. Every test name carries its STORY id. Each section below is owned by one PR; only that PR's section is filled on its branch.

## S4-1 Choose Calm or Standard (STORY-072 AC1-6)

PENDING-S4-1

## S4-2 The Calm three-tab shell (STORY-073 AC1, 3, 4)

PENDING-S4-2

## S4-3 The documents tables (STORY-057 AC1-4, STORY-059, STORY-058, STORY-092 AC3, STORY-070 AC1)

PENDING-S4-3

## S4-4 Withdraw consent in the app (STORY-101)

Written from STORY-101 as final on `s4/stories` (a566d13, then 88fd127: undo and visibility limited to the owner and the creator) and CONSENT.md 4.1 (S4-Q3 decided). **Nothing is pending in this PR.** AC12 and AC13 (deletion by day 23, entries removed) belong to S4-10 and are not tested here; the S4-Q5 account-deletion cancel (sign in again, "Keep my account?", no cancel after day 7) is for S4-10's own section.

**Verified how.** `STORY-101_withdraw_managed_consent.test.sql` (100 checks) ran against the backend draft migration `20261220190000_slice4_consent_withdrawal.sql` (`feat/s4-4-consent-withdrawal-be`, daf3d64) in a rolled-back transaction on a scratch copy of the real schema: all pass. `STORY-101_withdrawn_documents.test.sql` (20 checks) passes with that migration plus the S4-3 draft, and **skips** (one `ok 1 # SKIP`) when either is missing. I also ran every existing pgTAP file against the S4-4 draft: the only failure is test 2 of the protected `STORY-070_activity_log.test.sql` (the column list, because of `consent_record_id`); the amendment below fixes it, and the amended file passes (47 of 47). The web and mobile screen tests (21 and 15) pass against throwaway reference components and fail without them ("Cannot find module PersonScreen"). The `.int`, Playwright and Maestro files are type-checked and linted only.

**Contract (names agree with the backend draft; the tests are the contract).**
1. `public.withdraw_managed_consent(p_actor uuid, p_profile_id uuid, p_now timestamptz default now()) returns jsonb` (`undo_until`, `delete_by`, `backups_gone_by` = t + 7, 23 and 30 days; a repeat answers the first withdrawal's dates and changes nothing) and `public.undo_managed_consent_withdrawal(p_actor uuid, p_profile_id uuid, p_method text, p_attested boolean, p_now timestamptz default now()) returns void`; both `service_role` only, `SECURITY DEFINER`, empty `search_path`. Edge Functions `withdraw-consent` `{profile_id}` (200 with the three dates) and `undo-consent-withdrawal` `{profile_id, method, attested}` (200 `{ok: true}`).
2. Errors (`P0001`, message = code; HTTP in brackets): `not_found` (404; another family, unknown id), `forbidden` (403), `invalid_target` (400; has a login, no managed consent, a child still waiting), `not_withdrawn` (409), `undo_expired` (409; from exactly t + 7 days on, so t + 7 days - 1 minute is accepted), `consent_missing` (400; an adult needs `oral` or `signed_form`, a child `button`, and the attestation, as at creation).
3. Who may withdraw: the owner, any caregiver, or an account that recorded a consent for that profile (so a member who recorded one may; the test shows both a demoted recorder and a member who recorded a second record). It withdraws every live record of the kind. Who may see a withdrawn profile and undo: only the owner and `managed_by` (the creator); a second caregiver may withdraw, then sees nothing and cannot undo (the team lead's decision, STORY-101 AC6, AC10).
4. Undo writes a new record: same `kind`, `capacity` and `text_version` as the withdrawn one, the method chosen now, `account_id` = who undid it, `granted_at` = the time of the undo; the withdrawn record keeps its `withdrawn_at`; the profile row is not touched (a child keeps `approved_at` and `approved_by`, byte for byte). Undoing twice answers `not_withdrawn`; after a second withdrawal the creator may undo again.
5. An open handover invite for the profile stops working at once: `invite_preview` answers nothing, `prepare_invite_claim` and `redeem_invite` raise `invite_unusable` (HTTP 400 `invite_unusable`). The tests do not care whether the row is deleted or flagged. The undo does not have to revive it (not tested). A failing log write undoes the whole withdrawal, the invite included (checked with a temporary trigger).
6. `activity_log` gets the id column `consent_record_id` (no foreign key) and the action words `consent_withdraw` and `consent_undo`. One entry per effective withdrawal and per undo: actor, group, profile, the consent record's id (the withdrawn record, or the NEW one for an undo), `at` = the call's time, no other id or role, and nothing that matches a name, date of birth, relationship or method. A repeat call, a refusal and a no-op write nothing. No name, date, relationship, email, token or account id in the function logs.
7. **Screens (both apps):** `PersonScreen` (minimal FS-5; test ids `person-back`, `person-chip`, `person-withdraw`, `person-withdrawn-banner`, `person-undo`, `person-offline-reason`) with props `person {id, name, age, relationship, hasLogin, waiting}`, `canWithdraw`, `canUndo`, `withdrawal` (null or `{undoUntil, deleteBy}`), `now`, `online?`, `status?`, callbacks; and the FS-11 `WithdrawConsentDialog` (web, a `dialog` named by its title) / `WithdrawConsentScreen` (mobile, full screen) with `name`, `kind`, `dates` (null while loading), `hasOpenInvite`, `state` (ready, saving, error, done, not_allowed), `online?`, callbacks; test ids `withdraw-cancel`, `withdraw-confirm`, `withdraw-offline-reason`. Every string and the order of the five lines are exactly the design's (`family.withdraw.*`, with `Withdraw {name}'s consent`). Dates are shown formatted (27 Dec 2026), never as ISO strings, and are the server's; "Needs a connection" offline; the late line reads "will be deleted by <date>" (design review, fix 1). Web route `/family/person/<id>`; a foreign id shows "You cannot see this page". Undo reuses the FS-6 and FS-4 screens, whose leave message becomes "Nothing was changed. The withdrawal stands." (e2e).
8. **Not pinned (the backend and designers decide, then I will add a test):** where FS-5 gets the banner's dates for a profile that was withdrawn earlier (they must be the server's; today only the withdraw call returns them); the chip "Being deleted" in the Family list.

**Harness changes.** (a) New fixture file `backend/supabase/tests/fixtures/rls_documents.psql`, the same file as on S4-3 (identical, so the two merge cleanly), for the documents part. (b) New protected amendment `docs/testing/s4-protected-amendments/amend-activity-column.mjs`, written for the team lead's fast path: it adds `consent_record_id` to the exact column list of `STORY-070_activity_log.test.sql` test 2 (an expected-value change; no assertion is removed or weakened). `node docs/testing/s4-protected-amendments/amend-activity-column.mjs --check` verifies the old text is found once; run it without `--check` after lifting the protection, in the same PR as the migration. (c) `apps/mobile/test/helpers/rn-stub-s4.tsx`, the same file as on S4-1 and S4-2. (d) Two e2e assumptions web-qa should confirm when the screens exist: `agree-method-oral` and `agree-back` exist on the FS-6 screen in undo use (they do in slice 3), and a child's undo shows the two ticks of FS-4 (`child-tick-parent`, `child-tick-agree`, `child-agree`).

| STORY-101 criterion | Test |
| --- | --- |
| AC1 O, C, C2 withdraw a managed adult; a repeat changes nothing | pgTAP `STORY-101_withdraw_managed_consent.test.sql`; `STORY-101.withdraw-consent.int.test.ts` |
| AC2 the same for a child | same files |
| AC3 a recorder who is now a member may withdraw | same pgTAP file (a demoted caregiver, a member who recorded) |
| AC4 M, V 403; O2 404 | same files (also unknown id, the other family's own profile) |
| AC5 a profile with a login is refused | same pgTAP file (P_M, P_C, a profile that got a login, a waiting child) and `.int` |
| AC6 hidden at once, only the owner and the creator still see it | pgTAP (profiles, all roles, C2); `STORY-101_withdrawn_documents.test.sql` (documents, pages, values; runs once S4-3 is in) |
| AC7 no document for a withdrawn profile | `STORY-101_withdrawn_documents.test.sql` (adult and child; pages and values too) |
| AC8 an open handover invite stops working | pgTAP (`invite_preview`, `prepare_invite_claim`, `redeem_invite`); `.int` (400 `invite_unusable` on prepare and redeem, through the real functions) |
| AC9 confirm step, three server dates, Cancel, not shown to others, offline | web and mobile `STORY-101.withdraw-consent.test.tsx`; `e2e/web/STORY-101-withdraw-consent.spec.ts`; `e2e/mobile/STORY-101-withdraw-consent.yaml`; the dates: pgTAP (t + 7, 23, 30) and `.int` |
| AC10 undo within 7 days; who; rules; append-only; boundary | pgTAP (all roles, methods, attestation, exactly t + 7 days, one minute before); `.int`; screen tests (banner, Undo, late line); web e2e |
| AC11 a child keeps the owner's approval | pgTAP (row hash and approval), `.int`, web e2e |
| AC14 one ids-only entry each; failing log write fails the call; logs | pgTAP; `.int` (rows, and the function-log scan) |
| AC12, AC13 | S4-10 |

**Protected-list additions for this branch (S4-4):** `backend/supabase/tests/STORY-101_withdraw_managed_consent.test.sql`; `backend/supabase/tests/STORY-101_withdrawn_documents.test.sql`; `backend/supabase/tests/fixtures/rls_documents.psql`; `backend/supabase/functions/tests/STORY-101.withdraw-consent.int.test.ts`; `apps/web/test/STORY-101.withdraw-consent.test.tsx`; `apps/mobile/test/STORY-101.withdraw-consent.test.tsx`; `apps/mobile/test/helpers/rn-stub-s4.tsx`; `e2e/web/STORY-101-withdraw-consent.spec.ts`; `e2e/mobile/STORY-101-withdraw-consent.yaml`; `docs/testing/s4-protected-amendments/amend-activity-column.mjs`.
