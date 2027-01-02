# STORY-007: Remove blank pages automatically, never a page with lab values

- Requirements: REQ-004 (auto-remove blank pages; graph and summary pages stay, OD-041; removed page count recorded)
- Platforms: Android app, web app (on device)
- Role: caregiver uploading lab PDFs that carry blank backs
- Goal: blank pages are dropped automatically and the count is recorded
- Reason: saves storage and makes reports quicker to read, without ever losing a result

## Acceptance criteria
"Done when" (PRD): **no page holding lab values is removed; removed page count recorded.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | golden | Given every fixture in `fixtures/reports/` whose `expected.json` lists pages with lab values, When page removal runs, Then every one of those pages is kept (zero tolerance: one removed value page fails the suite) | `packages/core/test/golden/STORY-007.page-removal-keeps-values.test.ts` |
| AC-2 | golden | Given fixtures that include pages that look like summaries or graphs but hold values (marked in `expected.json`), When page removal runs, Then those pages are kept | `packages/core/test/golden/STORY-007.page-removal-keeps-values.test.ts` |
| AC-3 | golden | Given fixtures with pages marked in `expected.json` as blank, graph-only or summary-only, When page removal runs, Then the blank pages are removed, at a rate of at least the target recorded in the pipeline config (target set from golden tests), and the graph-only and summary-only pages are kept (OD-041) | `packages/core/test/golden/STORY-007.page-removal-drops.test.ts`, `packages/core/test/golden/STORY-007.blank-pages-only.test.ts` |
| AC-4 | unit | Given the page classifier cannot decide (score between the removal thresholds in `packages/core/src/extraction/thresholds.json`), When it runs, Then the page is kept | `packages/core/test/STORY-007.page-classifier.test.ts` |
| AC-5 | unit | Given a page on which the parser finds at least one lab-value candidate (any confidence), When page removal runs, Then the page is kept regardless of its classification | `packages/core/test/STORY-007.page-classifier.test.ts` |
| AC-6 | pgTAP | Given a document saved after 2 pages were removed, When the row is read, Then `documents.removed_page_count` = 2; for a document with no removal it is 0 | `backend/supabase/tests/STORY-007_removed_page_count.test.sql` |
| AC-7 | UI-mobile | Given a fixture with 2 blank pages, When uploaded, Then the user sees "3 pages kept, 2 blank pages removed." before saving (OD-041; the words of STORY-122) | `e2e/mobile/STORY-007-page-removal.yaml` |
| AC-8 | unit | Given a document where every page would be removed, When page removal runs, Then no page is removed and the document is kept whole | `packages/core/test/STORY-007.page-classifier.test.ts` |

## Edge cases
- Empty: single-page document - never reduced to zero pages (AC-8).
- Error: classifier fails - keep all pages; `removed_page_count` = 0; the cleaned file (SR-40 stripping already done) is stored labelled "Not optimised" (OD-013, STORY-006 AC-10).
- Offline: runs on device.
- Permissions: as STORY-001.
- Older user in Calm Mode: message in plain words; no decision asked.
- Doctor: not applicable.
- Source page links (STORY-015) refer to page numbers of the kept (optimised) copy.

## Open points
- Q6: removed pages are gone for good because only the optimised copy is kept (owner decision). The removed-page count is always shown (AC-7). A preview of removed pages before saving is optional (OD-013, decided 19 Dec 2026) and not part of this story.

## Out of scope
User-chosen page deletion; keeping the original copy.
