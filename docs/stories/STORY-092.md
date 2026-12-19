# STORY-092: Verifiable parental consent for under-18 profiles

- **Role:** a parent adding their 10-year-old's profile; the owner.
- **Goal:** a child's records are only stored after a parent or guardian has given recorded consent.
- **Reason:** PRD cross-cutting item "verifiable parental consent for under-18 profiles" (DPDP); OD-009 (decided 19 Dec 2026): no accounts under 18; child profiles are created by a caregiver with a parent attestation and the owner's approval.
- **Linked:** XC-parental-consent (part of XC-consent), REQ-024
- **Size:** one PR (consent step in the create-profile flow, consent record, server check).

## Acceptance criteria
1. **Given** a profile is created or edited with a date of birth under 18 years before today, **then** a parent attestation step is required before the profile is saved. *(unit: `packages/core/test/STORY-092.age-check.test.ts` covering the day before, of and after the 18th birthday; UI-mobile: `e2e/mobile/STORY-092-parental-consent.yaml`; UI-web: `e2e/web/STORY-092-parental-consent.spec.ts`)*
2. **Given** the consent step, **then** the caregiver (or owner) creating the profile attests that a parent or legal guardian consents, and a `consent_records` row is written with `kind` = `parental`, `capacity` = `parent`, `subject_profile_id` = the child, `account_id` = the consenting adult, `text_version`, `method` = attestation, optional `evidence_document_id`, and `granted_at`. *(pgTAP: `backend/supabase/tests/STORY-092_parental_consent.test.sql`)*
3. **Given** a profile under 18 with no parental consent record or no owner approval, **when** anyone inserts a document for it, **then** denied server-side. *(pgTAP: same file)*
4. **Given** the date of birth is missing, **then** the flow asks for it; profiles cannot skip the age question (working assumption). *(UI-mobile, UI-web: same e2e files)*
5. **Given** a child profile with an attestation, **then** no records can be added until the owner approves it; only the owner can approve (OD-009). *(pgTAP: same file)*
6. **Given** an invite or handover for a profile under 18, **then** it is refused: no account is created for anyone under 18 (OD-009). *(contract: `backend/supabase/functions/tests/STORY-092.no-under-18-accounts.test.ts`)*
7. **Given** the child turns 18, **then** nothing changes automatically (handover is STORY-065). *(unit: same core test file)*

## Edge cases
- Empty: not applicable.
- Error: consent save fails: profile not saved.
- Offline: needs a connection.
- Permissions: only roles that can create profiles (STORY-064) reach this step.
- Older user (Calm Mode): not in Calm Mode.
- Doctor: not applicable.

## Out of scope
- Document-based identity verification of the parent (not required by OD-009; counsel review of friends' families is separate).
