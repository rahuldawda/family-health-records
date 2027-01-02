# STORY-134: Check a whole report on one page (Android)

- **Role:** the owner, a caregiver, or a member for themselves, with a report whose values wait, on the phone.
- **Goal:** the same as on the web (STORY-127): check every value of a report in one place, keep tests the app does not know, and add a value the app missed.
- **Linked:** STORY-127 (rules and shared code), STORY-125 and ADR-014 (own tests), STORY-014 (one value per screen, still there as "Check one at a time"), STORY-114 (correcting), STORY-132 (the look).
- **Scope:** the Android screens. What a row needs, the groups, the forms, the cut of a row and the save are core's, the same as on the web.

## Acceptance criteria
AC1 to AC14 are those of STORY-127, on the phone. What is different or added here:
1. **Groups.** 5 rows, and 3 in Calm or from 1.5 times text size. The button waits until the picture of every row is there and every row was wholly on the screen (of a row taller than the window, both ends).
2. **The paper.** A page is drawn once by the isolated PDF service and its rows are cut from that picture. The pieces are kept in memory; the file and the page pictures are removed when the review is left, at the lock and at sign-out.
3. **The app lock.** What was ticked and put right is still there after unlocking, and the report is read again: a row somebody else answered loses its tick. It is in memory only. Leaving the page and sign-out forget it.
4. **Leaving.** The system Back, the arrow and "Check one at a time" ask first while something is ticked: save, leave without saving, or stay.
5. **The save bar** stays at the bottom, and becomes the end of the page when it would take more than a fifth of the window.
6. **One form.** "Fix", "Choose test" and the screen of an unreadable row (VR-4) are the same form: the result with its sign in one field, as the paper prints it.
7. **A missed value** can be added from the page and from the report, by who may change the report. The same value sent again after a lost answer is not added twice.
8. **"Typed by hand"** is said on the report, the page of the report, the chart's results and their details, and the value's own sheet.
9. **Own names** stand wherever the name of a listed test would: Trends, the chart, the report, the correction. A correction can change an own test's name, or move the value to a test of the list.
10. **No traces.** No name or number that was typed is logged.

## Tests
`apps/mobile/test/STORY-134.seen-and-strips.test.ts`, `STORY-134.check-page.test.tsx`, `STORY-134.check-host.test.tsx`, `STORY-134.typed-and-own.test.tsx`, `STORY-134.correct-own-test.test.tsx`, `STORY-134.ways-in.test.tsx`; the shared rules in `packages/core/test/STORY-127.*`. What needs a phone (the real pictures, TalkBack, the Maestro flows) runs in CI.
