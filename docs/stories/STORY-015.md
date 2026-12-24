# STORY-015: Every value links to its source page

- Requirements: REQ-008 (every value links to its page); principle "every number traceable to its page"
- Platforms: Android app, web app
- Role: parent or doctor who wants to see where a number came from
- Goal: tap any value (in lists, summary or chart point) and see the page it came from with the row highlighted
- Reason: trust: every number can be checked against the original report

## Acceptance criteria
"Done when" (PRD, part): **every value links to its page.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | pgTAP | Given the lab_values table, When a row is inserted without source page number or document id, Then the insert is rejected (NOT NULL / check constraint) | `backend/supabase/tests/STORY-015_value_source_required.test.sql` |
| AC-2 | UI-mobile | Given a confirmed value on a trend chart, When the user taps the point and then "See on report", Then the source document opens at the source page with the row highlighted | `e2e/mobile/STORY-015-source-link.yaml`; from the report's own list and pages: `e2e/mobile/STORY-015-source-link-report.yaml` |
| AC-3 | UI-web | Given a value in the document's values list, When the user clicks "See on report", Then the page opens with the row highlighted | `e2e/web/STORY-015-source-link.spec.ts` |
| AC-4 | golden | Given every fixture, When values are extracted, Then each value's page number and bounding box overlap the expected row box in `expected.json` (overlap target in golden config) | `packages/core/test/golden/STORY-015.source-location.test.ts` |
| AC-5 | unit | Given pages were removed during optimisation (STORY-007), When page numbers are stored, Then they refer to the stored (optimised) copy | `packages/core/test/STORY-015.page-mapping.test.ts` |
| AC-6 | contract | Given any member of the group, When they request a signed download URL for the source document, Then it is returned and expires within 5 minutes; a caller outside the group gets 404 (ADR-004: rows RLS does not return are 404, not 403) | `backend/supabase/functions/tests/STORY-015.download-url.test.ts` |
| AC-7 | UI-web, UI-mobile | Given the details of a chart point, its row in "Show as list" or a value in a report's list, When any role that can see the person opens it, viewers included, Then "See on report" is there and works while the report exists; Given the report is in Trash or gone, Then "See on report" is not there and "Source deleted" says why (CD-Q10, team lead, 23 Dec 2026) | `apps/web/test/STORY-015.see-on-report.test.tsx`; `apps/mobile/test/STORY-015.see-on-report.test.tsx` |

## Edge cases
- Empty: not applicable (every value has a source by AC-1).
- Error: download fails - plain message, "Try again".
- Offline: own profile's page opens from the encrypted cache if cached (REQ-030); otherwise "Needs a connection".
- Source deleted: link replaced by the "source deleted" label (REQ-032, other analyst).
- Permissions: every role, including viewer, may open the source page (view every profile).
- Older user in Calm Mode: "See on report" is a large text button, not just a tap on the number.
- Doctor: Doctor Mode allows opening the source page read-only and returning with one "Back" tap.

## Out of scope
Annotating pages.
