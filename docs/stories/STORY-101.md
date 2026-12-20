# STORY-101: Withdraw a managed adult's or a child's consent in the app

- **Role:** a caregiver who looks after Nani's profile, after Nani says she no longer wants her reports kept; a parent who no longer wants their child's records kept; the owner, who is told either of these.
- **Goal:** record the withdrawal in the app, so the profile is hidden from the family at once and its information is deleted, with 7 days to change my mind.
- **Reason:** CONSENT.md 4.1, "Withdrawal (decided with slice 4, 20 Dec 2026)", and section 5. The texts people agreed to promise it: `consent.managed.withdraw` in `docs/compliance/consent-texts/managed-985a8bdb.md` and `consent.parental.withdraw` in `parental-2ce4c48d.md` ("hidden from the family and the information is deleted"). Team lead, 20 Dec 2026: slice 4, before friends' families join; S4-Q3 and S4-Q8 decided (TRACEABILITY).
- **Linked:** XC-consent, XC-parental-consent, REQ-024, REQ-023, REQ-026, REQ-035 (deletion timeline, OD-012); STORY-064, STORY-092, STORY-058 cells 14-16, STORY-065, STORY-088
- **Slice:** 4. New story; the id is the next free one after STORY-100. AC1-11 and AC14 in PR S4-4; AC12 and AC13 with STORY-088 in PR S4-10 (see TRACEABILITY, slice 4 plan).
- **Size:** one PR (withdraw and undo server functions in a new migration, the person-page action, confirm step and undo on mobile and web; pgTAP, contract, UI). The deletion itself reuses STORY-088's `process-deletions`.

Who may withdraw or undo (CONSENT.md 4.1): the owner, any caregiver, or whoever recorded the consent (`consent_records.account_id`), whatever their role is now. A parent or caregiver who has since left the family cannot be required. Fixture: STORY-058 (P_X live adult, recorded by C; P_K2 approved child, parental consent given by C), plus, created inside this test file only, a second caregiver C2 in G1 who recorded nothing.

## Acceptance criteria
1. **Given** P_X with a live `managed_adult` consent, **when** O, C or C2 records the withdrawal, **then** in one call that record gets `withdrawn_at` = now and no other column of it changes; a second call changes nothing. *(pgTAP: `backend/supabase/tests/STORY-101_withdraw_managed_consent.test.sql`; contract: `backend/supabase/functions/tests/STORY-101.withdraw-consent.int.test.ts`)*
2. **Given** P_K2 with a live `parental` consent, **when** O, C or C2 records the withdrawal, **then** the same as AC1. *(pgTAP and contract: same files)*
3. **Given** C, who recorded the consent, has been made a member (STORY-062), **when** C withdraws it, **then** it is allowed. *(pgTAP: same file)*
4. **Given** M or V, who did not record the consent, **when** they try to withdraw it for P_X or P_K2, **then** denied (403) and nothing changes; O2 (another family) gets 404. *(pgTAP and contract: same files)*
5. **Given** a profile with its own login (P_M, or a profile after handover, STORY-065), **then** this function refuses and nothing changes: the person's own account consent governs and STORY-088 applies (CONSENT.md 4.1). *(pgTAP: same file)*
6. **Given** a withdrawal, **then** from the next statement M and V get 0 rows for the profile and for its rows in every profile-scoped table (the STORY-058 cell 14 rule), while O, the caregivers and the person who recorded it still see it. *(pgTAP: same file, reusing the STORY-058 fixture)*
7. **Given** a withdrawn profile, **when** anyone inserts a document for it, **then** it is denied server-side (the rule of STORY-092 AC3). *(pgTAP: same file)*
8. **Given** an open handover invite for the profile (STORY-065), **when** its consent is withdrawn, **then** the invite stops working at once: `prepare-invite` and `redeem-invite` answer `invite_unusable`. *(contract: same file)*
9. **Given** the person page (FS-5) of a managed adult or a child, **when** a person allowed by the rule above chooses "Withdraw consent", **then** one confirm step says, in plain words, that the profile is hidden from the family now, and shows three dates that the server supplies: "undo until" (t + 7 days), "deleted by" (t + 23 days) and "backups gone by" (t + 30 days) (OD-012). The app does not calculate them. "Cancel" changes nothing. The action is not shown to anyone else. Offline, it is disabled with "Needs a connection". Exact wording is the designer's. *(UI-mobile: `apps/mobile/test/STORY-101.withdraw-consent.test.tsx`; UI-web: `apps/web/test/STORY-101.withdraw-consent.test.tsx`; e2e: `e2e/web/STORY-101-withdraw-consent.spec.ts`, `e2e/mobile/STORY-101-withdraw-consent.yaml`; contract: the withdraw response carries the three dates)*
10. **Undo within 7 days. Given** a withdrawal at time t, **when** a person allowed by the rule above chooses "Undo" before t + 7 days, **then** a fresh consent record is written. It has the same `kind` and `text_version` and is recorded again by those people, as at creation: for an adult, the STORY-064 FS-6 rules (AC1, AC4, AC5: `oral` or `signed_form`, capacity confirmed); for a child, the STORY-092 AC2 rules. The withdrawn record keeps its `withdrawn_at`, so the history stays append-only. The profile is visible again (STORY-058 cell 16), and the deletion is cancelled. M and V cannot undo (403). *(pgTAP and contract: same files; UI-mobile and UI-web: same component files)*
11. **Undo for a child. Given** P_K2 (approved by O) is withdrawn and then undone within 7 days, **then** O's earlier approval still stands: the child does not go back to "Waiting for the owner to approve" and every member can read it. *(pgTAP: same file)*
12. **(PR S4-10, with STORY-088.) Given** a withdrawal at t that is not undone, **then** nothing is deleted before t + 7 days (tested at t + 7 days - 1 minute) and no undo is accepted from t + 7 days. By t + 23 days at the latest (injected clock, as STORY-088 AC5), `process-deletions` deletes the profile, every document on it (rows and storage objects in R2 or B2, Trash included) and its open invites (I14, `docs/security/reviews/slice-3-final.md`). What happens to its consent records follows the retention decision that is OPEN in DATA_INVENTORY.md section 4. *(contract: `backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts`; pgTAP: `backend/supabase/tests/STORY-088_delete_account.test.sql`)*
13. **(PR S4-10.) Given** the deletion in AC12, **then** every `activity_log` entry whose subject is the deleted profile is deleted too, including the withdrawal entry of AC14 (S4-Q8, team lead, 20 Dec 2026). *(pgTAP: STORY-088 file)*
14. **Given** a withdrawal, **then** one `activity_log` entry is written in the same transaction. It holds ids only: actor, group, the profile and the consent record. It holds no name, date of birth or relationship (the STORY-070 AC12 rule). The action word is set in the ADR-003 addendum by the backend-engineer. **Given** the function logs, **then** they contain no name, date of birth or relationship. *(pgTAP: STORY-101 file; contract: STORY-101 file)*

## Edge cases
- Empty: a profile with no documents: only the profile, its activity entries and its open invites are deleted.
- Error: a failed call changes nothing; the screen says "Nothing was changed. Try again."
- Offline: withdraw and undo need a connection (AC9).
- Permissions: AC1-5 and AC10. A child still waiting for approval (P_K) is declined by the owner (STORY-092 AC9), not withdrawn.
- Older user (Calm Mode): not in the Calm tabs; the person page is reached from Family.
- Doctor: a withdrawn profile is not offered in Doctor Mode to anyone who cannot read it (it follows RLS).

## Out of scope
- Undo after 7 days, and recording a new consent for a profile after it has been deleted (it no longer exists; add the person again with STORY-064).
- An activity entry for the undo (not decided; only the withdrawal entry was decided).
- Deleting a managed profile for any reason other than a withdrawal (B-Q8).
- Withdrawing one's own consent, including after a handover (STORY-091 AC5, STORY-088).
