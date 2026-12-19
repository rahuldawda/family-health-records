# STORY-021: Search the text of documents, including scanned ones

- Requirements: REQ-012 (search across document text)
- Platforms: Android app, web app
- Role: parent in a doctor's waiting room looking for "that thyroid report"
- Goal: type a word and find every document whose text contains it, scanned reports included
- Reason: a decade of reports is useless if you can't find the one you need

## Acceptance criteria
"Done when" (PRD, part): **"thyroid" finds a scanned 2016 report.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given the scanned (image-only) synthetic fixture "2016 thyroid profile" has been uploaded for Fixture Parent, When the user searches "thyroid", Then that document is in the results, showing person, date (2016) and type | `e2e/mobile/STORY-021-document-search.yaml` |
| AC-2 | UI-web | Same as AC-1 on the web | `e2e/web/STORY-021-document-search.spec.ts` |
| AC-3 | integration | Given a scanned page, When the upload pipeline runs, Then OCR text of every kept page is produced on the device and stored with the document for search in `document_pages.text` in Supabase (OD-005, decided 19 Dec 2026) | `apps/mobile/test/STORY-021.ocr-text-indexed.test.ts` |
| AC-4 | pgTAP | Given documents with stored page text, When the search function is called with "THYROID", "Thyroid" or "thyroid", Then results are the same (case-insensitive) and include only documents in the caller's group | `backend/supabase/tests/STORY-021_search_documents.test.sql` |
| AC-5 | pgTAP | Given a document in the trash, When searched, Then it is not in normal results | `backend/supabase/tests/STORY-021_search_documents.test.sql` |
| AC-6 | UI-mobile | Given a search with no match, When run, Then "No documents found for 'xyz'" is shown with a way to clear the search | `e2e/mobile/STORY-021-document-search.yaml` |
| AC-7 | unit | Given search terms, When the query is built, Then no search term is written to logs or analytics (logger spy) | `packages/core/test/STORY-021.search-query.test.ts` |

## Edge cases
- Empty: empty search box shows recent documents, not every document.
- Error: search fails - message and "Try again"; typed text kept.
- Offline: searches only own profile's cached documents, with a notice "Searching your own records offline".
- Permissions: every role, including viewer, searches every profile in the group; nobody sees another group's documents (AC-4).
- Older user in Calm Mode: search on the Reports tab with a large box; results as large cards.
- Doctor: no search in Doctor Mode (one person, summary and trends).
- Handwritten documents: OCR text may be searchable but is never used to read medicines (STORY-020).

## Open points
- OD-005 (decided 19 Dec 2026): page text is stored in `document_pages.text` (ADR-003) for family-wide search. Text is extracted on the device; the server only stores and searches it. No images other than the optimised file and no OCR intermediates leave the device.

## Out of scope
Typo tolerance and marker synonyms (STORY-022); Hindi text (REQ-102).
