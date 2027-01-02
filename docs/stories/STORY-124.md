# STORY-124: A real laboratory report is read without checking every row

- **Role:** a caregiver who uploads a family member's digital health check-up (a PDF with a text layer).
- **Goal:** most results need no check; only the doubtful ones wait, and those arrive filled in with what the report prints.
- **Reason:** the first use with a real check-up, 1 Jan 2027: few names were known, no value was accepted without a person, and checking them one by one was given up half way.
- **Linked:** STORY-123 (the 312 tests), STORY-108 (certain file, possible ranges), STORY-117 (range and unit on one scale), STORY-013 (share accepted), `docs/clinical/range-scale-mismatch.md`.
- **Slice:** 5. **Release:** v1, web and Android (the reader is shared).
- **Size:** one PR, `packages/core` only. No migration.

## Acceptance criteria
Tests: `packages/core/test/STORY-124.{names,layout,certain-row,letterhead-pdf,heading-unknown,bun-or-urea,other-results,far-outside}.test.ts`. Pages, laboratory, people and values are made up (`test/helpers/checkup.ts`, two layouts).
1. **Names. Given** a label made only of names of ONE test, neutral words (serum, blood, level, a method in brackets) and a short laboratory code in front, **then** it gives that test. "Chol" is read as cholesterol. A name with a wrong letter is only suggested (STORY-016). A word left over, of another test or of another sample, gives no test. A label put together from parts is never as good as a printed name for the rules of 3. *(names: over the whole dictionary)*
2. **Layout. Given** a heading and a method line for each test, notes between tests, or a patient and sample block on every page, **then** every row is found with its value, unit and name, no row gets another test, and at least 60 of the 93 rows need no person. *(layout)*
3. **A row that proves itself. Given** a digital PDF, the exact listed name, the test's own unit, no mark beside the value and a value inside two limits printed on the same line, **then** the value is accepted, also for a look-alike test, a test without a sourced possible range and (on a page that prints its own patient and sample) a ratio without a unit. A row of these three kinds waits when the value is outside the range, when only one limit is printed, when anything disagrees, or when the text comes from OCR. *(certain-row: rows, units, ranges, names and headings exchanged)*
4. **Ranges. Given** one complete range on the row's own line, **then** its limits are kept, whatever the notes or the lists of its neighbours say. **Given** a list of tiers (Desirable, Borderline, High), **then** no limit is read and nothing says High or Low. *(certain-row)*
5. **The dangers stay covered. Given** another sample, another person, old results, a quality-control page or two dates, **then** nothing they touch is accepted. A heading vouches for its rows only when every word of it is known; a sentence, a note or a last line that speaks of other results holds the rows it is about. *(layout, certain-row, other-results, and every hold fixture of STORY-108, unchanged)*
6. **A letterhead is no scan. Given** the same picture under the text of every page, **then** the pages are read as digital text; a page-sized picture of its own on each page is a scan. *(layout, letterhead-pdf)*
7. **A row without a test arrives filled in. Given** such a row, **then** `printedRow()` gives its printed name, value, unit, range and the test its name points to, as a suggestion. *(names)* The two review screens do not call it yet.
8. **Why it waits. Given** a digital row whose only doubt is a heading above it that the app does not know, **then** it waits with `heading_unknown`; with old results, a comparison, another person or sample, a control, words that may be a person's name or half of a test's name, or a second doubt about the row itself, **then** with `row_context`. *(heading-unknown)*
9. **BUN or urea. Given** a row named BUN in mg/dL, **then** it is accepted only with a range found for BUN and not for urea (`docs/clinical/bun-or-urea.md`). **Given** a file that prints both, **then** both wait when they do not fit each other, whatever their ranges. *(bun-or-urea; golden: rc27, rs35)*
10. **Far outside its range. Given** a digital value with no mark that is more than 5 times its printed high limit, or less than a fifth of its printed low one, **then** it waits with `far_outside_range`, for every test alike (`docs/clinical/far-outside-range.md`). *(far-outside)*

## Edge cases
- Empty: a name without a value gives no result, as before.
- Error: text that cannot be read, or a range in another unit than the value: the value waits.
- Offline: all of it runs on the device.
- Permissions: unchanged.
- Older user: fewer rows to check, and no new screen.

## What still waits, and why
- **A result in words** (Negative, Pale yellow): the database turns an accepted value without a number back to waiting. This needs a migration and a decision.
- **No range, or one limit** on a test with no unit or no sourced possible range: nothing on the row proves the value.
- **"< 10" and "> 90":** a bound, not a number.
- **Names the dictionary itself marks as not certain** (a label of vitamin D with two meanings, T3, urine protein), and a look-alike whose row does not prove it (estimated average glucose without a range): clinical rules, not changed here.

## Notes for the builders
- **Protected tests, applied:** `docs/testing/s5-protected-amendments/amend-s124-certain-rows.mjs` (one changed assertion, one changed fixture routing, one row of test data; agreed by the qa-lead on 1 Jan 2027). It goes with `amend-s123-dictionary-growth.mjs`.
- **Known limit.** A value printed outside its range with no mark is accepted when the test has a sourced possible range and the laboratory marks nothing in the whole file, up to 5 times outside (criterion 10).

## Out of scope
Checking many values at once (the "check all" screens), the review screens, scans and photos (no rule is relaxed for them).
