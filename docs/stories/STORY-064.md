# STORY-064: Create a managed profile for someone without a phone

- **Role:** caregiver setting up profiles for a father with no smartphone and a young child.
- **Goal:** add a person to the family who has no account, and upload for them.
- **Reason:** many family members will never sign in; their records still matter.
- **Linked:** REQ-024, REQ-022, XC-consent (OD-009; CONSENT.md 4 and 4.1)
- **Slice:** 3, PR 4, with STORY-092 (team lead, 20 Dec 2026).
- **Size:** one PR (create-profile server function and new migration, FS-3 and FS-6 on mobile and web; pgTAP and contract).

Rule (A1, team lead and compliance, 20 Dec 2026; CONSENT.md 4.1): **one server function creates a managed profile and its consent record together**, in one transaction. If the consent is missing or invalid, no profile is created. For an adult the record is `kind` = `managed_adult`, `capacity` = `caregiver_on_behalf`, `method` = `oral` or `signed_form`, never `button`, because a button press by the caregiver is not the person's agreement. For a child it is the `parental` record of STORY-092.

## Acceptance criteria
1. **Given** an owner, **when** they add an adult with name, date of birth and relationship and record the person's agreement (FS-6), **then** in one call a profile with `account_id` null, `managed_by` = the creator and that `relationship` is created in the group, together with one `consent_records` row: `kind` = `managed_adult`, `capacity` = `caregiver_on_behalf`, `account_id` = the creator, `subject_profile_id` = the new profile, `method` = `oral` or `signed_form`, the `text_version` shown, `granted_at`. *(pgTAP: `backend/supabase/tests/STORY-064_managed_profile.test.sql`; contract: `backend/supabase/functions/tests/STORY-064.create-profile.int.test.ts`)*
2. **Given** a caregiver, **when** they do the same, **then** it succeeds. **Given** a member or viewer, **then** it is denied (403) and nothing is written. (B-Q8 team-lead position; for child profiles also A3, 20 Dec 2026.) *(pgTAP and contract: same files)*
3. **Given** a user in another group, **when** creating a profile in G1, **then** it is denied (404) and nothing is written. *(contract: same file)*
4. **Given** a request with `method` = `button`, or no method, or a `text_version` not published in `consent_text_versions` for `managed_adult`, **then** it is refused (`consent_missing`) and neither the profile nor a consent row exists afterwards. *(pgTAP and contract: same files)*
5. **Capacity (CONSENT.md 4.1). Given** FS-6, **then** "Save" stays disabled until the caregiver ticks both "<Name> can understand this and decide for themselves" and "<Name> understood and agreed". If the capacity box is not ticked, nothing is sent and nothing is saved. The server also refuses a request that does not carry the capacity confirmation. *(UI-mobile: `apps/mobile/test/STORY-064.profile-form.test.tsx`; UI-web: `apps/web/test/STORY-064.profile-form.test.tsx`; contract: same file)*
6. **Visibility (CONSENT.md 4.1; new, 20 Dec 2026). Given** a managed profile, **then** other members can read it only while a live (not withdrawn) consent record of the right kind exists for it: `managed_adult` for an adult, `parental` for a child (plus the owner's approval, STORY-092). The creator and the owner can always read it. *(pgTAP: same file, using the STORY-058 fixture; also STORY-058 cells 14-16)*
7. **Given** a saved managed adult with live consent, **then** it appears in every member's Family list (FS-2). *(UI-mobile: `e2e/mobile/STORY-064-add-managed-profile.yaml`; UI-web: `e2e/web/STORY-064-add-managed-profile.spec.ts`)* That owner and caregiver can upload for it is tested with uploads in slice 4 (STORY-059 cells 2 and 4).
8. **Given** a date of birth under 18, **then** the flow goes to the child step (FS-4, STORY-092) before anything is saved. *(UI-mobile, UI-web: same e2e files)*
9. **Given** the FS-3 form, **then** its main button is "Continue", not "Save": nothing is saved until FS-6 records the consent (AC1, AC5; design review N1, 20 Dec 2026). **When** "Continue" is pressed with the name empty, **then** nothing is sent, the focus moves to the name and the reason "Add a name first" shows; with no date of birth the reason is "Add a date of birth"; nothing is asked before the press (STORY-122 AC14). *(UI-mobile: `apps/mobile/test/STORY-064.profile-form.test.tsx`; UI-web: `apps/web/test/STORY-064.profile-form.test.tsx`)*
10. **Given** the create request, **then** it carries only name, date of birth, relationship and the consent fields. Any other field (for example sex) is refused. *(contract: same file)*
11. **Given** the function logs, **then** they contain no name, date of birth or relationship. *(contract: same file)*

## Edge cases
- Empty: a new profile shows "No reports yet".
- Error: a save failure keeps the typed data; server side, nothing is half-saved (no profile without its consent, no consent without its profile).
- Offline: needs a connection; "Save" on FS-6 is disabled with "Needs a connection".
- Permissions: "Add a person" is hidden for member and viewer.
- Older user (Calm Mode): not in Calm Mode tabs.
- Doctor: managed profiles open in Doctor Mode like any profile (Doctor Mode is slice 7).
- `signed_form` evidence: the optional photographed form (`evidence_document_id`) needs documents, which arrive in slice 4; in slice 3 it is always null.

## Out of scope
- Handover (STORY-065). Child consent and owner approval (STORY-092).
- Deleting a managed profile (not in the PRD; open B-Q8).
- Withdrawing a managed person's consent from the app. CONSENT.md 4.1 says a withdrawal path must exist before friends' families are invited. It is built in slice 4, before friends' families join (team lead, 20 Dec 2026): STORY-101.
- The "Consent not recorded" chip and the "I know consent is not recorded" tick (FS-2, FS-6). Under the A1 rule they can no longer happen; the mobile-designer removes them.
