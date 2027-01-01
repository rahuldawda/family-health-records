# STORY-128: Laptop sizes and the full width

- **Role:** a family member who reads results on a laptop.
- **Goal:** more results on the screen at once: smaller text and rows, and pages that use the window.
- **Reason:** the owner approved the laptop layout on 1 Jan 2027, after the first look at the live website. The pages were drawn for an older person's phone and then stretched. This is step 1 of 8: sizes, width and the sidebar. Later steps change what is on each page.
- **Linked:** REQ-027, REQ-034; NAVIGATION.md section 4; `docs/design/tokens.md` 5.3; STORY-121 (the sidebar), STORY-073 (large text), STORY-102 (the colours, unchanged).
- **Slice:** after 6. **Release:** v1. Web only.
- **Size:** one PR.

## Acceptance criteria
"A laptop page" is a signed-in page in the Standard look in a window of 48 rem or more.
Tests: UI-web = `apps/web/test/STORY-128.laptop.test.tsx`; browser = `e2e/web/STORY-128-laptop-sizes.spec.ts`.
1. **Sizes. Given** a laptop page, **then** body text is 14/20 and the smallest text 13/18; buttons and fields are 32 px high, a result row about 28, a report row about 32, a sidebar row 36. With a finger (`pointer: coarse`) they are 40, 40, 40 and 44. All are in rem, so browser text size still works. *(UI-web; browser)*
2. **Width. Given** a laptop page, **then** it starts 20 px beside the sidebar and fills the window up to 90 rem; a report and Trends up to 120 rem. Only running text, forms and short menus stay at 38 rem. At 768, 1024, 1280, 1366, 1440 and 1920 px no page scrolls sideways. *(browser)*
3. **Sidebar widths. Then** it is 11 rem with words and 3.25 rem with icons. **Given** no choice was made in this browser, **then** it starts with icons up to 1024 px and with words above. The person's choice wins at every width. *(UI-web; browser)*
4. **What the sidebar lists. Then** Home, Reports, Trends, Family and Activity, then the account. "More" is not there: Settings and "Sign out" are in the account. Family and Activity have no "Back", and "Back" on Settings goes to Home. *(UI-web; browser)*
5. **Phones are as before. Given** a window under 48 rem, or a phone held sideways (`pointer: coarse` and at most 30 rem high), **then** the sizes, the bar at the bottom and "More" are as before. *(UI-web; browser)*
6. **Calm is as before**, at every width. So are the pages before Home, the public pages, the colours and Android. *(UI-web; browser)*
7. **Columns. Given** a list that is too narrow for its columns, **then** the count and the date of the last result go first in Trends, then the range bar. In a report the range bar goes. The test, the result, the status, the range and the links always stay. At large text the rows are stacked and nothing is left out. *(browser)*

## Rows on the screen without scrolling
Measured on 1 Jan 2027 with the made-up family of the layout drawings, Chromium, before (STORY-121) and after.

| Rows in view without scrolling, before and after | 1440 x 900 | 1366 x 650 |
|---|---|---|
| Home | 2, now 8 of 11 | 2, now 5 |
| Reports | 6, now 18 of 18 | 3, now 11 |
| A report | 0, now 20 of 24 | 0, now 10 |
| Trends | 1, now 16 of 28 | 0, now 9 |

Measured in Chromium with made-up data, 1 Jan 2027. The new look (STORY-133) replaces these sizes.

On Home a "row" is a card until step 3 makes it a table.

## Edge cases
- Empty and error: the same words; the pages are only smaller.
- Offline: nothing here needs a request.
- Older user: Calm keeps its large sizes; browser zoom works. At 200% zoom a 1440 px window is 720 px wide, so it is the phone layout.
- The browser keeps nothing (private window): the sidebar starts by the window's width each time.
- Printing: the same rules as before; the sidebar is not printed.

## Notes for the builders
- `apps/web/src/compact.css` holds all of it. Every rule starts with `html[data-compact]`, which `App.tsx` sets only on a laptop page, so a phone and Calm cannot be reached. A unit test checks that.
- The report table loses its range bar under 58 rem of its own width, not under 41 as the layout says: until step 2 each row still has two links, and at 41 rem the table would be wider than the page.
- The Family list fills the width; its rows are one line each. Settings keeps 38 rem, so an arrow stays near its words.
- A new container query in rem was probed for a stale answer first (`apps/web/test/STORY-073.rem-container-queries.test.ts`).
- Protected tests that need a change: `docs/testing/s5-protected-amendments/amend-128-laptop-sizes.mjs`.

## Out of scope
Steps 2 to 8 of the layout: the paper beside the results, Home as a table, the chart beside its list, the new header row, report columns, adding a report on one screen, a person beside the Family list. The new range bar. Android.
