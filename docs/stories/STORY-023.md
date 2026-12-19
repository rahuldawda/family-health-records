# STORY-023: Combine document filters

- Requirements: REQ-013 (filters combine)
- Platforms: shared core and backend; used by Android and web
- Role: caregiver looking for "Dad's out-of-range lipid reports from Dr. X since 2020"
- Goal: filter documents by person, year or date range, type, marker, doctor, lab, out of range only and labels, in any combination
- Reason: with hundreds of documents, one filter at a time is not enough

## Acceptance criteria
"Done when" (PRD, part): **Filters combine.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given the filter model, When built, Then it supports exactly: person, year, date range, document type, marker, doctor, lab, out of range only, labels (OD-015: the fixed system labels "Not optimised", "Handwritten", "Source deleted", "Unverified values"; no free-text labels) | `packages/core/test/STORY-023.filter-model.test.ts` |
| AC-2 | pgTAP | Given seeded documents, When filtered by person = Fixture Parent AND type = lab report AND year = 2020, Then only documents matching all three are returned (AND across filters) | `backend/supabase/tests/STORY-023_document_filters.test.sql` |
| AC-3 | pgTAP | Given two values selected within one filter (e.g. type = lab report OR prescription), When filtered, Then documents of either type are returned (OR within a filter, AND across filters) | `backend/supabase/tests/STORY-023_document_filters.test.sql` |
| AC-4 | pgTAP | Given "out of range only", When filtered, Then only documents with at least one chart-eligible value flagged out of range are returned (flag rule pending Q11) | `backend/supabase/tests/STORY-023_document_filters.test.sql` |
| AC-5 | pgTAP | Given marker = HDL cholesterol, When filtered, Then only documents holding an HDL value are returned, not documents holding only LDL or total cholesterol | `backend/supabase/tests/STORY-023_document_filters.test.sql` |
| AC-6 | pgTAP | Given a date range 1 Jan 2019 to 31 Dec 2019, When filtered, Then documents dated on both end dates are included | `backend/supabase/tests/STORY-023_document_filters.test.sql` |
| AC-7 | pgTAP | Given filters and the search text from STORY-021 together, When run, Then results satisfy both | `backend/supabase/tests/STORY-023_document_filters.test.sql` |
| AC-8 | unit | Given filters and offline mode, When applied to the offline cache, Then the same filter logic returns the same results for own-profile documents as the server does (shared core filter function, compared on a fixture set) | `packages/core/test/STORY-023.filter-model.test.ts` |
| AC-9 | unit | Given the filter and document edit screens' models, When inspected, Then the label options are exactly "Not optimised", "Handwritten", "Source deleted", "Unverified values" from `packages/core` and no API or UI path accepts a free-text label (OD-015) | `packages/core/test/STORY-023.filter-model.test.ts` |
| AC-10 | pgTAP | Given documents carrying the system labels "Not optimised" and "Handwritten", When filtered by label = "Handwritten", Then only documents with that label are returned; "Source deleted" matches documents with a `source_deleted` value and "Unverified values" matches documents with at least one `auto_accepted` value | `backend/supabase/tests/STORY-023_document_filters.test.sql` |

## Edge cases
- Empty: no matches - "No documents match these filters" with "Clear all filters".
- Error: filter query fails - message; filters kept.
- Offline: own profile only (AC-8), with a notice.
- Permissions: all roles may filter every profile in their group; no other group's data.
- Undated documents: excluded by year/date filters (see STORY-025).
- Older user / doctor: see STORY-024.

## Open points
- OD-015 (decided 19 Dec 2026): labels are the fixed system labels "Not optimised", "Handwritten", "Source deleted", "Unverified values"; document type, lab and doctor stay as their own filters; no free-text labels in the MVP. AC-9 tests that no control creates a free-text label.

## Out of scope
Chips UI (STORY-024); saved filters.
