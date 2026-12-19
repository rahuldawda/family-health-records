# STORY-052: Medicines table linked to its prescription

- **Role:** caregiver recording a parent's medicines from a prescription.
- **Goal:** store each medicine for a profile, always linked to the prescription document it came from.
- **Reason:** "where did this medicine come from?" must always be answerable.
- **Linked:** REQ-020, REQ-023, REQ-011, OD-016
- **Size:** one PR (migration for `medicines`, RLS, shared types).

## Acceptance criteria
1. **Given** a prescription document on profile P, **when** a medicine is inserted with `prescription_document_id` pointing to it, **then** it saves with profile P. *(pgTAP: `backend/supabase/tests/STORY-052_medicines.test.sql`)*
2. **Given** a medicine insert with no `prescription_document_id`, **then** it is rejected (NOT NULL). *(pgTAP: same file)*
3. **Given** a document of another type (e.g. lab report) or a document on another profile, **when** it is used as `prescription_document_id`, **then** the insert is rejected. *(pgTAP: same file)*
4. **Given** the matrix, **when** each role inserts, updates or trashes a medicine, **then** owner and caregiver succeed on any profile, member only on their own profile, viewer is denied, other groups are denied; every group member can select. *(pgTAP: same file; cells in STORY-059/060)*
5. **Given** the linked prescription is moved to trash or purged, **then** the medicine row remains and is marked as source deleted (same rule as REQ-032). *(pgTAP: same file)* (pending Q12)
6. **Given** a prescription labelled handwritten (REQ-011), **then** no medicine suggestion is ever made from it; its medicines exist only when a person enters them (OD-016, decided 19 Dec 2026). *(integration: `packages/core/test/STORY-052.medicines-no-autofill.test.ts`)*
7. **Given** a printed prescription (digital PDF or OCR of print, not handwritten), **when** it is read on the device, **then** medicine lines are offered as suggestions (name and strength, dosing, food timing) with `verification_status` = pending and never saved as medicines until a person with edit rights confirms each one (OD-016, decided 19 Dec 2026). *(integration: `packages/core/test/STORY-052.medicine-suggestions.test.ts`; golden: `packages/core/test/golden/` with prescription fixtures in `fixtures/reports/*/expected.json`)*
8. **Given** a suggestion is rejected or edited before confirming, **then** only the confirmed version is stored as a medicine, still linked to its prescription. *(pgTAP: `backend/supabase/tests/STORY-052_medicines.test.sql`)*

## Edge cases
- Empty: profile with no medicines returns an empty list, not an error.
- Error: invalid dosing string rejected by the STORY-053 validator before insert.
- Offline: own-profile medicines are part of the offline cache (STORY-079).
- Permissions: as above.
- Older user / Doctor: display in STORY-053.

## Out of scope
- Saving suggested medicines without confirmation. Reading handwriting (REQ-011, REQ-202). Reminders (REQ-203).
