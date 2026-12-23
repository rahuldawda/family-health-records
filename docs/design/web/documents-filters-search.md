# Web flow: Reports list, search, filters, report details, report page

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/documents-filters-search.md` (DF-1 to DF-4; copy and keys `m.reports.*` unchanged; the UI word is "Reports", never "documents"). Names: `docs/design/NAVIGATION.md`. Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.reports.*`.
Stories: STORY-021 (AC-2 web), STORY-022 (AC-5 web), STORY-023, STORY-024 (AC-3 web: "Clear all" removes every chip), STORY-025 (AC-5 web), STORY-015 (AC-3 web), STORY-081, STORY-083, STORY-084, STORY-055, STORY-007, STORY-059, STORY-060.

## Search on the web (OD-005, decided 19 Dec 2026)

Page text and pending values are stored in Supabase, so search is family-wide and works on the web: the field searches one person or "Everyone"; the line "Also looked for: Triglycerides" and typo tolerance work as in STORY-022. The web stores no health data in the browser (ADR-006 item 8), so every search runs on the server. There is no hidden-search fallback.

## Screens

### DF-1 Reports (tab)
Regions: heading "Reports" and person button "Showing: Asha (you)"; search field with the visible label "Search reports" (not a placeholder), "Clear"; "Filter" button with count "Filter (3)"; active-filter chips (wrapping, each with a visible "Remove" control; "Clear all" when two or more); the list, grouped by year headers (newest first, "Undated" last); "Add a report" (roles that may add).
Row: type icon plus type word, date ("14 Jun 2026"), lab or hospital, person name when "Everyone" is shown, chips "2 to check", "Handwritten", "<n> out of range" with the High or Low icon plus word. The Reports page always shows the full timeline of the chosen person, grouped by year, newest first, so every year is reachable (REQ-014). "The latest 10" is only a suggestion list under the search field while it is focused and empty; it never replaces the timeline. Long timelines are paged: the first 50 reports load with the year groups visible, and a "Show older reports" button (same name as mobile; not infinite scroll) loads the next page; a "Go to year" control (same name as mobile) lists the years that have reports (2026, 2025, ... Undated): a row of links above the list at 768 and up, a button opening a list at 360, so a person can reach 2014 without paging through everything. The number loaded and the total are in words ("Showing 50 of 212 reports"); focus stays on the first new row after "Show older reports". Year headings are real headings. Key `m.reports.showOlder` (shared with mobile).

| Width | Layout |
|---|---|
| 360 | As mobile: stacked heading, person button, search field (56 px) and "Filter" below it, chips, list rows (72 px or more). "Filter" opens a full-screen dialog. "Add a report" extended button bottom right |
| 768 | Heading row: h1 left, "Add a report" right. Search field and "Filter" on one row. Chips under. The list is a table: Date, Type, Lab or hospital, Person (only when Everyone), Status. Year headers are full-width rows (`th scope="colgroup"` style group headings; real headings level 2 so heading navigation works). The Date cell holds the link to DF-3 (one link per row, plus the row is clickable as a convenience; the link is the accessible target). "Filter" opens a right-side dialog (24rem) |
| 1280 | Two columns: a persistent filter panel on the left (16rem) with the same sections as DF-2, and the results on the right (the table, up to 56rem). The panel updates results live and shows the count line "24 reports" instead of the "Show 24 reports" button (there is nothing to close). The "Filter" button is not rendered at this width (the panel replaces it); the chips row still shows active filters and "Clear all" (STORY-024 AC-3). DOM order: h1, person button, search, filter panel, chips, results, so a keyboard user reaches the filters before the long list |

Search: runs while typing with a 300 ms pause before the request (the delay is for the server, not a motion rule), the result list replaces the table, filters are kept, each row shows a one-line match preview ("...thyroid profile..."), and the line "Also looked for: Triglycerides" lists matched test names. HDL, LDL and total cholesterol are never merged. The result count is announced in a live region ("24 reports"). No results: "No reports found for 'xyz'" and the button "Clear search". Search words are not saved, logged or shown in a history; the web does not put them in the URL (no `?q=`): reason, URLs end up in browser history, logs and referrers. Filter state is kept in the page (and survives Back within the app) but not in the URL for the same reason (person and doctor names are health-adjacent). Trade-off: a filtered view cannot be bookmarked.

### DF-2 Filter
Sections as mobile: Person (multi), Year and Dates ("From", "To": three-box dates as in `family-setup.md` FS-1), Type (nine types, multi; Insurance policy is here), Test (combobox with synonyms), Doctor, Lab or hospital (comboboxes over names that exist), switch "Out of range only", Label (a fixed system list, see `slice5-6-addendum.md` S6-B4). Within one filter OR, across filters AND, date range includes both ends. At 360 and 768 the main button reads "Show 24 reports" (zero: "Show reports" `aria-disabled` with "No reports match. Change a filter."), "Clear all" at the top. Applying closes the dialog and shows chips; focus returns to "Filter". At 1280 it is the left panel described above, no dialog.
Calm: Person, Year, Type as large radio lists plus "Out of range only"; the rest under "More filters"; at 1280 Calm still uses a dialog (no persistent panel).

### DF-3 Report (title "<Type>, <date>", e.g. "Lab report, 14 Jun 2026")
Regions as mobile: header (person, type chip with "Change type" for editors, date, lab, doctor, "Edit details"); page strip; "Values in this report"; "Open file"; "Move to Trash"; disclaimer. One filled button only: "Check values" for people who may confirm and a report with values to check; otherwise "Open file". "Open file" issues a 5-minute link and opens it in a new tab (`target="_blank"` with `rel="noopener noreferrer"`; the link text says "Open file (opens in a new tab)"); the footnote "Opening a report is saved in Activity". "Move to Trash": snackbar "Moved to Trash. Undo" when the person can restore it; otherwise the dialog "Move to Trash? Only <uploader> or the owner can bring it back." (pending D2, the team lead aligns STORY-081 AC-1). **v1.1 (OD-039): not drawn in v1.** **Changed on 23 Dec 2026 (OD-037):** the button reads "Move report to Trash" and opens the reason step instead of that dialog; see `../contracts/CORRECTIONS.md` sections 1, 4 and 5.

| Width | Layout |
|---|---|
| 360 | One column in the mobile order. Page strip is a horizontal row of thumbnails that wraps (no sideways scroll), each "Page 1 of 3" |
| 768 | Header and buttons on top; below, two columns: page thumbnails (left, 12rem, stacked) and "Values in this report" (right) |
| 1280 | Two columns inside 72rem: left (28rem) the header, page thumbnails in a 2-column grid, "Open file", "Move to Trash"; right (the rest) the values table (Test, Value, Unit, Status, Range on report, Report page link "See on report"). Out-of-range values first. DOM order: header, buttons, page strip, values |

Values list rows at 768 and up are table rows: header cells Test, Value, Unit, Status, Report range, (actions). The Status cell contains icon plus word plus chips; "See on report" is a text button with the accessible name "See on report: LDL cholesterol".
In Trash: "In Trash. Deleted permanently in 22 days." and the values elsewhere read "Source deleted".

### DF-4 Report page (also reached from "See on report")
One page image, zoomable by buttons "Bigger", "Smaller", "Previous page", "Next page" (no swipe or drag-only). The source row is framed (4 px `color.primary`, 2 px surface gap) with the chip "Row for LDL cholesterol" (icon plus words). Title "Page 2 of 3". "Back" returns to where the person came from (browser Back also works because each DF-4 is a route).

| Width | Layout |
|---|---|
| 360 | Page image full width, the four buttons in a wrapping row (48 px) above it, "Back" top left |
| 768 | Image up to 44rem centred; buttons in a row under the title |
| 1280 | Image in a scrollable labelled region up to 60rem wide; the buttons in a row on top of the region; the highlighted row scrolled to the centre (instant under reduced motion) |

Alt text: "Page 2 of 3 of a lab report from 14 Jun 2026; the highlighted row is LDL cholesterol". Source-deleted values never open DF-4 (the row says "Source deleted"). Page numbers are those of the saved (optimised) copy.

## Keyboard flow and focus order
- DF-1: skip link, header, nav, then h1, person button, search field, "Filter" (or the 1280 filter panel fields), chips (each chip's "Remove" is its own button with the name "Remove filter Type: Lab report"), "Clear all", results (one link per row), "Add a report". Year headings are in the list but not Tab stops (heading navigation).
- Search field: Escape clears the text when it is not empty; no auto-submit that moves focus. The results region is `aria-live="polite"` for the count only, not for each row.
- Comboboxes: ARIA combobox pattern (arrows, Enter selects, Escape closes).
- DF-3: header controls, buttons, thumbnails (links), value rows. DF-4: "Back", zoom and page buttons, then the page region (focusable so the keyboard can scroll it).
- Focus ring and sizes: tokens section 6; W-3.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | No reports at all: "No reports yet" and, for adders, the main "Add a report" (and at 1280 the drop zone, see `upload-and-share.md`); Viewers: "Ask your family to add one". No filter match: "No reports match these filters" with "Clear all filters". No search match: above. Person with no reports: "No reports yet for Asha. Add a report for Asha" |
| Loading | Rows replaced by the words "Loading reports..." (static); search, filters stay usable. There is no cached copy to show first (nothing is stored) |
| Error | Search or filter fails: banner "We could not search. Try again." typed text and chips are kept. Report fails: `common.loadFailed` with "Try again". Page fails: "We could not open this page. Try again." |
| Offline | Banner `w.common.offlineBanner`. The list on screen stays; search, filters, "Open file", "Move to Trash", "Edit details" are disabled with "Needs a connection". The phrase "Searching your own records offline" is not used on web (nothing to search offline) |
| Locked | Not applicable (no web app lock; calm-mode.md W-5) |
| No permission | Everyone sees every person's reports and pages. Owner: all actions. Caregiver: all persons. Member: Edit details, Check values, Move to Trash on own person only. Viewer: none of those controls and no Add button. Hidden, not greyed. Restore from Trash per the matrix: "Only <uploader> or the owner can restore this" |

## Calm Mode on web
Large search field (64 px), person button, result cards (96 px minimum, `type.calm.*`) with type and date as the headline and status words below, in one column at every width (no table, no persistent filter panel at 1280). Chips say "Remove". "See on report" is a large text button. Delete is reached only from the report. Trash is in Settings. "Add a report" is the bottom outlined 64 px button (Doctor Mode is the filled one).

## Zoom, motion
200% zoom: the table at 768 and up turns into the stacked row layout of 360 (see the table note in `family-setup.md`); the filter panel at 1280 becomes the "Filter" dialog. Chips wrap. Year headings stay sticky only if they do not hide the focused row (2.4.11); otherwise they are not sticky. Reduced motion: dialogs open instantly; scroll to highlighted row is instant.

## Open points
- OD-005 decided: family-wide search on web (above).
- D1 (labels), D2 (Trash confirmation), D4 (view logging) as mobile.
- Filter state kept out of the URL: my choice for privacy; design-manager to confirm.
