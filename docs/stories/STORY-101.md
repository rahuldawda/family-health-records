# STORY-101: Withdraw a managed adult's or a child's consent in the app

- **Role:** a caregiver who looks after Nani's profile, after Nani says she no longer wants her reports kept; a parent who no longer wants their child's records kept; the owner, who is told either of these.
- **Goal:** record the withdrawal in the app, so the profile is hidden from the family at once and its information is deleted.
- **Reason:** CONSENT.md 4.1 ("a withdrawal path must exist before friends' families are invited") and section 5. The texts people agreed to promise it: `consent.managed.withdraw` in `docs/compliance/consent-texts/managed-985a8bdb.md` ("Tell the person who looks after this profile, or the owner of the family. The profile is then hidden from the family and the information is deleted.") and `consent.parental.withdraw` in `parental-2ce4c48d.md` ("Tell the owner of the family: <name>'s page is then hidden from the family and the information is deleted."). Team lead, 20 Dec 2026: slice 4, before friends' families join.
- **Linked:** XC-consent, XC-parental-consent, REQ-024, REQ-023, REQ-035 (deletion timeline, OD-012); STORY-064, STORY-092, STORY-058 cells 14-16, STORY-088
- **Slice:** 4. New story; the id is the next free one after STORY-100. AC1-8 in PR S4-4; AC9 with STORY-088 in PR S4-10 (see TRACEABILITY, slice 4 plan).
- **Size:** one PR (a withdraw server function in a new migration, the person-page action and confirm step on mobile and web; pgTAP, contract, UI). The deletion itself reuses STORY-088's `process-deletions`.

Who may record a withdrawal (working assumption from the two texts and CONSENT.md 4.1, pending S4-Q3): for a managed adult, the caregiver in `managed_by` and the owner; for a child, the owner and the adult who gave the parental consent (`consent_records.account_id`). Fixture: STORY-058 (P_X live adult, managed by C; P_K2 approved child, parental consent given by C).

## Acceptance criteria
1. **Given** P_X with a live `managed_adult` consent, **when** C or O records the withdrawal, **then** in one call that record gets `withdrawn_at` = now and no other column of it changes; a second call changes nothing. *(pgTAP: `backend/supabase/tests/STORY-101_withdraw_managed_consent.test.sql`; contract: `backend/supabase/functions/tests/STORY-101.withdraw-consent.int.test.ts`)*
2. **Given** P_K2 with a live `parental` consent given by C, **when** O or C records the withdrawal, **then** the same as AC1. *(pgTAP and contract: same files)*
3. **Given** M or V, **when** they try to withdraw consent for P_X or P_K2, **then** denied (403) and nothing changes; O2 (another family) gets 404. *(pgTAP and contract: same files)*
4. **Given** a profile with its own login (P_M, or a profile after handover, STORY-065), **then** this function refuses and nothing changes; that person withdraws their own consent through STORY-091 AC5. *(pgTAP: same file)*
5. **Given** a withdrawal, **then** from the next statement M and V get 0 rows for the profile and for its rows in every profile-scoped table that exists (the STORY-058 cell 14 rule), while O and the person who recorded it still see it. *(pgTAP: same file, reusing the STORY-058 fixture)*
6. **Given** a withdrawn profile, **when** anyone inserts a document for it, **then** it is denied server-side (the rule of STORY-092 AC3). *(pgTAP: same file)*
7. **Given** an open handover invite for the profile (STORY-065), **when** its consent is withdrawn, **then** the invite can no longer be used: `prepare-invite` and `redeem-invite` answer `invite_unusable` (working assumption, pending S4-Q3; today the handover check does not look at consent). *(contract: same file)*
8. **Given** the person page (FS-5) of a managed adult or a child, **when** a person allowed by the rule above chooses "Withdraw consent", **then** one confirm step says, in plain words, that the profile is hidden from the family now and that its reports are deleted by <t + 23 days>, with every backup copy gone by <t + 30 days> (OD-012); "Cancel" changes nothing. The action is not shown to anyone else. Offline, it is disabled with "Needs a connection". Exact wording is the designer's. *(UI-mobile: `apps/mobile/test/STORY-101.withdraw-consent.test.tsx`; UI-web: `apps/web/test/STORY-101.withdraw-consent.test.tsx`; e2e: `e2e/web/STORY-101-withdraw-consent.spec.ts`, `e2e/mobile/STORY-101-withdraw-consent.yaml`)*
9. **(PR S4-10, with STORY-088.) Given** a withdrawal at time t, **then** `process-deletions` deletes the profile, every document on it (rows and storage objects in R2 or B2, Trash included) and its open invites (I14, `docs/security/reviews/slice-3-final.md`) by t + 23 days at the latest (injected clock, as STORY-088 AC5). What happens to its consent records follows the retention decision that is OPEN in DATA_INVENTORY.md section 4. *(contract: `backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts`; pgTAP: `backend/supabase/tests/STORY-088_delete_account.test.sql`)*
10. **Given** the function logs, **then** they contain no name, date of birth or relationship. *(contract: STORY-101 file)*

## Edge cases
- Empty: a profile with no documents: only the profile and its open invites are deleted.
- Error: a failed call changes nothing; the screen says "Nothing was changed. Try again."
- Offline: needs a connection (AC8).
- Permissions: AC1-4. A child still waiting for approval (P_K) is declined by the owner (STORY-092 AC9), not withdrawn.
- Older user (Calm Mode): not in the Calm tabs; the person page is reached from Family.
- Doctor: a withdrawn profile is not offered in Doctor Mode to anyone who cannot read it (it follows RLS).

## Out of scope
- An undo, or recording a new consent for a withdrawn profile in the app (pending S4-Q3).
- Activity-log entries for a withdrawal (not in the STORY-070 action list). Whether entries about the deleted profile are removed at deletion is S4-Q8.
- Deleting a managed profile for any reason other than a withdrawal (B-Q8).
- Withdrawing one's own consent (STORY-091 AC5, STORY-088).
