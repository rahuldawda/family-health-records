# Placement specs: Trash, Medicines, Insurance, Activity, Settings sub-screens

Owner: mobile-designer. Status: DRAFT placement level only, slice 0. Date: 19 Dec 2026. Full screen specs follow in the slice named in each row.
Names: `docs/design/NAVIGATION.md`. Key prefix `m.more.*`. Every state below uses the shared strings in NAVIGATION section 8.

| ID | Screen | Where | One main action | Stories | Full spec in |
|---|---|---|---|---|---|
| SC-1 | Trash | Standard: More, Trash. Calm: Settings, Trash (level 3) | Restore (per row) | STORY-081, 082, 060, 061 | slice with STORY-081 |
| SC-2 | Medicines | Standard: Home card "Medicines" and person page. Not in Calm tabs | Add a medicine (editors) | STORY-052, 053 | slice with STORY-052 |
| SC-3 | Insurance | Reports filtered by type "Insurance policy" plus a policy form | Add a policy (editors) | STORY-054, 055 | slice with STORY-054 |
| SC-4 | Activity | Standard: More, Activity. Not in Calm | none (read-only list) | STORY-070, 071 | slice with STORY-071 |
| SC-6 | Export everything I can see (Owner only) | CN-5 Your privacy, standard and Calm Settings | Export | OD-003 (REQ-035 scope addition) | slice with STORY-087 |
| SC-5 | Settings sub-screens | CM-5 rows | per row | STORY-072, 078, 087, 088, 089, 090, 091 | CM-1, CM-2, CN-4 to CN-7 are specified; rest below |

## SC-1 Trash
Regions: list newest first. Row: type icon + word, person, "Deleted by <name>", "Deleted permanently in 22 days" (30 minus whole days). Button "Restore" on rows the user may restore (owner: anything; Caregiver and Member: own uploads); other rows say "Only <uploader> or the owner can restore this". Restore is undo-style: the row leaves with snackbar "Restored. Undo" (Undo moves it back to Trash). Moving to Trash uses the same pattern from the report: snackbar "Moved to Trash. Undo" (see `documents-filters-search.md` DF-3; where the actor cannot restore it themselves a short confirm is the one exception; a Member cannot restore another person's upload on their own person, OD-011 decided 19 Dec 2026).
States: Empty "Trash is empty". Loading "Loading Trash...". Error `common.loadFailed`, "Try again", and a denied restore shows the plain message "Only <uploader> or the owner can restore this". Offline "Needs a connection" (Trash needs a connection). Locked: lock screen first. No permission: Viewer sees rows read-only, no Restore. Values from a trashed report stay visible elsewhere labelled "Source deleted".

## SC-2 Medicines
Regions: list of current medicines for the shown person, each row: name, dose pattern in Indian format ("1-0-1", words "morning, night"), "after food" or "before food", "From prescription: <date>" as a link to that report (STORY-052), or the words "No prescription linked" when none. Main action "Add a medicine" (editors). From a printed or digital prescription the app suggests medicines (name, dose pattern, food) in a check list with "Yes, it matches" / "No, change it" (OD-016, decided 19 Dec 2026); nothing is saved until a person confirms. Manual form with Name, Dose pattern (three fields morning, afternoon, night; halves allowed and shown as "½", not 0.5, with the "1-0-1" preview), Food (Before food, After food, Not stated), Prescription (pick a report, optional). Handwritten prescriptions are never read: the picker row says "Handwritten, type the medicine yourself". Source deleted: label shown, medicine stays.
States: Empty "No medicines recorded" (editors: Add button). Loading "Loading medicines...". Error "We could not save. Try again." with typed data kept. Offline: own person saved copy; edit "Needs a connection". Locked: lock screen. No permission: Viewer and Member-on-another-person see the list only.

## SC-3 Insurance
Policies are reports of type "Insurance policy": the Reports tab with that type chip preset. Policy form (editors): Insurer, Policy number, TPA name and phone, Renewal date (with the words "Renews in 40 days" computed, no colour alone), policy PDF from the report picker. Row shows renewal date in words. Empty "No insurance policies yet". Same offline, locked and permission behaviour as Reports. Calm: reachable through Reports with the Type filter only.

## SC-4 Activity
Read-only list, newest first, grouped by day: "<Name> added a report for Asha", "<Name> opened a report of Asha", "<Name> moved a report to Trash", "<Name> opened Doctor Mode for Asha", invites, joins, leaves, role changes. Actors who deleted their account show "Former member". Viewing individual values is not logged. Filters: person, action (Added, Opened, Deleted) as chips. States: Empty "Nothing has happened yet". Loading, Error as shared. Offline "Needs a connection". Locked: lock screen. No permission: visible to every role (the whole family sees it). Entries are kept 12 months (OD-021, decided 19 Dec 2026); a line at the end says "Older entries are removed after 12 months."

## SC-5 Settings sub-screens not yet specified
- Lock the app: switch with On/Off words; turning off needs unlock first; "Your phone needs a screen lock first" with "Open phone settings".
- About and disclaimer: app name, version, update status, the full disclaimer CN-4 text, open-source licences (the font licence text must ship, tokens 5.1).
- Update: banner and "Check for updates" row; opens the release download page; no health data sent.
- Sign out: the last row of Settings in both looks (NAVIGATION, Home region order); immediate; sub-line "Removes the saved copy from this phone".
States as CM-5 (see `calm-mode.md`). No permission: all rows exist for every role; Leave the family is hidden for the Owner.

## SC-6 Export everything I can see (Owner only; OD-003, decided 19 Dec 2026)
Purpose: the owner makes an offline copy of the family's data every quarter (document loss protection). Entry: Settings, Your privacy, row "Export everything I can see" (icon download, Owner only; hidden for other roles). It does not widen who sees what: it contains only what the owner can already see. Regions: body "One file with every person's reports, test results, medicines, insurance and emergency cards that you can see. Keep it somewhere private; it holds the whole family's health records." plus the line "Last export: 12 Sep 2026" (words) and, once a quarter has passed, "It has been 3 months. Time for a new export." as plain text (no nagging notification); with no saved export in the 12 months the server keeps: "No saved export in the last 12 months." and "Make an export every 3 months, so your family always has a copy."; while the date is read "Checking your last export..."; when it could not be read "We could not check when you last exported."; main button "Export" opens the system Save-to picker (no default shared folder); progress "Adding report 12 of 200" in words and number; done "Saved. Open the folder"; partial failures listed with "Try again". Built on the phone from signed links (as CN-6); needs a connection and the app lock rules apply; the file is not stored by us. Activity logs the export. States: Empty (no reports): the file holds people and details only. Loading as progress. Error "We could not finish. Files added so far are listed. Try again." Offline "Needs a connection". Locked: lock screen first. No permission: not shown to Caregiver, Member or Viewer. Same section on the web via a download. Stories to be written: requirements-analyst.

## Interim (slice 5-6) (added 20 Dec 2026)

### SC-1 Trash: full spec (S6-B5; backend from S4-8)
**v1.1 (OD-039, 23 Dec 2026): not built in v1.** When built (OD-037), five changes (values are listed too, the reason on each row, the intro, no Undo after Restore, "too late"), and the disclaimer footer is drawn. `../contracts/CORRECTIONS.md` section 9 wins where it differs.
Purpose: bring back a report moved to Trash by mistake. One main action per row: Restore.
Where: Standard: More, Trash. Calm: Settings, Trash (level 3). Title "Trash". Not shown anywhere before this PR (NAVIGATION 11.1); "Move to Trash" on DF-3 and "Open Trash" in the repeat warning arrive with it.
Regions:
1. Intro: "Reports stay here for 30 days. After that they are deleted permanently. While a report is here, its test values stay on your charts marked Source deleted."
2. List, most recently deleted first. Row 96 dp or more, one group: type and date ("Lab report, 14 Jun 2026", `type.title`), "for Asha", lab if known, "3 pages", "Deleted by Ravi on 18 Dec 2026" (former member: "Deleted by a former member"), "Deleted permanently in 22 days" ("in 1 day", "today"). Rows open nothing (keeps Calm at level 3).
3. Per row either outlined "Restore" (56 dp; Calm 64) for people allowed (Owner anything; Caregiver and Member their own uploads, OD-011), or a plain line "Only <Ravi> or the owner can restore this" (Viewer: "Viewers cannot restore reports"), no button. The reason is shown, not hidden.
4. No disclaimer footer (no values on the rows).
Behaviour: Restore removes the row at once with snackbar "Restored. Undo" (8 s; 15 s with TalkBack; 64 dp Undo in Calm). Undo returns the report to Trash with its original deletion date (backend to confirm; else the 30 days restart and the team lead is told). After restore, its values stop showing "Source deleted" and "See on report" works again. Refused by the server (role changed): the row shows the "Only <Ravi> or the owner" line instead of the button.
| State | Behaviour |
|---|---|
| Empty | icon delete, "Trash is empty", "Reports you move to Trash wait here for 30 days." |
| Loading | placeholders and "Loading Trash..." |
| Error | `common.loadFailed` and "Try again"; a failed restore keeps the row with "We could not restore this. Try again." |
| Offline | "Needs a connection", "Connect to the internet, then try again.", "Try again"; a list already on screen stays with Restore disabled and "Needs a connection to restore." |
| Locked | CM-6 first |
| No permission | everyone sees the family's Trash rows; Restore per matrix; Viewer none |
Calm: 22 sp text, "Restore" under the text, full width, 64 dp. At 200% nothing truncates.
Accessibility: each row one focus group, label "<type>, <date>, for <person>, deleted by <name>, deleted permanently in 22 days"; button "Restore <type>, <date>, for <person>"; after a restore focus moves to the next row, or the heading when none is left; snackbar announced.
Keys `m.more.trash.*`. Web layout and focus order: web-designer.

### SC-4 Activity: rows for deleted reports (S5-B9; STORY-071 AC3)
A row about a report now in Trash or deleted shows "a report of Asha" with the chip "Deleted" (icon delete plus word), no chevron, not a link, read by TalkBack as text. A row about a report that still exists opens DF-3. A restored report turns its older rows back into links.
