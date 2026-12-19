# STORY-004: Import many files at once with progress

- Requirements: REQ-003
- Platforms: Android app, web app
- Role: caregiver bringing a decade of PDFs into the app
- Goal: select a folder's worth of files in one go and watch them import, one document per file
- Reason: the family has hundreds of existing PDFs; one-by-one upload is not realistic

## Acceptance criteria
"Done when" (PRD): **200 PDFs import in one pass with progress, and resume after the app closes.** (Resume is STORY-005.)

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given 200 fixture PDFs on the device, When the owner selects all 200 in one picker action for one person and starts import, Then 200 documents are created on that profile without any further input except duplicate decisions (STORY-009/010) | `e2e/mobile/STORY-004-bulk-import.yaml` |
| AC-2 | UI-web | Given 200 fixture PDFs, When selected in one file-picker action on the web, Then 200 documents are created on the chosen profile | `e2e/web/STORY-004-bulk-import.spec.ts` |
| AC-3 | UI-mobile | Given an import of 200 is running, When observed, Then progress shows "n of 200" and updates at least once per finished file; it reaches "200 of 200" at the end | `e2e/mobile/STORY-004-bulk-import.yaml` |
| AC-4 | unit | Given an import queue of N items, When items succeed, fail or are skipped, Then the queue reports counts done/failed/skipped/remaining that always sum to N | `packages/core/test/STORY-004.import-queue.test.ts` |
| AC-5 | UI-mobile | Given 3 of 200 files fail (corrupt fixtures), When the import ends, Then a summary lists 197 imported, 3 failed with file names and "Retry failed" | `e2e/mobile/STORY-004-bulk-import.yaml` |
| AC-6 | unit | Given an import running, When files are processed, Then values extracted from each file go through the normal confidence routing (STORY-013): uncertain values wait in the review queue, the import does not stop for them | `packages/core/test/STORY-004.import-queue.test.ts` |

## Edge cases
- Empty: zero files selected - nothing starts.
- Error: storage quota near the 70% alert - outside this story (cross-cutting alert); a server refusal marks that file failed and the rest continue.
- Offline: queue pauses and shows "Waiting for connection"; continues when online.
- Permissions: as STORY-001; the person picker lists only profiles the user may upload to.
- Older user in Calm Mode: bulk import is not offered on the Calm Mode Home; available from the full app.
- Doctor: not applicable.
- Duplicates within the batch: the second copy is flagged per STORY-009.

## Out of scope
Assigning different people per file in one batch (one person per batch); importing from cloud drives (REQ-211); resume after closing (STORY-005).
