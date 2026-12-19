# STORY-005: Resume a bulk import after the app closes

- Requirements: REQ-003
- Platforms: Android app (resume after the app closes); web app (resume only while the tab stays open)
- Role: caregiver whose phone killed the app half-way through 200 files
- Goal: reopen the app and have the import continue from where it stopped, without duplicates
- Reason: a long import will be interrupted; starting over wastes time and creates duplicates

## Acceptance criteria
"Done when" (PRD): **200 PDFs import in one pass with progress, and resume after the app closes.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given an import of 200 fixture PDFs has finished 80, When the app process is force-stopped and reopened, Then the import continues from file 81 without asking the user to pick files again, and ends with exactly 200 documents (no duplicates, none missing) | `e2e/mobile/STORY-005-import-resume.yaml` |
| AC-2 | unit | Given a persisted queue state where an item was mid-upload when the process died, When the queue is restored, Then that item is retried once from the start and the queue never creates two documents for one file (idempotency key = file sha256 + profile) | `packages/core/test/STORY-005.queue-resume.test.ts` |
| AC-3 | contract | Given the same idempotency key is submitted twice, When the document-create call runs, Then the second call returns the existing document and creates no new row | `backend/supabase/functions/tests/STORY-005.idempotent-create.test.ts` |
| AC-4 | UI-mobile | Given a resumed import, When the app reopens, Then the progress shows the correct "n of 200" immediately | `e2e/mobile/STORY-005-import-resume.yaml` |
| AC-5 | UI-web | Given an import of 200 on the web has finished 80, When the connection drops and returns with the tab still open, Then the import continues from file 81 and ends with exactly 200 documents; and Given the tab is closed and the app reopened, Then the web lists the 80 finished files and asks the user to pick the remaining files again, with no file content or health data kept in browser storage (ADR-006 item 8, OD-007); re-picked files already imported are skipped as duplicates (STORY-009) | `e2e/web/STORY-005-import-resume.spec.ts` |
| AC-6 | UI-mobile | Given the user signs out with an import pending, When sign-out completes, Then the queue and its local file copies are deleted | `e2e/mobile/STORY-005-import-resume.yaml` |

## Edge cases
- Empty: no pending queue - nothing happens on reopen.
- Error: a source file was deleted from the device while the app was closed - that item is marked failed with its name, the rest continue.
- Offline: on reopen without connection the queue shows "Waiting for connection".
- Permissions: if the user's role changed (e.g. to viewer) while the app was closed, remaining items fail with "You can no longer add records to this profile" (server refuses, AC per STORY-001 contract).
- Older user in Calm Mode: not offered (see STORY-004).
- Doctor: not applicable.
- Privacy: queued file copies live only in app-private storage and are removed when each item finishes.

## Open points
- Resume after the app closes is Android-only (REQ-003). The web stores no health data in the browser (ADR-006 item 8, OD-007), so a closed tab cannot resume. The list of finished files comes from the server.

## Out of scope
Background import while the app is closed (resume happens on reopen).
