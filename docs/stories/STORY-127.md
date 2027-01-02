# STORY-127: Check a whole report on one page (web)

- **Role:** the owner, a caregiver, or a member for themselves, with a report whose values wait.
- **Goal:** check every value of the report without opening a screen for each one, keep tests the app does not know, and add a value the app missed.
- **Reason:** the owner, 1 Jan 2027, half way through a long report: "Checking and approving one value at a time is too cumbersome."
- **Linked:** the approved design "Check values: many at once, new tests, missing values"; ADR-014 and STORY-125 (server and shared rules); STORY-014 (one value per screen, still there as "Check one at a time"); STORY-114 (correcting).
- **Scope:** the website. The shared parts (`packages/core/src/review/check-all.ts`, `row-form.ts`, `strip.ts`) are ready for Android.

## Acceptance criteria
Tests: core = `packages/core/test/STORY-127.*.test.ts`; web = `apps/web/test/STORY-127.*.test.tsx`; browser = `e2e/web/STORY-127-check-whole-report.spec.ts` (a made-up report with 92 waiting rows).
1. **Open it. Given** one report with waiting values, **when** "Check them" or "Check values" is pressed, **then** all its waiting values are on one page. With several reports the list of reports comes first. A viewer gets no page to answer on. *(web; browser)*
2. **What to check first. Given** the page, **then** rows in doubt come first, each with one line saying what to check; then tests the app does not know; then clearly read rows. Rows never move while the person works. *(core; web; browser)*
3. **The paper beside it. Given** a row, **then** the picture of that row is cut from the real page, with letters at least as large as 12 px text (18 px in Calm), in pieces where the whole row is too wide. The file is fetched once and each page is drawn once. *(core; browser)*
4. **Tick, then save. Given** the page opens, **then** nothing is ticked. A tick saves nothing. One button saves everything ticked. *(core; web; browser)*
5. **Group tick. Given** clearly read rows, **then** one button ticks a group (8, on a phone 5, in Calm or with large text 3), only after every picture of it is there and every row was on the screen. Rows in doubt, new tests, rows without a picture and rows whose picture cannot be read are never in it. Readable means that the paper's letters are drawn at least as large as 12 px text (18 px in Calm), times the person's text size: the smallest text they chose to read. Which reasons leave no doubt is one list in `packages/core/src/extraction/wait-reason.ts`, from `docs/clinical/check-groups.md`; a reason the app does not know is a doubt. *(core; web; browser)*
6. **Fix. Given** any row, **when** "Fix" or "Choose test" is pressed, **then** one form opens with name, value, unit and range filled in from the paper. Choosing another test empties nothing. "Done" comes back to the same place with the row ticked. *(core; web; browser)*
7. **Not a result. Given** a row that is no test result, **then** it can be marked so, and undone until Save. *(core; browser)*
8. **A part fails. Given** some rows were not saved, **then** they are still ticked and the page says how many; a row somebody else answered says so and leaves the count. *(core; web)*
9. **Nothing is lost by accident. Given** ticks that are not saved, **when** the person leaves, **then** the page asks: save, leave without saving, or stay. Offline the ticks stay. They are kept in memory only. *(core; web; browser)*
10. **A missed value. Given** the page or the report itself, **when** "Add a missing value" is pressed, **then** the page of the paper shows a tick beside each row in the app, and a typed value is saved at once. The same test twice is asked about first. *(browser)*
11. **Always said. Given** a value that was typed in, **then** the report, the report page, its own sheet and Trends say "Typed by hand". *(web; browser)*
12. **Own names. Given** a test that is not in the list, **then** its printed name stands wherever the name of a listed test would, and the row is not called unreadable. *(core; web)*
13. **Each number once. Given** the page, **then** the title says how many values wait, and no other line repeats it. *(web)*
14. **No traces.** Addresses hold ids only; no value or name is in a log or in the browser's storage. *(web; browser)*

## Edge cases
- Narrow window or enlarged text: one column, nothing runs out sideways. The save bar ends the page when it would cover more than a fifth of the window.
- A value from before the reasons were stored: "Check every part of this row."
- It cannot be read whether a page is digital: the page counts as a scan, so more rows get a tick of their own.
- The paper does not say whether a new test is of blood or of urine: the row and its form ask for it ("Blood or urine? If your paper says, add it to the name."), until the name says it.
- The heading above a row is not known to the app (`heading_unknown`): on a digital page such rows are groups of their own, with the printed heading above ("Printed above: ..."), because its words may say that the results are old or somebody else's. Without its words, or on a scan, each row is in doubt.
- A row stored before names were kept: its name is taken from its printed line. It is called unreadable only when no name or no number was read.
- No positions of rows known: no ticks on the page of the paper, and the line says to find the row.

## Out of scope
The Android screens; the compact look for the other pages of the website.
