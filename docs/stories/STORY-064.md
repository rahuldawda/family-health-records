# STORY-064: Create a managed profile for someone without a phone

- **Role:** caregiver setting up profiles for a father with no smartphone and a young child.
- **Goal:** add a person to the family who has no account, and upload for them.
- **Reason:** many family members will never sign in; their records still matter.
- **Linked:** REQ-024, REQ-022
- **Size:** one PR (create-profile flow on mobile and web, `managed_by`, pgTAP).

## Acceptance criteria
1. **Given** an owner, **when** they add a person with name, date of birth and relationship, **then** a profile with `account_id` null and `managed_by` = the creator is created in the group. *(pgTAP: `backend/supabase/tests/STORY-064_managed_profile.test.sql`)*
2. **Given** a caregiver, **when** they do the same, **then** it succeeds; member and viewer are denied (working assumption, pending Q8). *(pgTAP: same file)*
3. **Given** a user in another group, **when** creating a profile in G1, **then** denied. *(pgTAP: same file)*
4. **Given** a managed profile, **then** it appears in every member's profile list, and owner and caregiver can upload for it (STORY-059 cells 2 and 4). *(UI-mobile: `e2e/mobile/STORY-064-add-managed-profile.yaml`; UI-web: `e2e/web/STORY-064-add-managed-profile.spec.ts`)*
5. **Given** the date of birth makes the person under 18, **then** the profile is created by a caregiver (or the owner) with a parent attestation and needs the owner's approval before records can be added (STORY-092; OD-009, decided 19 Dec 2026). *(UI-mobile, UI-web: same files)*
6. **Given** the person is an adult who will not sign in (managed adult), **then** their own consent is recorded (`consent_records.kind` = `managed_adult`) before the profile is saved (OD-009, decided 19 Dec 2026). *(pgTAP: `backend/supabase/tests/STORY-064_managed_profile.test.sql`)*
7. **Given** the form, **when** the name is empty, **then** save is disabled and the field says "Name is needed". *(UI-mobile: `apps/mobile/test/STORY-064.profile-form.test.tsx`; UI-web: `apps/web/test/STORY-064.profile-form.test.tsx`)*

## Edge cases
- Empty: new profile shows "No reports yet" with "Add a report".
- Error: save failure keeps entered data.
- Offline: needs a connection.
- Permissions: "Add a person" hidden for member and viewer.
- Older user (Calm Mode): not in Calm Mode tabs.
- Doctor: managed profiles open in Doctor Mode like any profile.

## Out of scope
- Handover (STORY-065). Deleting a managed profile (not in the PRD; open question Q8).
