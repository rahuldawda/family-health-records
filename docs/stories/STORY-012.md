# STORY-012: Extract each biomarker with value, unit, range, flag and a confidence score

- Requirements: REQ-008 (pick out each biomarker with a confidence score)
- Platforms: shared core (`packages/core`), used by Android and web
- Role: caregiver who wants a decade of numbers without typing them
- Goal: every lab row on a report becomes a structured value with a confidence score
- Reason: trends and summaries need structured values; the score decides what a person must check

## Acceptance criteria
| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | golden | Given every fixture in `fixtures/reports/`, When the parser runs (AI off), Then each expected value in `expected.json` is found with raw_text, marker_code, original value, original unit, printed reference range and printed flag equal to expected; recall and precision meet the targets in the golden config (set from golden tests) | `packages/core/test/golden/STORY-012.extraction.test.ts` |
| AC-2 | unit | Given any extracted value, When produced, Then it carries: raw_text, marker_code (or null if unmatched), original value and unit, normalised value and unit, printed reference range (or null), flag, confidence in [0,1], source page number and bounding box | `packages/core/test/STORY-012.value-shape.test.ts` |
| AC-3 | unit | Given rows "HbA1c 6.8 % 4.0-5.6 H", "Hemoglobin 13.2 g/dL 13.0 - 17.0", "TSH <0.01 uIU/mL", "Urine sugar Nil", When parsed, Then numeric, "<" qualified and text results are kept as printed (qualifier kept; "Nil" stored as text, not 0) | `packages/core/test/STORY-012.row-parse.test.ts` |
| AC-4 | unit | Given a row with no printed range, When parsed, Then the range is null (the app never supplies a range not printed on the report) | `packages/core/test/STORY-012.row-parse.test.ts` |
| AC-5 | unit | Given the confidence model, When features differ (digital text layer vs OCR, dictionary match exact vs fuzzy, unit recognised or not, range parsed or not), Then a lower-quality feature never gives a higher score than its better counterpart with all else equal | `packages/core/test/STORY-012.confidence-model.test.ts` |
| AC-6 | golden | Given the golden suite, When scores are compared with correctness, Then among values scoring at or above the auto-accept threshold in `packages/core/src/extraction/thresholds.json`, the error rate is at or below the target in the same file (both values set from golden tests) | `packages/core/test/golden/STORY-012.confidence-calibration.test.ts` |
| AC-7 | unit | Given a row whose name is not in the dictionary, When parsed, Then it is kept with marker_code null and confidence below the auto-accept threshold | `packages/core/test/STORY-012.row-parse.test.ts` |

## Edge cases
- Empty: report with no lab rows (e.g. a bill) - zero values, no error.
- Error: page cannot be read - that page yields no values; other pages continue; the document is still saved.
- Offline: runs on device.
- Permissions: extraction runs only in the upload flow (who may upload: STORY-001).
- Older user / doctor: not user-facing (see STORY-014, STORY-026).
- Privacy: no extracted value or raw text appears in logs (unit test asserts logger receives no value fields).

## Open points
- Q11: how "flag" is set when the report prints no H/L - printed flag only, or comparison with the printed range.

## Out of scope
Routing (STORY-013), review UI (STORY-014), dictionary content (STORY-016 to 018; clinical-data-specialist), AI suggestions (STORY-019), Hindi reports (REQ-102).
