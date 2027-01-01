# Flow: Reports list, search, filters, report details, report page

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md` ("Reports" is the tab; the word "documents" is not used in the UI). Tokens: `docs/design/tokens.md`. Key prefix `m.reports.*`.

Purpose: find any report fast, by words or filters, see the timeline by year, open a report and its source pages.

Stories: STORY-021 (search text), STORY-022 (typo-tolerant, marker synonyms), STORY-023 (filters combine), STORY-024 (removable chips), STORY-025 (timeline by year, newest first), STORY-015 (see on report), STORY-081 (Trash), STORY-083 and STORY-084 (source deleted), STORY-055 (insurance is a filter on type), STORY-007 (removed page count), STORY-059/060 (role rights).

## Screens

| ID | Title | One main action |
|---|---|---|
| DF-1 | Reports | Add a report (extended button; roles that may add) |
| DF-2 | Filter (sheet) | Show <n> reports |
| DF-3 | Report | Check values (people who may confirm and values wait); otherwise Open file |
| DF-4 | Report page | Back |

### DF-1 Reports (tab; both modes)
Regions, top to bottom:
1. Top bar title "Reports"; person button "Showing: Asha (you)" (the list is a timeline per person, REQ-014; "Everyone" is a choice in the person sheet and in the Filter sheet).
2. Search field, 56 dp, label "Search reports" always visible above (not placeholder only), clear button "Clear". Calm: the field is 64 dp with `type.calm.body`.
3. "Filter" button (outlined, icon filter_list, words "Filter" and a count "Filter (3)") at the right of the search field row.
4. Chip row of active filters, wrapping (not a single scrolling line, so nothing is hidden), each chip 48 dp high: "<Filter>: <value>" and a remove control. The chip is announced "Type: Lab report, remove filter, button". Calm: chip text plus the word "Remove" (not only an x icon). Last chip "Clear all" (text button) when two or more.
5. The list: year headers ("2026", "2025", ... then "Undated" last) sticky, newest first inside each year; groups by year (STORY-025). A row (72 dp or more): type icon plus the type word, date ("14 Jun 2026"), lab or hospital, person name when "Everyone" is shown, status words where relevant: "2 to check" (chip), "Handwritten" (label chip), "<n> out of range" with the High/Low icon plus word. No colour-only cues.
6. Extended button "Add a report" bottom right (icon add); not shown for Viewers.
The Reports tab always shows the full timeline for the person (REQ-014): every year back to the oldest report, year groups newest first, "Undated" last. It loads in pages: the newest year first, then "Show older reports" (a 64 dp button at the end of the loaded years, also loaded automatically when the last year header is reached by scrolling, so there is a button alternative to scrolling) and a year jumper "Go to year" (a button above the list that opens a list of years that have reports, 56 dp rows) so a person can reach 2016 in two taps. The count line "Showing 2026 to 2022. 31 older reports" is text, not only a scroll position. "Latest 10" applies only to the suggestions panel shown under the search field while it is focused and empty (STORY-021: a short list of recent reports, not the whole timeline). Undated reports are excluded by year and date filters.
Keys `m.reports.title|search.label|filter|chips.clearAll|group.undated|row.toCheck`.

Search scope (OD-005, decided 19 Dec 2026): every person in the family, using the page text stored on the server; a result row names the person. Search behaviour: runs on type; results replace the list and keep the filter chips; each result shows the type, date and person (STORY-021 AC-1) and a one-line match preview ("...thyroid profile..."). Typo tolerance (STORY-022): "triglycides" finds triglyceride results; a line under the field "Also looked for: Triglycerides" shows the test names the app matched (transparent expansion; HDL, LDL and total cholesterol are never merged: a search for "cholesterol" shows each as its own matched name). Search words are never saved, logged or shown in a history (STORY-021 AC-7). No results: "No reports found for 'xyz'" and the button "Clear search".

### DF-2 Filter (bottom sheet, full height at 200% font)
Sections, each a heading plus options (52 dp rows): "Person" (everyone in the family, multi), "Year" and "Dates" (year list, or "From" and "To" date fields typed or picked), "Type" (the nine types, multi; Insurance policy is here so policies are "filterable like other documents"), "Test" (typeahead over test names with synonyms; HDL, LDL are separate entries), "Doctor", "Lab or hospital" (typeahead over names that exist in the data), switch "Out of range only" (words On/Off). There is no separate "Label" section and no free-text labels: the fixed list is document type, lab and doctor (OD-015, decided 19 Dec 2026).
Rules: within one filter values are OR (Lab report or Prescription); across filters AND (STORY-023). Date range includes both end dates. Main button at the bottom "Show 24 reports" (count updates live; with zero: "Show reports" disabled with the reason line "No reports match. Change a filter."). Text button "Clear all" at the top. Applying closes the sheet and shows chips. Offline: works on the saved copy of own reports and says "Searching your own records offline".
Calm: the sheet offers only Person, Year and Type as large radio lists plus "Out of range only"; the rest sits under "More filters". Keys `m.reports.filter.*`.

### DF-3 Report (level 2; title "<Type>, <date>", e.g. "Lab report, 14 Jun 2026")
Regions:
1. Header: person, type chip ("Change type" for editors), date, lab, doctor (suggestions confirmed at save; editable by those who may edit through a text button "Edit details").
2. Page strip: thumbnails of pages with page numbers in words ("Page 1 of 3"), tap opens DF-4. Line "2 pages were removed when this was saved (blank pages)" when `removed_page_count` is above 0.
3. "Values in this report": the read-only list defined in `value-review.md`. If values wait: banner "3 values to check" with the button "Check them" (editors) or text without button (others). Out-of-range values come first, each with the status triple and "Report range 150 to 199 mg/dL".
4. "Open file" outlined button (issues a 5-minute link; opening is the logged "viewed" event; the footnote under it: "Opening a report is saved in Activity", STORY-070).
5. "Move to Trash" outlined button (error style text and icon delete) for those allowed. Behaviour (DISCOVERY_SUMMARY D11): the report disappears at once with snackbar "Moved to Trash. Undo" when the person doing it can restore it (they uploaded it, or they are the owner). When they cannot restore it (a Member trashing another person's upload on their own person), a plain dialog first says "Move to Trash? Only <uploader> or the owner can bring it back." with "Move to Trash" and "Cancel".
   **v1.1 (OD-039): not drawn in v1.** **Changed on 23 Dec 2026 (OD-037):** the button reads "Move report to Trash" and opens the reason step instead of the plain dialog; see `../contracts/CORRECTIONS.md` sections 1, 4 and 5.
6. Disclaimer footer.
Main action: for people who may confirm and a report with values to check: "Check values" is filled; otherwise the screen is read-only with the "Open file" button as the filled one. (One filled button only.)
Source deleted: when a report is in Trash the page shows "In Trash. Deleted permanently in 22 days." and its confirmed values elsewhere are labelled "Source deleted".

### DF-4 Report page (level 3; also reached from "See on report" anywhere)
Shows one page image full width (zoomable; buttons "Bigger", "Smaller", "Previous page", "Next page"; no swipe-only). The source row is highlighted with a 4 dp frame in `color.primary` and a label chip "Row for LDL cholesterol" beside it (icon + words, not colour only). Top bar "Page 2 of 3" and "Back" (one tap returns to where the user came from). Download failure: "We could not open this page. Try again." Offline: from the saved copy if saved, else "Needs a connection". Value links whose source was deleted do not open this screen: the row shows "Source deleted" (STORY-084 AC-2). In Doctor Mode this same screen is read-only with no other controls (`doctor-mode.md` DM-3).
Page numbers are those of the saved (optimised) copy (STORY-015 AC-5).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | DF-1 no reports at all: "No reports yet" and for adders the main button "Add a report"; Viewers: "Ask your family to add one". No filter match: "No reports match these filters" with "Clear all filters". No search match: see above. Person with no reports: "No reports yet for Asha. Add a report for Asha" |
| Loading | List rows as placeholders with the word "Loading reports..."; filter and search stay usable; cached rows show first |
| Error | Search or filter fails: banner "We could not search. Try again." typed text and chips are kept. Report fails: `common.loadFailed` with Try again. Page fails: as above |
| Offline | Banner. Own person's saved reports are listed, searched and filtered with the notice "Searching your own records offline"; other people show "Available when online" and are not listed; Open file and pages work only if saved; Trash and Edit need a connection |
| Locked | Lock screen CM-6; the recents thumbnail is blank; deep links to a report wait behind the unlock |
| No permission | Everyone sees every person's reports and pages. Owner: all actions. Caregiver: all persons. Member: Edit details, Check values and Move to Trash on own person only. Viewer: none of those controls; no Add button. Hidden, not greyed. Restore (Trash) per matrix: owner anything, others own uploads, with "Only <uploader> or the owner can restore this" |

## Calm Mode variant
The Reports tab shows a large search field at the top (64 dp), the person button, then result cards (96 dp minimum, `type.calm.*`) with type and date as the headline and the status words below; chips are large and say "Remove"; Filter opens the short sheet above; "See on report" is a large text button not just a tap on a number; delete is reached only from the report (level 2). Trash is in Settings, not a tab. Add a report is the bottom outlined 64 dp button because Show Doctor is the filled one.

## Accessibility
Search field has a visible label and is announced "Search reports, edit box". Year headers are headings (TalkBack heading navigation). Each row is one focus stop with the label "<type>, <date>, <lab>, <person>, <n> out of range". Chips: 48 dp, announced as in STORY-024 AC-4. The filter sheet traps focus, announces its title, first focus is the heading. Result count change is announced ("24 reports"). 200% font: rows grow, never truncate; chips wrap. Page image: text alternative "Page 2 of 3 of a lab report from 14 Jun 2026; the highlighted row is LDL cholesterol". Row highlight is a frame plus the label.

## Decisions
- OD-005 (decided 19 Dec 2026): page text and pending values are stored on Supabase, so search covers every person in the family and review works on another device.
- OD-011 (decided 19 Dec 2026): a Member cannot restore another person's upload on their own person (matrix as written). Move to Trash therefore shows one short confirm when the actor cannot restore it themselves, and uses undo otherwise.
- OD-015 (decided 19 Dec 2026): fixed filter list (type, lab, doctor), no free-text labels. "Handwritten" stays a chip on rows, not a filter.
- OD-021 (decided 19 Dec 2026): Activity keeps 12 months; "Opening a report is saved in Activity" footnote stays.

## Interim (slice 5-6) (added 20 Dec 2026; S5-B9, S5-B10, S6-B3, S6-B4)

### DF-1 Reports in S5-B9 (before search and filters)
Regions: top bar, person button (CM-4, with "Everyone"), "Go to year" button, the year-grouped list, Add a report. No search field and no Filter button until S6-B3 and S6-B4 (NAVIGATION 11.1). Year headers, row contents, "Show older reports" (64 dp) and the count line "Showing 2026 to 2022. 31 older reports" are as specified. Row status words: "<n> to check" appears only once S5-A11 exists; "<n> out of range" counts checked values only. A row whose values all wait shows "Values waiting" (icon pending_actions plus words), so a report with values read is never shown with no sign of them.
Offline (NAVIGATION 11.2): the list already loaded stays; scrolling to a year not yet loaded shows "Needs a connection" and "Try again" at the end of the list. A report not loaded shows the same in DF-3's place. "Searching your own records offline" is not shown (no offline search in slices 5 and 6).
Empty states follow NAVIGATION 11.4.

### DF-3 Report in S5-B9
- Header gets a last line: "Added by <Ravi> on 14 Jun 2026" (STORY-057 AC6; the person, the type and the date of the report stand in the title and the line under it, so they are not said again, STORY-122). If the adder left or deleted their account: "Added by a former member on 14 Jun 2026." Text (`type.bodySmall`), not a link, in every look.
- Footnote under "Open file": "Opening a report is saved in Activity".
- "Check values" (main; people who may confirm; values waiting) arrives with S5-A11. Before that the value list shows "<n> values were read from this report. They are not on the charts yet." and no button.
- "Move to Trash" arrives with S6-B5. "Edit details" and "Change type" arrive with S5-B10. Until then details are plain text and the screen has no destructive control.
- Value rows waiting for review show the chip "To check" (icon pending_actions plus words) and are not listed under "Out of range".

### DF-4 in S5-B10
As specified; a value whose source was purged shows "Source deleted. The report is gone; this value stays." in place of "See on report". If a page cannot be fetched offline: "Needs a connection" and "Try again" (no saved pages in slices 5 and 6).

### DF-5 Edit details (new; Standard only; level 3; S5-B10)
Purpose: fix type, date, lab, doctor and the handwritten label. One main action: Save.
Who: Owner and Caregiver for any person, Member for their own person. Viewers and Members on others never see the button (hidden). Calm has no "Edit details": switch to Standard (two taps).
Regions (56 dp fields, label above each, always visible):
1. Person: "Report for Asha", plain text. Moving a report to another person is not offered.
2. "Type": a row with the current type and chevron; opens the same nine-type sheet as UP-7 "Change type".
3. "Date of report": system date picker; text button "No date" clears it (the report then sits under "Undated"). A future date: "The date cannot be in the future." (proposed rule; requirements-analyst to confirm).
4. "Lab or hospital" and "Doctor": text fields with suggestions from names already in the family's reports; empty allowed.
5. "Handwritten": switch with the words On or Off and the line "Handwritten reports are saved but not read by the app." ("Not optimised" is set by the app and is not editable, so it is not listed.)
6. Main "Save" (pinned, 56 dp), text "Cancel". Under Save: "Changes are saved in Activity."
Behaviour: Save returns to DF-3 with snackbar "Details saved. Undo" (8 s; Undo restores the earlier details). When the date changed, a line before saving: "Changing the date moves this report on the Reports list and on the charts." (core to confirm chart points use the report date; if not, drop the second half). Back with unsaved changes asks nothing; the draft is kept for the session, so opening Edit details again shows it (as EC-3).
States: Loading: fields disabled, "Loading...". Error: "We could not save. Your changes are kept. Try again." Edited by someone else meanwhile: "Someone else changed this report. Your changes are kept. Open it again to see theirs." with Save disabled (nothing is overwritten silently; backend to confirm how conflicts are detected). Offline: Save disabled, "Needs a connection to save." No permission: not reachable. Locked: CM-6 first; the draft is dropped.
Accessibility: focus order person, type, date, lab, doctor, handwritten, Save, Cancel; the switch is read "On" or "Off"; errors are announced and focus goes to the first field with an error.
Keys `m.reports.edit.*`.

### DF-2 labels (TL-6 option A; S6-B4)
Labels are the fixed system list of STORY-023 AC9, which fits OD-015 (no free-text labels). DF-2 gets a section "Label" after "Lab or hospital": four 52 dp checkbox rows "Not optimised", "Handwritten", "Source deleted", "Unverified values" (the first two stored, the last two derived). Nothing can be typed. The line "There is no separate Label section" above no longer holds; the fixed list is type, lab, doctor and these four labels. Chip: "Label: Handwritten, remove filter". Calm: under "More filters".
"Out of range only" (O5-B): the printed flag, else the range printed on the same report. A value with neither never counts as out of range.
No results: "No reports match. Change a filter." with "Clear all". Search with no match: "No reports found for 'xyz'" and "Clear search".
S6-B3 offline: "Searching your own records offline" is removed. Offline, the search field and Filter stay disabled with "Needs a connection" under them; the list on screen stays.
