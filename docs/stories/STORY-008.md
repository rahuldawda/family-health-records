# STORY-008: Suggest the document type and let the user change it

- Requirements: REQ-005
- Platforms: Android app, web app
- Role: caregiver saving a mix of reports, prescriptions and bills
- Goal: the app proposes the type; the user accepts or picks another
- Reason: types drive filters (STORY-023) and the timeline; picking from scratch every time is slow

## Acceptance criteria
"Done when" (PRD): **Type suggested; user can change it.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given the type list, When read from `packages/core`, Then it is exactly: lab report, prescription, scan or imaging report, discharge summary, consultation note, vaccination, bill, insurance policy, other (each with an i18n key, no hard-coded strings) | `packages/core/test/STORY-008.document-types.test.ts` |
| AC-2 | golden | Given every fixture with `expected.json.documentType`, When the type suggester runs on its text, Then the suggestion equals the expected type for at least the accuracy target recorded in the config (set from golden tests); when no type scores above the suggestion threshold, the suggestion is "other" | `packages/core/test/golden/STORY-008.type-suggestion.test.ts` |
| AC-3 | UI-mobile | Given a lab report fixture is being uploaded, When the review step appears, Then "Lab report" is preselected and marked as a suggestion, and the user can change it to "Bill" before saving; the saved `documents.type` = bill | `e2e/mobile/STORY-008-document-type.yaml`, `e2e/web/STORY-008-document-type.spec.ts` (web counterpart, second test file) |
| AC-4 | UI-web | Given a saved document, When an owner edits its type, Then the new type is saved and filters reflect it | `e2e/web/STORY-008-document-type.spec.ts` |
| AC-5 | pgTAP | Given a member, When they update `documents.type` on another person's document, Then RLS rejects it; on their own profile's document it succeeds; a viewer is rejected on all | `backend/supabase/tests/STORY-008_document_type_rls.test.sql` |

## Edge cases
- Empty: no text extracted (e.g. photo of a handwritten prescription) - suggestion "other"; user picks. Handwritten prescriptions per STORY-020.
- Error: suggester fails - no preselection; the user must pick.
- Offline: suggestion runs on device; saving per STORY-001.
- Permissions: change type = edit; owner/caregiver any profile, member own profile, viewer none (AC-5).
- Older user in Calm Mode: types shown as large labelled options with icons.
- Doctor: type shown read-only in Doctor Mode.

## Out of scope
Custom types; free-text labels (none in the MVP, OD-015, decided 19 Dec 2026).
