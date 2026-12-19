# STORY-022: Typo-tolerant search over marker names and synonyms

- Requirements: REQ-012 (marker names and synonyms, tolerant of typos)
- Platforms: Android app, web app
- Role: parent who types "triglycides"
- Goal: misspelled or alternative marker names still find the right results
- Reason: users rarely spell lab test names correctly

## Acceptance criteria
"Done when" (PRD, part): **"triglycides" finds triglyceride results.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given the query "triglycides", When the core search expander runs, Then it resolves to the triglyceride marker_code | `packages/core/test/STORY-022.search-expand.test.ts` |
| AC-2 | unit | Given the query "TG", When expanded, Then it resolves to triglyceride through the dictionary synonym | `packages/core/test/STORY-022.search-expand.test.ts` |
| AC-3 | unit | Given the query "HDL", When expanded, Then it resolves to HDL cholesterol only, never to LDL or total cholesterol | `packages/core/test/STORY-022.search-expand.test.ts` |
| AC-4 | UI-mobile | Given Fixture Parent has triglyceride values from 3 reports, When the user searches "triglycides", Then results show those triglyceride values (with dates) and their 3 documents, and a link to the triglyceride trend | `e2e/mobile/STORY-022-marker-search.yaml` |
| AC-5 | UI-web | Same as AC-4 on the web | `e2e/web/STORY-022-marker-search.spec.ts` |
| AC-6 | pgTAP | Given document text containing "Triglyceride", When the text search is called with "triglycides", Then the document is returned (typo-tolerant match over `document_pages.text`; page text stored per OD-005, decided 19 Dec 2026) | `backend/supabase/tests/STORY-022_typo_search.test.sql` |
| AC-7 | unit | Given a 2-letter or 3-letter query, When fuzzy matching runs, Then only exact synonym matches are used (no fuzzy guess on very short terms; minimum length in the search config) | `packages/core/test/STORY-022.search-expand.test.ts` |

## Edge cases
- Empty: no match - as STORY-021.
- Error: as STORY-021.
- Offline: marker search over own cached values works offline (dictionary is on device).
- Permissions: as STORY-021 (all roles, own group only).
- Older user in Calm Mode: "Did you mean Triglyceride?" shown in words when the query was corrected.
- Doctor: not available in Doctor Mode.

## Out of scope
Search across document text (STORY-021); Hindi names (REQ-102).
