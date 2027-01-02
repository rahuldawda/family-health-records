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
10. **The way to the paper** (clinical, 2 Jan 2027). On a test's page every date is a link to the page of its report, the newest one too. On Home "Not sure, see the report" is one, and so is a result without a chart. A deleted report has none.
11. **The short disclaimer** (compliance, 1 Jan 2027) is the last line of every page with values; "Read more" opens the whole text over the page, without the internet, and Back returns to the same place. Doctor Mode keeps the whole text.
12. **Rows under a heading the app does not know** are a group of their own with the printed heading above (STORY-124, security L3).
13. **No traces.** No name or number that was typed is logged.

## Tests
`apps/mobile/test/STORY-134.seen-and-strips.test.ts`, `STORY-134.check-page.test.tsx`, `STORY-134.check-host.test.tsx`, `STORY-134.typed-and-own.test.tsx`, `STORY-134.correct-own-test.test.tsx`, `STORY-134.ways-in.test.tsx`, `STORY-134.see-links.test.tsx`, `STORY-134.read-more.test.tsx`; the shared rules in `packages/core/test/STORY-127.*`. What needs a phone (the real pictures, TalkBack, the Maestro flows) runs in CI.

## Not here
"All unverified" once beside a heading (STORY-133 has it on the web): the heading would have to stay in view while its rows scroll, which Home on Android cannot do yet. The word stands on every row nobody checked.
