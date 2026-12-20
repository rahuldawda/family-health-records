# STORY-092: Verifiable parental consent for under-18 profiles

- **Role:** a parent adding their 10-year-old's profile; the owner.
- **Goal:** a child's records are only stored after a parent or guardian has given recorded consent and the owner has approved the profile.
- **Reason:** PRD cross-cutting item "verifiable parental consent for under-18 profiles" (DPDP); OD-009 (decided 19 Dec 2026): no accounts under 18; child profiles need a parent attestation and the owner's approval.
- **Linked:** XC-parental-consent (part of XC-consent), REQ-024
- **Slice:** 3, PR 4, with STORY-064 (team lead, 20 Dec 2026). **AC3 moved to slice 4** (team lead, 20 Dec 2026): it blocks document inserts, and the documents table arrives with upload in slice 4. Built in PR S4-3 with the documents insert policy.
- **Size:** one PR (FS-4 on mobile and web; the child path of the STORY-064 server function; owner approval; pgTAP and contract).

Decisions (20 Dec 2026): **A2** the record is `kind` = `parental`, `capacity` = `parent`, `method` = `button`, `subject_profile_id` = the child, `account_id` = the parent (the signed-in adult who ticks "I am the parent or legal guardian"), and the `text_version` of C10. **A3** only the owner or a caregiver can add a child. **A5** owner approval is an ADR-003 addition drafted by the backend-engineer; the columns and function names come from that ADR. **A1** applies too: profile and consent are created in one transaction (STORY-064).

## Acceptance criteria
1. **Given** a profile is created with a date of birth under 18 years before today, **then** the FS-4 step is required before anything is saved. *(unit: `packages/core/test/STORY-092.age-check.test.ts`, covering the day before, the day of and the day after the 18th birthday, with "today" as the calendar date in Asia/Kolkata (S3-Q2, team lead, 20 Dec 2026); UI-mobile: `e2e/mobile/STORY-092-parental-consent.yaml`; UI-web: `e2e/web/STORY-092-parental-consent.spec.ts`)*
2. **Given** FS-4, **when** the owner or a caregiver ticks "I am the parent or legal guardian" and "I agree" and presses "I agree", **then** one call creates the child profile and one `consent_records` row: `kind` = `parental`, `capacity` = `parent`, `method` = `button`, `subject_profile_id` = the child, `account_id` = the signed-in adult, the C10 `text_version` (published in `consent_text_versions` for `parental`), `granted_at`, `evidence_document_id` null. *(pgTAP: `backend/supabase/tests/STORY-092_parental_consent.test.sql`; contract: `backend/supabase/functions/tests/STORY-064.create-profile.int.test.ts`)*
3. **(Slice 4.) Given** a profile under 18 with no live parental consent or no owner approval, **when** anyone inserts a document for it, **then** it is denied server-side. *(pgTAP: same file)*
4. **Given** the date of birth is missing, **then** the flow asks for it: no profile can skip the age question. *(UI-mobile, UI-web: same e2e files; contract: a create request without a date of birth is refused)*
5. **A3. Given** a member or viewer, **when** they try to create a child profile, **then** it is denied (403) and nothing is written. *(pgTAP and contract: same files)*
6. **Given** a request with any `method` other than `button`, any `capacity` other than `parent`, or an unpublished `text_version`, **then** it is refused (`consent_missing`) and neither the profile nor a consent row exists afterwards. *(pgTAP: same file)*
7. **Owner approval (A5). Given** a caregiver creates a child, **then** the profile is waiting for approval: only the creator and the owner can read it (A2; STORY-058 cell 15), and both see "Waiting for the owner to approve". **When** the owner approves it, **then** every member can read it. **Given** the owner creates the child, **then** it is approved at once. *(pgTAP: same file; UI-mobile: `apps/mobile/test/STORY-092.child-approval.test.tsx`; UI-web: `apps/web/test/STORY-092.child-approval.test.tsx`)*
8. **Given** a caregiver, member or viewer, **when** they try to approve a child profile, **then** it is denied (403). An owner of another family gets 404. *(pgTAP and contract: same files)*
9. **Given** the owner declines a waiting child profile, **then** the profile and its consent record are deleted and nothing about the child is kept (S3-Q1). The creator is told nothing, and no record of the decline is stored: no row in any table refers to the child or to the decline afterwards (team lead decision B2 = c, 20 Dec 2026). The owner's decline dialog says that the creator will not be told. *(pgTAP: same file; UI-mobile: `apps/mobile/test/STORY-092.child-approval.test.tsx`; UI-web: `apps/web/test/STORY-092.child-approval.test.tsx`)*
10. **Given** an invite or a handover for a person under 18, **then** it is refused and no account is created for anyone under 18 (OD-009). New-person invites: STORY-066 AC7 and STORY-100. Handover: STORY-065 AC9. *(tests in those stories)*
11. **Given** a child turns 18, **then** nothing changes automatically (handover is STORY-065). *(unit: same core test file)*
12. **Given** FS-4, **when** the adult presses "Cancel", **then** nothing is saved. *(UI-mobile, UI-web: same e2e files)*

## Edge cases
- Empty: not applicable.
- Error: if the consent save fails, the profile is not saved (one transaction).
- Offline: needs a connection.
- Permissions: only the owner and caregivers reach FS-4 (A3).
- Older user (Calm Mode): not in Calm Mode.
- Doctor: a child profile waiting for approval is not offered in Doctor Mode to anyone but its creator and the owner (it follows RLS).

## Out of scope
- Document-based identity verification of the parent (not required by OD-009; counsel decides whether attestation plus owner approval is enough, CONSENT.md 4.1).
- Withdrawing parental consent from the app (slice 4, team lead, 20 Dec 2026): STORY-101.
- Activity-log entries for child approval (not in the STORY-070 action list).
