# STORY-020: Store and label handwritten prescriptions without reading them

- Requirements: REQ-011
- Platforms: Android app, web app
- Role: caregiver keeping a parent's handwritten prescriptions
- Goal: handwritten prescriptions are saved and labelled "handwritten", and the app never tries to read medicine names from them
- Reason: a wrongly read medicine name is a safety risk; storing the image is enough for now

## Acceptance criteria
"Done when" (PRD): **The app never guesses medicine names from handwriting.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given a document labelled handwritten, When the pipeline runs, Then medicine extraction and Gemini Nano are not called for it (spies assert zero calls) and no medicine rows are produced | `packages/core/test/STORY-020.handwriting-no-read.test.ts` |
| AC-2 | UI-mobile | Given a user uploads a photo and chooses type "prescription", When the confirm step shows, Then a "Handwritten" label is suggested by automatic detection (on when detection says handwritten), the user can switch it on or off, and the saved document carries the label as chosen | `e2e/mobile/STORY-020-handwritten.yaml` |
| AC-3 | pgTAP | Given a document labelled handwritten, When a medicines row linked to it is inserted with source "extracted", Then it is rejected; a row entered manually by a person is allowed | `backend/supabase/tests/STORY-020_handwritten_no_extracted_medicines.test.sql` |
| AC-4 | UI-web | Given a handwritten prescription is saved, When viewed, Then it shows the "Handwritten" label and the image, with no extracted medicine list | `e2e/web/STORY-020-handwritten.spec.ts` |
| AC-5 | golden | Given the handwritten prescription fixtures (synthetic), When processed as labelled, Then zero medicine names and zero lab values are produced | `packages/core/test/golden/STORY-020.handwritten.test.ts` |
| AC-6 | unit | Given a document labelled handwritten, When OCR text is produced for search (STORY-021), Then that text is not used to create medicines or values | `packages/core/test/STORY-020.handwriting-no-read.test.ts` |

## Edge cases
- Empty: detection unsure - label off; the user can switch it on. Whatever the label, a document the user marks handwritten is never read.
- Error: none specific.
- Offline: labelling works offline; save per STORY-001.
- Permissions: setting or removing the label is an edit (owner/caregiver any profile, member own, viewer none).
- Older user in Calm Mode: label shown as a word plus icon.
- Doctor: Doctor Mode shows the prescription image with its label, read-only.

## Open points
- OD-016 (decided 19 Dec 2026): handwriting is never read; medicines are suggested only from printed prescriptions (REQ-020, other analyst) plus manual entry. The suggested label follows the team lead's position P17.

## Out of scope
Reading handwriting (REQ-202, later, opt-in); medicines list (REQ-020).
