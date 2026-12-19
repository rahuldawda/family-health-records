# STORY-001: Upload a PDF or photo for a chosen person

- Requirements: REQ-001 (upload PDFs and photos)
- Platforms: Android app, web app
- Role: caregiver (owner or caregiver role) uploading for a parent; a member uploading for themself
- Goal: pick a PDF or photo from the device and save it as one document on the chosen person's profile
- Reason: most recent reports arrive as PDFs or phone photos; they must land in the right person's record

## Acceptance criteria
| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given an owner signed in on Android, When they choose "Upload", pick person "Fixture Parent" and pick a fixture PDF from Files, Then one document appears on that profile's document list with `uploaded_by` = the owner and `profile_id` = Fixture Parent | `e2e/mobile/STORY-001-upload-file.yaml` |
| AC-2 | UI-web | Given an owner signed in on the web, When they pick a fixture PDF and a fixture JPEG through the file picker for one person, Then each becomes its own document on that profile | `e2e/web/STORY-001-upload-file.spec.ts` |
| AC-3 | UI-mobile | Given a user picks 3 photos in one selection and chooses "one document", When they save, Then one document with 3 pages in the picked order is created | `e2e/mobile/STORY-001-upload-file.yaml` |
| AC-4 | unit | Given files of type PDF, JPEG, PNG and HEIC/WebP (per the accepted list in `packages/core`), When validated, Then accepted types pass and any other type (e.g. .docx, .zip) is rejected with a plain-language message key | `packages/core/test/STORY-001.file-validation.test.ts` |
| AC-5 | contract | Given a member, When they request a signed upload URL for another person's profile, Then the Edge Function returns 403 (role-denied on a visible profile) and no URL; for their own profile it returns a URL valid for at most 5 minutes | `backend/supabase/functions/tests/STORY-001.upload-url.test.ts` |
| AC-6 | contract | Given a viewer, When they request a signed upload URL for any profile, Then the Edge Function returns 403; and Given any user, When they request a URL for a profile outside their group, Then it returns 404 | `backend/supabase/functions/tests/STORY-001.upload-url.test.ts` |
| AC-7 | unit | Given a successful upload, When the object key is generated, Then it is a random UUID with no name, date or type in it | `packages/core/test/STORY-001.object-key.test.ts` |
| AC-8 | UI-mobile | Given a viewer signed in, When they open any profile, Then no upload control is shown | `e2e/mobile/STORY-001-upload-file.yaml` |
| AC-9 | unit | (SR-42) Given the web app's PDF.js loader, When its configuration is inspected, Then `isEvalSupported` is `false`, PDF.js runs in a Web Worker served from our own origin, and the PDF.js version is pinned to an exact version (no range) at or above the fixed release named in THREAT_MODEL.md | `apps/web/test/STORY-001.pdfjs-config.test.ts` |
| AC-10 | UI-web | (SR-42) Given a synthetic fixture PDF that tries to run script through a font or action, When it is picked and rendered on the web, Then no script runs in the page (test hook asserts a canary global stays unset) and the file is processed or rejected normally | `e2e/web/STORY-001-upload-file.spec.ts` |

## Edge cases
- Empty: user cancels the picker - nothing is created, they return to where they were.
- Error: upload fails part-way - no document row is left without its file (integration test in `apps/mobile/test/STORY-001.upload-rollback.test.ts`); plain message with "Try again".
- Offline: the upload does not start; message says it needs a connection; nothing partial is created.
- Permissions: owner/caregiver any profile; member own profile only; viewer none (AC-5, AC-6, AC-8).
- Older user in Calm Mode: upload reachable from Home with one large button; person preselected to their own profile.
- Doctor: Doctor Mode has no upload control (covered in STORY-030).
- Password-protected PDF: rejected with a message (unlocking is REQ-201, later).

## Out of scope
Camera scan (STORY-002), share-to-app (STORY-003), bulk import (STORY-004/005), optimisation (STORY-006/007), type and metadata suggestions (STORY-008, STORY-011), password-protected PDFs (REQ-201).
