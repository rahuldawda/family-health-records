# STORY-010: Flag a report with the same date, lab and values before saving

- Requirements: REQ-006 (same date + lab + values)
- Platforms: Android app, web app
- Role: caregiver who has a lab's PDF and a photo of the printed copy of the same report
- Goal: told before saving that a report with the same date, lab and values already exists
- Reason: different files of the same report would otherwise double points on charts

## Acceptance criteria
"Done when" (PRD): **same date + lab + values, flagged before saving.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given two extraction results with the same report date, the same lab (after normalising name case and spacing) and the same set of (marker_code, normalised value) pairs, When compared, Then they are a content duplicate | `packages/core/test/STORY-010.content-duplicate.test.ts` |
| AC-2 | unit | Given the same date and lab but one value different, When compared, Then they are not a duplicate; given the same values but a different date, not a duplicate | `packages/core/test/STORY-010.content-duplicate.test.ts` |
| AC-3 | golden | Given the fixture pair "digital PDF" and "photo of the print" of the same synthetic report, When both are extracted, Then they are detected as duplicates | `packages/core/test/golden/STORY-010.content-duplicate.test.ts` |
| AC-4 | UI-mobile | Given the digital fixture is saved for Fixture Parent, When the photo fixture is uploaded for Fixture Parent, Then before saving the user sees "A report from <lab> on <date> with the same values is already saved" with "Skip" and "Save anyway" | `e2e/mobile/STORY-010-duplicate-content.yaml` |
| AC-5 | unit | Given a report with no date or no lab found, When compared, Then content duplicate detection does not flag it (only same-file detection applies) | `packages/core/test/STORY-010.content-duplicate.test.ts` |

AC-3 v1 (23 Dec 2026): proven with two text PDFs of the same report with different bytes (golden: fx01/fx36). Photo part open for v1.1: photo of the print is not tested; AC-3 is not done.

Known limit, v1: Calm does not save the lab or hospital (S5-A8), so a report first saved in Calm is not flagged later.

## Edge cases
- Empty: report with no values - not compared on values; no flag.
- Error: comparison data unavailable - user told the check could not run, may save anyway.
- Offline: own profile's cached values can be compared; upload itself follows STORY-001.
- Permissions: comparison covers the chosen profile's existing documents (every member may see every profile).
- Same date and lab, two different reports (e.g. morning and evening glucose): values differ, so no flag (AC-2).
- Older user in Calm Mode: "Skip" is the default.
- Doctor: not applicable.

## Open points
- Q7: whether comparison uses all values or only confirmed values, and whether comparison is within the chosen profile only. Working interpretation: chosen profile only, all extracted values.

## Out of scope
Partial-overlap reports; merging.
