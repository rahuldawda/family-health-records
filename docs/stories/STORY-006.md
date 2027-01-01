# STORY-006: Optimise a PDF before upload and keep only the optimised copy

- Requirements: REQ-004 (compress scans, keep text layers, keep only the optimised copy, sizes shown)
- Platforms: Android app, web app (processing on the device per the baseline)
- Role: caregiver uploading large scanned PDFs on a free storage budget
- Goal: the app shrinks each PDF before upload without losing readable text, and shows how much it saved
- Reason: storage is strictly $0 a month (about 18 GB after 10 years); smaller files keep the family within free tiers

## Acceptance criteria
"Done when" (PRD): **Sizes before/after shown; result opens and text still extracts;** (page removal and count: STORY-007).

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | golden | Given each fixture in `fixtures/reports/` with a digital text layer, When optimised, Then the output PDF opens without error in the PDF library used by the app, and the text extracted from it equals the text extracted from the input for every kept page (normalised whitespace) | `packages/core/test/golden/STORY-006.optimise-text-layer.test.ts` |
| AC-2 | golden | Given each scanned fixture (image-only pages), When optimised, Then the output is not larger than the input, opens without error, and OCR on the output produces the same `expected.json` lab values as OCR on the input | `packages/core/test/golden/STORY-006.optimise-scans.test.ts` |
| AC-3 | unit | Given an input already smaller than its optimised result would be, When optimised, Then the original bytes are kept (never upload a larger file) | `packages/core/test/STORY-006.optimise-size.test.ts` |
| AC-4 | UI-mobile | Given a fixture scan of known size, When the user uploads it, Then the screen shows the size before and after (e.g. "Made smaller: 4.2 MB to 1.1 MB.") before saving; a file that did not get smaller has no size line (STORY-122, 1 Jan 2027) | `e2e/mobile/STORY-006-optimise.yaml` |
| AC-5 | UI-web | Same as AC-4 on the web | `e2e/web/STORY-006-optimise.spec.ts` |
| AC-6 | integration | Given an upload completes, When storage is inspected, Then only one object exists for the document (the optimised copy), its sha256 matches `documents.sha256`, and no original copy remains on the device cache or in storage | `apps/mobile/test/STORY-006.single-copy.test.ts` |
| AC-7 | unit | Given a single photo (JPEG/PNG) upload, When optimised, Then it is stored at the configured maximum dimension/quality from the optimisation config, and OCR on it still yields the fixture's expected values | `packages/core/test/STORY-006.optimise-photo.test.ts` |
| AC-8 | golden | (SR-40) Given synthetic fixtures containing JavaScript (`/JS`, `/JavaScript`), embedded files (`/EmbeddedFiles`, file attachment annotations), launch actions (`/Launch`, `/OpenAction`) and annotations with actions, When optimised before upload and before any rendering of the stored copy, Then the output contains none of these objects (checked by parsing the output object tree), and the page content and text layer are unchanged per AC-1 | `packages/core/test/golden/STORY-006.optimise-strip-active-content.test.ts` |
| AC-9 | integration | (SR-40) Given an upload of a PDF with JavaScript or an embedded file, When the upload completes, Then active content was stripped first and the stored object is the cleaned output (its sha256 equals the cleaned file's), never the uncleaned original; and Given stripping fails, Then the file is refused with a plain message and nothing is stored | `apps/mobile/test/STORY-006.single-copy.test.ts` |
| AC-10 | integration | (OD-013, SR-40) Given stripping succeeded but compression or page removal fails or times out on a fixture, When the upload completes, Then the stored object is the cleaned, otherwise unmodified file (no active content; pages and images unchanged), the document carries the system label "Not optimised", and sizes are shown as unchanged | `apps/mobile/test/STORY-006.single-copy.test.ts` |

## Edge cases
- Empty: a 0-byte or unreadable PDF is rejected before optimisation with a message.
- Error: active-content stripping (SR-40) always runs first; if it fails, the file is refused and never stored (AC-9). If compression or page removal then fails, the cleaned file is stored labelled "Not optimised" (OD-013, decided 19 Dec 2026; AC-10).
- Offline: optimisation runs on the device offline; upload follows STORY-001.
- Permissions: as STORY-001.
- Older user in Calm Mode: sizes shown in plain words; no extra decision is asked.
- Doctor: not applicable.
- Very large file (e.g. 100+ pages): progress shown; no device crash (memory budget in the pipeline doc).

## Out of scope
Page removal (STORY-007); password-protected PDFs (REQ-201); encryption (REQ-101; `encryption_version` stays 0).
