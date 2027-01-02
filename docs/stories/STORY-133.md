# STORY-133: The website in the new look

- **Role:** a family member who reads results on a laptop, or on a phone's browser.
- **Goal:** the whole website in the look the owner chose on 1 January 2027.
- **Reason:** STORY-132 brought its colours, type and fonts; the pages themselves were still the old ones.
- **Linked:** REQ-015 to REQ-019, REQ-027; `docs/design/look/components.md` (the written design); STORY-121 (the sidebar), STORY-128 (the full width), STORY-130 (the bar), STORY-132 (the tokens).
- **Slice:** 5 (before the first family build). **Release:** v1. Web only.
- **Size:** several commits, in this order: sidebar; Home; emergency card; sign-in and invite; the other pages; phone width.

## Acceptance criteria
Tests: core = `packages/core/test/STORY-133.*.test.ts`; web = `apps/web/test/STORY-133.*.test.tsx`; browser = `e2e/web/STORY-133-new-look.spec.ts`.
"A laptop" is a window of 48 rem or more in the Standard look that is not a phone held sideways (STORY-128).

1. **Three groups. Given** Home on a laptop, **then** the results stand under "Out of range", "In range" and "No range or not sure", each result in exactly one, all of them at once. The newest report comes first; nothing is ranked. *(core; web; browser)*
2. **A row** says the short name, the number, the unit, the bar, the range and, out of range, High or Low. A result that is not from the newest report says "Older" and its date. One that nobody has checked says "Unverified", and its mark is hollow. One without a status says why. A value that waits for its check is not there, only counted in "6 values to check". *(core; web)*
3. **Screen reader and keyboard. Then** a row is read with the test's full name, the value, the status and the range. Tab goes to each list once; the arrow keys go through all rows, and the row reached is the chosen one. *(web; browser)*
4. **The chosen test** is large beside the list: number, status, range, date and its results over time. Its name leads to the test's page, and Back returns to the same row. *(web; browser)*
5. **Nothing out of range, or something Home cannot draw: then** it is said as before, with the words of STORY-028. *(web)*
6. **The chart. Then** the limits are lines with the range between them; each point has the mark of its own report's status; where an older report printed another range, the grey part changes at that report's date. *(core; browser)*
7. **The theme** colours the emergency card, the one filled button, a tick and a dot, and nothing else. *(web)*
8. **Calm** keeps its layout and its text sizes; what it takes from the look is in 30. *(browser)*
9. **The emergency card** is drawn as a card with the name, the birth date, the blood group, the allergies and the contact; conditions, medicines and the date of the last change stand beside it, or below when there is no room. It is read in that order. The blood group is shown with a drawn plus or minus and said in words ("AB negative"). *(core; web; browser)*
10. **Nothing is cut. Given** more than two allergies, a long entry, a long name or contact, or large text, **then** the card grows; every entry is there, as typed. From three entries on the heading counts them. *(core; web; browser)*
11. **No card, a failed read, offline: then** the page says so and draws no card. *(web)*
12. **One step. Given** Home, which speaks of one person, **then** "Emergency card" opens that person's card. *(browser)*
13. **Before signing in.** Sign-in and the invite are one large line under the blank card, the main button, and what must be known in small words. "Continue with Google" is the dark version of Google's own button (fill #131314, border #8E918F, words #E3E3E3, its sign in its own colours), the same in every theme, on a light and on a dark page; "Join" is ink. The field for an invite link opens with "I have an invite link". The words of STORY-121 and the text about Google stay. Nothing is loaded from Google before the button is pressed. *(web; browser)*
14. **One report.** One line says its type, whose it is, when and from where; what waits, "Download" and three dots with the rest stand at its end. The values stand in groups in the order of the paper; High, Low and waiting ones are not moved. *(core; web; browser)*
15. **The paper beside the values** shows the page of the chosen value with its row framed; it stays while the list scrolls, can be turned, and opens large with a press. If it can't be shown it says why, and the values stay. *(web; browser)*
16. **Trends** shows every test at once, in groups, each with its newest number, its state and its line with the range behind it; all lines span the same days. A test that is not in the newest report says its date. The name of a group opens its tests in one chart, where STORY-027 has one. *(core; web; browser)*
17. **One test** shows the newest number large, the chart with the numbers, and all results as a list, newest first. A date opens its report with that value chosen, where it can be corrected. "Add a test" opens the chart of several tests. *(web; browser)*
18. **Reports** is a list on the page itself: date, type, place, what is out of range and what waits, under each year. *(browser)*
19. **Family** is one list: initials, name, relationship, age and role. The chosen person stands beside it with the ways to their results, reports and emergency card; going there makes that person the current one. What a role may not do is not drawn. *(core; web; browser)*
20. **Settings** is one page: the four colours as small cards, light or dark, Standard or Calm, and the account. Each choice applies at once. *(web; browser)*
21. **Add a report** is a page beside the sidebar with one place to drop a file and "Choose a file". Cancel, Escape and the sidebar leave it. Once a file is chosen the sidebar is seen but not used, because leaving would lose the work. *(web; browser)*
22. **Check before saving** shows the file beside the fields, page by page. It is the copy that will be stored, drawn on the device; nothing is asked of the server for it. If a page can't be drawn it says so, and the report can still be saved. *(web; browser)*
23. **While Home reads, and when it can't.** Still grey lines stand where the results will be; nothing moves. A failed read says so and can be tried again. A person with no reports has "Add a report" under the words, where the role may add. *(web; browser)*
24. **The other pages** (the ones with their own markup) have the arrow before the title on a laptop, and the buttons, lists and surfaces of the look. *(browser)*
25. **Home on a phone** (a window under 48 rem, or a phone held sideways) has the name as its title, the emergency card small in the corner, the date of the latest report and "6 values to check" in one line, and the three groups as rows: name with High or Low under it, the bar with its limits, the number with its unit. A row opens its test. *(web; browser)*
26. **One report on a phone** has the ways to its pages, then its values as the same rows. A press on a value shows "See on report" and, where allowed, "Correct" under it. *(web; browser)*
27. **The bar at the bottom** is Home, Reports, Add, Trends, Family. "Add" opens "Add a report" from every page that has the bar; a viewer has no "Add". Settings and Activity stand behind the name on Home; Settings also behind your initials on Family. There is no "More". *(web; browser)*
28. **Large text and narrow phones.** At 320 px and at 200% text nothing is cut and no page scrolls sideways; from about 1.3 times the text size the name of a row has a line of its own. Every control is at least 48 px high. *(browser)*
29. **Half-typed forms stay. Given** something typed in "Add a person" or for a row that could not be read, **when** another page is opened from the sidebar, **then** it is still there on return. It is in memory only and ends with Save, "Back" in "Add a person", "Not a test result", and every sign-out. *(web)*
30. **Calm in the look** (the owner, 2 January 2027, OD-068). Calm has the colours and themes of the look, its emergency card (the name, the birth date, the blood group drawn and said in words, allergies and the contact on it; "Call" in reach at the bottom), the way to that card as the card itself, a status as a sign and a word in its colour, and the grey bar. Its text sizes stay. *(web; browser)*
31. **The date leads to the report** (clinical decision, 2 January 2027; replaces "See on report" on Home, STORY-028 AC-8). In the large part on a laptop, and for every result on a test's page, the date is an underlined link to the page of its report with the row framed, spoken as "See on report: Hemoglobin, 12 Dec 2026". On a phone "Not sure, see the report" on Home is such a link, and so is a result without a chart. A deleted report has none. *(web; browser)*
32. **"All unverified" once** (clinical and compliance decisions, 2 January 2027). Only when nobody has checked any row under "Out of range" or "In range", the heading says "All unverified" and stays in view while its rows pass; the rows keep the hollow mark, and a screen reader still hears "Unverified" on each. With one checked row the word stands on each of the others; a row without a bar always keeps it. The large part, a test's page and a report say it for each value. "?" explains the hollow mark. *(web; browser)*

## Notes for the builders
- The paper is asked for as soon as a report is opened on a laptop, so Activity says "opened" then, not only after "See on report". It is one of the 300 links an hour a person may use; the pages after the first ask for none.
- The dictionary's order stands in for the order on the page: `chart_values` gives the page of a value but not its place on it. To have the paper's own order, that function needs one more column.
- In the small sidebar the current page has a heavier line, not only darker ink: colour alone is not enough (WCAG 1.4.1).
