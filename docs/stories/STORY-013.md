# STORY-013: Route confident values to charts and uncertain ones to review

- Requirements: REQ-008 (confident values from digital PDFs go to charts directly; uncertain ones wait for review); REQ-010 (AI suggestions always go to review)
- Platforms: shared core; backend
- Role: caregiver who wants to check only what needs checking
- Goal: values the app is sure of appear on charts at once; the rest wait in a review list
- Reason: reviewing every number on 200 reports is not realistic; wrong numbers on charts are not acceptable

## Acceptance criteria
"Done when" (PRD, part): **Confident values from digital PDFs go to charts directly; uncertain ones wait for review.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given a value from a digital text layer with confidence >= the auto-accept threshold in `thresholds.json`, When routed, Then it is saved with verification_status = `auto_accepted`, origin = `parser`, and is chart-eligible without a person's action | `packages/core/test/STORY-013.routing.test.ts` |
| AC-2 | unit | Given a value with confidence below the threshold, When routed, Then it is saved with verification_status = pending and is not chart-eligible | `packages/core/test/STORY-013.routing.test.ts` |
| AC-3 | unit | Given a value from OCR (scan or photo), When routed, Then it is pending regardless of score (OD-006, decided 19 Dec 2026: only confident values from digital PDFs are `auto_accepted`) | `packages/core/test/STORY-013.routing.test.ts` |
| AC-4 | unit | Given a value suggested by Gemini Nano (origin = `gemini_nano`), When routed, Then it is pending regardless of score | `packages/core/test/STORY-013.routing.test.ts` |
| AC-5 | unit | Given a value with marker_code null or an unrecognised unit, When routed, Then it is pending | `packages/core/test/STORY-013.routing.test.ts` |
| AC-6 | pgTAP | Given lab_values rows with each status, When the chart view/function used by trends is queried, Then it returns `auto_accepted` and `confirmed` rows and excludes `pending` and `rejected` rows | `backend/supabase/tests/STORY-013_chart_eligibility.test.sql` |
| AC-7 | unit | Given the threshold file changes, When routing runs, Then it reads the value from `thresholds.json` only (no threshold constant elsewhere in code: a test scans `packages/core/src` for numeric threshold literals in routing) | `packages/core/test/STORY-013.routing.test.ts` |
| AC-8 | UI-mobile | Given a digital fixture with 10 confident and 2 uncertain values is saved, When the user opens the person's Home, Then a "2 values to check" entry is shown, and the trend for a confident marker already shows the new point | `e2e/mobile/STORY-013-routing.yaml` |

## Edge cases
- Empty: no values - no review entry.
- Error: thresholds file missing or invalid - every value goes to pending (fail safe), test in AC-7 file.
- Offline: routing on device; values sync with the document.
- Permissions: the review list is visible to all, but only those with edit rights on the profile may act (STORY-014).
- Older user in Calm Mode: "values to check" shown only to users who can confirm them.
- Doctor: Doctor Mode shows no pending values (STORY-030).

## Open points
- Statuses are `auto_accepted`, `pending`, `confirmed`, `rejected`; origins `parser`, `gemini_nano`, `manual` (ADR-003). `auto_accepted` values are the "unverified" values of REQ-015.
- OD-006 (decided 19 Dec 2026): only confident values from digital PDFs go to charts without review, as `auto_accepted`, drawn as unverified until confirmed. Accuracy floors are proposed after the first golden run and only ever raised.

## Out of scope
Review screen (STORY-014); "source deleted" (REQ-032, other analyst).
