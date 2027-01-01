# Web design addendum: slices 5 and 6 (interim states and gaps)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review. Date: 20 Dec 2026.
Source of the gaps: design-manager's plan check of `docs/stories/SLICE5_6_PLAN.md` (PR #34). Rulings applied (team lead): TL-6 option A (labels are a fixed system list, OD-015); CM-4 stored in the account; interim states so that no button leads nowhere and no state says something untrue.
This file adds to the approved web specs in this folder; where it disagrees with one of them, this file wins for the slice named and the older line has been edited to point here. Tokens: `docs/design/tokens.md`, unchanged (no token change is proposed). Strings are `w.*` unless shared with Android (`m.*`).

## How to read the interim rule
Each PR builds only part of a flow. A control that needs a later PR is **not rendered** (not greyed), and the text around it says only what is true on the day of that PR. The table "Not built yet" gives the interim for each missing piece. When the later PR merges it removes the interim row; the later PR's description lists the removal.

| Missing piece | Until | Interim on web |
|---|---|---|
| Offline save queue | never on web (ADR-006 item 8) | Already designed: "Needs a connection to save. Keep this page open." No change |
| OCR (photos, scans) | S6-A1 | A photo or a PDF with no text layer is saved with the label line "The app has not read this file yet. It is saved and you can open it." No values, no "Check them" |
| Trash screen | S6-B5 | "Move to Trash" is rendered only once S5-A10 and S6-B5 are both on `main`; before, a person cannot delete from the web. "Skip" is the only repeat action that mentions Trash; the in-Trash repeat variant has no link (S5-A9) |
| Android saved copy | slice 7 | Web is unaffected (it caches nothing); the Android sentence is removed from the web emergency-card offline text (S5-B3) |
| Auto-accept | O1 is off | Every value waits for a person. The "values waiting" state below is the normal state, not an edge case |
| "Check them" | S5-A11 | Not rendered. The sentence stays (it is true) without a button |

## "Values waiting" state (C2): used by Home, Trends, Doctor Mode, Reports, UP-9
Wording (all `w.waiting.*`, plain words, no score):
- Count line: "<n> values from your reports are waiting to be checked" (singular: "1 value from your reports is waiting to be checked").
- Person who may confirm (Owner, Caregiver, Member on own person): button "Check them" (filled on Home only; elsewhere outlined). Not rendered before S5-A11.
- Person who may not (Viewer; Member on another person): "Waiting for <name> to check them" where <name> is the person the values belong to if they have an account and may confirm, otherwise the family's owner (as NAVIGATION 11.4; a child or a managed person cannot check). No button.
- Replaces: TR-1 and Home "No results yet", the TR-2 "No results for <test> yet" (when pending values exist), UP-9 "0 values added to the charts". Those empty texts stay only when there are no pending values and no reports.
- Icon `pending_actions` plus words; neutral style (`surfaceContainerHigh`, `color.outline` border), not the error style: waiting is not a problem.

## Priority 1

### S5-B1 Disclaimer footer (placement rule, mirrors NAVIGATION rule 7)
`disclaimer.footer` (the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`)) is a `footer` landmark at the **end of the page content**, after the last control. Never fixed or sticky, never inside a bar, never over a value or a button. Wraps at any width and at 200% zoom; `overflow` is never clipped; no truncation. At 1280, on two-column screens, it spans the full width below both columns (Doctor Mode DM-1 excepted: it sits under the right column as specified). Type `type.bodySmall`, as Android (Doctor: `type.doctor.label`; Calm: `type.calm.bodySmall`). Contrast as `color.onSurfaceVariant` on `color.surface` (tokens 3). Not focusable. Zoom: reflows with the page. Test: at 200% zoom and 360 px the last line of text is fully visible after scrolling to the end.

### S5-A6 Add a report on the web (UP-1, UP-2, UP-6 to UP-9)
Layouts at 360, 768 and 1280 are those in `upload-and-share.md`. The plan's "UP-5" does not exist on web; UP-3 to UP-5 are Android only. Changes:

**A-1. Not optimised (re-review N1, N2).** UP-7 line: "It will be saved, but we could not make this file smaller." Key `m.upload.notOptimised` (shared). After saving, UP-9 shows the chip "Not optimised" (word only, with `info` icon). The line and the chip show only when a step failed (making the file smaller or removing blank pages): the file is then saved as it was, after active content is taken out (STORY-006 AC-10, OD-013). A file that could not get smaller without any failure says "File size: <size>. It stays about the same." and gets no chip. The chip is neutral, not an error.

**A-2. Sizes and removed pages (UP-7 result card).** Three exact variants, same card at all widths:
- Made smaller: "Made smaller: 4.2 MB to 1.1 MB." (+ one line: "3 pages kept, 2 blank pages removed."; with nothing removed "3 pages kept."; STORY-122). Only blank pages are removed (OD-041); there is no preview and no "Keep this page".
- Not made smaller with nothing wrong (a file that is already small, or the output would be larger; STORY-006 AC2): no size line, only the pages kept (STORY-122: nobody acts on a size that did not change). After a failure: the A-1 line.
- Photos (no PDF edit): only "The app cannot read photos and scans yet. It will be saved." No size line (STORY-122) and no "Removed pages" line. Not an error and no chip.

**A-3. File too large (TL-7).** The limit is read from config; the number is not chosen here (TL-7 sets it from measured sizes). Copy, `w.upload.tooLarge`: heading "This file is too large to add." Body "The limit is <limit> MB and this file is <size> MB. Choose a smaller file, or split it into parts and add each part." The check runs before reading (on choosing or dropping): no UP-6, nothing created. In a many-files choice the large file is listed with the same two lines and the rest continue. Actions: "Choose another file" (main), "Cancel". Icon `error` with the words; `role="alert"`; focus moves to the heading. If the limit is not known (config not loaded) the text drops the numbers: "This file is too large to add."

**A-4. Password-protected or encrypted PDF.** Detected on opening (PDF.js reports a password requirement). The app never asks for the password and never opens it (nothing is stored or guessed). Copy, `w.upload.locked`: heading "This PDF is locked with a password." Body "We cannot open it. Remove the password in your PDF viewer, save a copy, and add that copy." Actions: "Choose another file" (main), "Cancel". Same treatment as A-3 in bulk (listed on UP-8 step C with the line "Locked with a password"). This is a different message from SR-40 "We could not open this file." (damaged or unsupported).

**A-5. Interim UP-7 and UP-9.**
- UP-1: rows "Choose a file" (filled, the main option), "Choose photos", "Import many" (Standard; not rendered until S6-A4). There is no "Scan with camera" on web anyway.
- UP-7 for a photo or a PDF with no text layer, until S6-A1: a neutral line under the type chips, "The app cannot read photos and scans yet. It will be saved, and you can open it from Reports." (`w.upload.noOcrYet`). "Save report" stays the main action.
- UP-7 "What the app read" card (design-manager review, 20 Dec 2026): the same card, place and words as Android (`mobile/upload-and-share.md` Interim, UP-7 item 2), shared keys, so the person is told at the moment of saving what was read. For a PDF with no text layer the card uses the `w.upload.noOcrYet` line above.
- **The value lines in the next bullet are replaced by `docs/design/contracts/S5-A12.md` (23 Dec 2026).**
- UP-9, digital PDF with values: "Saved." then "<n> values were read from this report. They are not on the charts yet." (one string with Android) Button "Check them" only once S5-A11 is merged; before it, no button. The zero line "0 values added to the charts" is never shown. A digital PDF with no values found: "No values were read from this report. You can open it any time." (as Android) Photo or scan: "Saved. The app has not read the values in this file yet." Main button "Done" (focus: UP-9 h1). The snackbar "Saved. Undo" is shown on both platforms once S4-8 (trash write path) is on `main`; after Undo it reads "Report removed." (design-manager ruling, 20 Dec 2026: Undo is the fix for a report saved for the wrong person and must not wait for the Trash screen; it is not a dead button because it works). Before S4-8 is on `main`, no Undo is rendered and the snackbar says "Saved."
- Viewer: no "Add a report", no drop zone; the Reports page says "Ask your family to add one".
- Offline: "Needs a connection to save. Keep this page open." (`w.upload.offlineSave`), "Save report" disabled with that reason.

**Keyboard and focus.** As `upload-and-share.md`. New: A-3 and A-4 messages take focus on arrival (the heading), then "Choose another file", then "Cancel". Escape equals "Cancel".

### S5-A7 / S5-A8 / S5-A9 (web side)
**S5-A8 Suggestions.** In Calm on web UP-7 still shows, besides person and "Save report", two things when they apply: the banner and the suggested date. Banner, `m.upload.nameMismatch` (shared key, so the Android words): "The name on this report looks like <Asha>. Is it for <Ravi>?" buttons "Yes, keep <Ravi>" and "Change person" (opens the UP-2 list); neither is pre-chosen, and "Save report" is `aria-disabled` with the reason line "Please answer the question above." until one is chosen. Suggested report date: "Date of report: 14 Jun 2026" with the word "Suggested" (`docs/design/contracts/S5-A8.md`) with "Change" (three-box date as FS-1). Calm users see these because they are the ones who most often save for the wrong person. In Standard these sit in the "Suggested" region as in the mobile order. Focus order: person, banner buttons, date, Save.

**S5-A9 Duplicates.** Neutral warning style, "Skip" first and default, "Save anyway" second. Copy as Android (`mobile/upload-and-share.md` UP-7 item 5 and Interim item 4): "This file is already saved for <Asha> (14 Jun 2026)." or "A report from <lab> on <date> with the same values is already saved." In-Trash variant, until S6-B5: "This file is in the Trash for <Asha>. It is deleted permanently on <date>." (no "Open Trash" link). Match for another person: "This file is already saved for <Asha>." with "Skip" and "Save for <Chosen> anyway". After S6-B5 the link "Open Trash" is added by that PR. Check failed: "We could not check for repeats. You can still save." (the Save button stays enabled).

### S5-B3 Emergency card on web (EC-1 to EC-4)
Layouts as `emergency-card.md`. Corrections for truth in this slice:
- Offline text (`w.emergency.offline`): "The emergency card needs a connection on the web." The second sentence "The Android app keeps it on the phone." is shown only once the Android saved copy (STORY-051 AC2, 3) is on `main`: in S5-B3 if the team lead's pull-forward recorded in `mobile/emergency-card.md` Interim stands, otherwise in slice 7. The sentence must be true on the day it ships.
- EC-4 web body is unchanged except it never says "saved on your phone" (already the web variant); compliance-reviewer still approves `w.emergency.about.body`. The edit tick for the contact person (S5-B2) waits for compliance-reviewer.
- "Call <name>" `tel:` link as specified.
- Two clicks from Home: Home button then person (EC-1), one click if one person.

### S5-B4 "Whose reports?" (CM-4 completed)
**Conflict resolved.** The choice is stored in the account, not in browser storage (the plan said browser storage; the spec and the team lead say account). Reason: it follows the person to every device; the stored thing is a person's id, not health data, and there is no privacy reason for the browser. The web keeps nothing in the browser (ADR-006 item 8, OD-007). The plan's open point "is browser storage a record under OD-007?" is therefore closed: nothing is stored there. The field name is the developer's; `docs/design/web/calm-mode.md` CM-4 stands.

| Width | Layout |
|---|---|
| 360 | Full-width dialog from the person button, title "Whose reports?", rows 56 px (Calm 72 px), "Close" at the top right |
| 768 | Popover under the person button, 22rem wide |
| 1280 | Same popover; no side panel |

Rows: each person (initials circle plus full name plus age; own person first, "(you)"). On **Reports only** (DF-1 and its search) the row "Everyone" is the FIRST row, above the people, with a divider below it, as Android (`docs/design/contracts/S5-B4.md`, Decision 9): the row "Everyone" (icon `groups`, sub-line "Reports of all of you, newest first", as Android). "Everyone" is not offered on Home, Trends, Emergency card, Doctor Mode or the visit summary: they are about one person. If a person is on "Everyone" in Reports and goes to Trends, Trends shows the last single person chosen, and the person button says that. Any single-person pick on any tab sets both choices (`contracts/S5-B4.md`). The selected row has a `check` icon plus the words "Selected" (hidden label) and `aria-current="true"`. The button is hidden when the family has one person.

States:
| State | Behaviour |
|---|---|
| Empty | Not possible (own person always exists) |
| Loading | Rows replaced by "Loading people..." (static); the button stays; Close works |
| Error | "We could not load the people. Try again." with "Try again"; the earlier choice stays in force |
| Offline | Banner; the list of people already loaded can be read; picking another person shows "Needs a connection" (the choice is saved in the account) |
| No permission | Every role may choose any person to view. Rows a person may not see are not listed (people hidden from them by the family rules); Viewer sees the same list with the same effect |
| Choice cannot be saved | The screen switches anyway for this visit; line under the button "We could not remember your choice." (`w.person.notSaved`) |

Chosen person is hidden, has left, or has withdrawn consent: on the next load the app shows the signed-in person's own person on every tab and one snackbar, "<name> is not available any more. Showing you." (`person.gone`, the same words as Android, with `whose-gone-dismiss`; see `contracts/S5-B4.md` section 4). It never shows an empty list for a person who no longer exists. Keyboard: Enter or Space on the button opens; Arrow keys move; Enter selects; Escape closes; focus returns to the button; first focus on open is the selected row.

### S5-B5 Disclaimer step and About
**Catch-up step** (accounts that joined before CN-4 existed): shown once, **before Home on the next open after sign-in**, as the CN-4 page with the title "Please read" and the unchanged CN-4 text, one button "I understand", and the text button "Sign out" as the other way out (as Android), so the step is never a dead end. No "Not now" (CN-4 has none). It uses the look the person already chose (Calm or Standard); OD-023 covers only screens before a look exists. Back: the browser Back from this page does nothing visible (the step re-opens). Offline: the step is shown and "I understand" works; the acknowledgement is queued in the browser (not health data) and sent when the connection returns (compliance ruling, 21 Dec 2026; `docs/design/contracts/S5-B5.md` Decision 8). Error: "We could not save your answer. Try again." The agreement date and version are saved (as CN-4). Focus: h1, then the text (not focusable), then "I understand", then "Sign out". "About and disclaimer" in Settings: the same text, read-only, no button, with "Agreed on <date>" when it applies; reached from Settings (CN-5 link). Calm: 64 px button, `type.calm.*`.

## Priority 2

### S5-A11 Values to check (the O1 queue, 25 to 40 values)
Nothing is auto-accepted, so a first lipid profile plus a blood count means 25 to 40 values. The one-question-per-screen rule stays (no bulk accept: desktop adds room, not features). The design makes the size and the progress plain and makes stopping safe.
- VR-1 summary line states the size in words: "25 values in 1 report" or "36 values in 2 reports". Under it, "You can stop at any time. Your place is kept." (`m.review.canStop`, shared with Android; the size line is `m.review.size`, the progress line `m.review.check.progress`, and every VR-1 and VR-2 string uses the `m.review.*` key and the same English as Android, no `w.review.*` copy). Main "Start checking" starts at the **newest report** (the one the person came from, when they came from one), and reports follow newest first; after the first stop the button reads "Carry on checking" and the line "You have checked 12 of 25." The state is stored on the server (pending values are server side, OD-005), so it works on another device.
- VR-2 progress: "Value 13 of 25", plus a progress bar with the words "12 checked" (static under reduced motion). At 1280 the progress line is in the right pane above the question.
- "Skip for now" (under "More") moves to the next value; skipped values come back after the last one of **this open of the screen** ("2 skipped values are left. Look at them now?" with "Look at them" and "Not now"), as on Android. Skips are not stored: closing or leaving the screen forgets them, and the next open starts again from the newest report with every unchecked value in order. Each answer is saved when given, so leaving loses no answer; the "12 checked" count is the saved answers.
- **VR-5 Rest point** (new, both apps share the strings `m.review.rest.*`). After the last value of each report a full screen appears instead of the next value: check_circle plus "Lab report, 14 Jun 2026: done" the line "12 of 25 values checked." (`m.review.rest.count`) and the line "Next: Blood count, 3 Jun 2026. 12 values." (`m.review.rest.next`, says what "Carry on" does). Title `m.review.rest.title`, buttons `m.review.rest.carryOn` and `m.review.rest.stop`, same size. Main "Carry on" (next report, newest first), outlined "Stop for now" (to VR-1, which then says "Carry on checking"). Shown only when more reports remain; the last report goes to the finish screen. Layout: one column, 38rem at 768 and 1280, 360 full width; no side-by-side. Focus lands on the h1 (the title above); keyboard order h1, "Carry on", "Stop for now". Calm: 64 px buttons. Offline: "Carry on" works (nothing to save); "Stop for now" works. Loading and error: as VR-1.
- Finish (as Android VR-1 done state): check_circle plus "All done." and "Your checked values are on your charts." Main "See Trends", outlined "Done". Values marked "Not a test result" are not counted or mentioned.
- "No, change it" is as easy as "Yes, it matches": same size, same row at 768 and 1280, same width at 360.
- Offline (web, no saved copy): answers show "Needs a connection" and are disabled; what is on screen stays (as `value-review.md`). The Android interim rule (C1) is not relevant here.
- Roles: unchanged: "The owner and caregivers can check these. Members can check their own." for Viewer. A Member sees the queue only for their own person; for others, the "waiting for" line.
- Home card (CM-3 region 4): replaces "No results yet" with the waiting state; count and "Check them" (filled). Calm: card is the full width, button 64 px.
- Keyboard: unchanged. After each answer focus goes to the new value's progress line; the live region reads "Marked as matching. Undo. Value 14 of 25." Undo reachable for 15 s (W-4).

### S5-B7 Trends (TR-1 to TR-4)
Layouts as `trends.md`. Added for this slice:
- Waiting state: TR-1 with no confirmed value but pending values shows the waiting state in place of "No results yet" (list region), presets disabled-hidden. TR-2 for a test with only pending values: "<n> values for <test> are waiting to be checked." with "Check them" (if permitted). With some confirmed and some pending: the chart draws confirmed values and under the legend the line "<n> more values are waiting to be checked."
- Series limit: "You can show up to 4 tests on one chart" (live region, at the 4th (Decision 12 of S5-B7, 21 Dec 2026: the maximum is 4)). Different unit: row disabled with "Different unit", and in the dialog the line "<test> uses a different unit and cannot be drawn on this chart. Open it on its own." (Android `trends.md` wording) with a button "Open its chart".
- Calm presets: three large cards (Cholesterol, Sugar, Thyroid), 96 px; "Show as a list" 64 px.
- "Show as list": table (Date, Value, Unit, Status, Report range, Source).
- Requirements on ADR-011 (the chart library). It must support: pattern per line (solid, dashed, dotted, dash-dot); direct label at line end; markers (circle, triangle up and down, diamond, hollow, link-off badge); stepped reference band per report with dashed edges and labels; offset markers for the same date; the sideways scroll at 56 px per year with a fixed value axis; hit area 48 px per marker; real SVG text; per-marker keyboard focus and accessible name; no animation; Doctor sizes (24 px labels, 20 px markers); forced-colors mode. A feature the library cannot meet goes back to the design-manager before acceptance.
- Interim: no saved copy needed on web; an unverified value is never drawn (OD-006).

### S5-B8 Health summary (Home regions 5 and 6)
Cards as `calm-mode.md` CM-3. Change lines: "Up 12 since 14 Jun 2026", "Down 8 since 14 Jun 2026", "Same as on 14 Jun 2026", and for one result "First result". Never "better" or "worse". The list of key tests is the clinical-data-specialist's (A-Q14); the number of cards follows it and nothing else. With only pending values: the waiting state replaces the cards. "Visit summary" and "Medicines" are not rendered in these slices (not greyed); the 1280 right column holds only "Values to check" and "Add a report" until slice 7 ("Emergency card" stands in the left column, after Show Doctor). No "Home empty: No results yet" while pending values or reports exist (use the waiting state or "Reports saved: 3. They have no checked values yet." as the sub-line).

### S5-B9 Reports and the report screen (DF-1, DF-3)
- DF-3 header gains the line "Added by <name> on 14 Jun 2026" (STORY-057 AC6), the last of the header facts, plain text. The person is not said again: the line under the title names them (STORY-122). The name is "Former member" if the adder deleted their account.
- Activity row for a report in Trash or purged (STORY-071 AC3), as Android SC-4: the row says "a report of Asha" with the chip "Deleted" (icon `delete` plus word), no link, no focus stop beyond the row text. A restored report turns its older rows back into links to DF-3.
- "Check values" renders once S5-A11 is merged; "Move to Trash" once S6-B5 is merged. Before that DF-3's filled button is "Open file". The words "Move to Trash" are not shown while the Trash does not exist.
- DF-1 timeline with the year groups, "Show older reports", "Go to year" as in `documents-filters-search.md`. The count line "24 reports" and "Showing 50 of 120" are in a live region. Row chip as Android: before S5-A11, a row whose values all wait shows "Values waiting" (icon `pending_actions` plus words); from S5-A11, "<n> to check". "<n> out of range" counts checked values only.
- "Opening a report is saved in Activity" footnote stays.

### S5-B10 DF-4 and the "Edit details" form
DF-4 as `documents-filters-search.md`. "See on report" opens the page with the row framed and the label "Row for LDL cholesterol"; deleted source: "Source deleted. The report is gone; this value stays."

**Edit details** (new). Who: Owner and Caregiver on any person; Member on own person; Viewer: not rendered. Calm: no such control. Opens as a dialog at 360 (full width) and 768 (38rem), and at 1280 as a 28rem sheet anchored right so the page strip stays visible (W-3 dialog rules).
Fields, in this order, each with a visible label:
1. "Type" (select of the nine types; reuses the UP-7 "Change type" list). Required.
2. "Date of report" (three boxes, day month year, as FS-1). Optional; may be empty ("Undated"). Not in the future: "The date cannot be in the future." Not before 1 Jan 1900: "Enter a date after 1900."
3. "Lab or hospital" (combobox over names that exist, free text allowed). Max 120 characters: "Use up to 120 characters."
4. "Doctor" (same).
5. "Handwritten": a switch with the words On or Off and the line "Handwritten reports are saved but not read by the app." (as Android DF-5; the person can change the suggestion, A-Q8, and TL-6 A stores `handwritten`). The other labels ("Not optimised", "Unverified values", "Source deleted") are set by the app, shown read-only as chips with the note "These labels are set by the app." (`w.reports.labelsAuto`). "Person" is shown as text ("Report for Asha") and is not editable.
Buttons: "Save" (main), "Cancel". When the date changed, a line above Save: "Changing the date moves this report on the Reports list and on the charts." (as Android). Save closes the dialog, focus returns to "Edit details", snackbar "Details saved. Undo" (W-4, 15 s). Undo restores the old values. Edits are logged in Activity ("<Name> changed details of a report", STORY-070 AC4); nothing says which field.
States: Empty n/a. Loading: "Saving..." on the button, double press ignored. Error: "We could not save. Your changes are kept. Try again." Edited by someone else meanwhile: "Someone else changed this report. Your changes are kept. Open it again to see theirs." with Save disabled (as Android). Offline: "Needs a connection" disabled, typed text kept. Locked: n/a. No permission: control not rendered. Validation errors: summary at the top with links, per field text (as `family-setup.md`). Focus order: Type, Date, Lab, Doctor, Handwritten, labels (not focusable), Save, Cancel. Escape and "Cancel" close without saving and without a confirmation (undo rule); the typed draft is kept for the visit, so opening "Edit details" again shows it (as Android DF-5 and EC-3). Does not touch values.

## Priority 3

### S6-A1 OCR states (web)
- First use, files download in the browser: "Getting the reader ready. This happens only the first time." with the progress in words, "3 of 6 parts" (`role="status"`, updated once a second), a "Cancel" button. If the connection drops: "The reader could not be downloaded. Check the connection and try again." with "Try again" and "Save without reading" (saves the file, values not read).
- OCR not ready or failed on a page: "We could not read page 2. The report will be saved without its values." with "Save report" (main) and "Cancel".
- A scan with no values found: "The app found no test values in this report. It will be saved so you can open it any time." (as Android; adding values by hand is not built, so it is not offered).
- O2-B (scans not recompressed): the result card has no size line (STORY-122), no "Made smaller" and no "Not optimised" chip, because that chip means a failure. Removed blank pages still show: "1 page kept, 1 blank page removed."
- Keyboard: status text is a live region; focus stays on "Cancel".

### S6-B1 Doctor Mode (web)
Layouts as `doctor-mode.md`. Changes:
- **Truthful empties.** With no checked values: header, then "No checked results yet" (`type.doctor.headline`) and the line "<n> reports are saved. Their values have not been checked." when reports exist. With no reports: "No reports yet". The words "No results recorded" are never used (a doctor would read them as "no tests were done"). Out-of-range section with checked values but none out of range: "None out of range" (words plus check icon). With only some values checked: a line under the header "Only checked values are shown. <n> more are waiting to be checked." in `type.doctor.label`.
- **Leaving (OD-004, owner decision; team-lead ruling 20 Dec 2026).** "Back to my app" (56 px, always visible) leaves in one click. Browser Back, Alt+Left and the mouse back button behave as `doctor-mode.md` says: from DM-3 to DM-2, from DM-2 to DM-1, and from DM-1 exactly as "Back to my app" (OD-004: "Back returns to the app"). No guard entry and no trap: a browser Back that does nothing would break a 70-year-old's trust in Back. Limit the app cannot control: the history menu, the address bar and a new tab; the tab's 10-minute idle sign-out covers them. No re-sign-in step to leave (OD-004 rejected it).
- Offline (web): starting Doctor Mode needs a connection ("Needs a connection" on the Show Doctor button, page stays). This is a known limit (clinics with weak signal): the person should open Doctor Mode before leaving home and keep the tab open. A page already open keeps working (in memory).
- First card at 360 x 640 at 1.3 times text (browser text size 130 percent): the first out-of-range card must be fully visible without scrolling; a device check is needed before build (listed for web-qa; I have no screenshot to give yet).
- "Other key results" follows A-Q14. "Back to my app"; "Unverified: read by the app, not yet checked by a person." (chip text, and in the card's accessible name); "None out of range".

### S6-B2 Leaving Doctor Mode (web)
- The web has no phone screen lock. Leaving is "Back to my app" (above). The case "a phone with no screen lock at all" does not exist on web.
- Idle close: after 10 minutes without key, click or touch the page shows SI-5 with the text "Doctor Mode closed after 10 minutes without use. Sign in again to continue." (`w.doctor.idleClosed`) and "Sign in" (main). Ten seconds before closing a banner is not shown (a doctor's reading is not interrupted); activity on the page, including scrolling the page image, resets the clock.
- The older line "If the app lock is off, leaving needs no unlock" is replaced on Android by the mobile designer; on web nothing changes.

### S6-B3 Search (web)
Layout as `documents-filters-search.md`. The offline line "Searching your own records offline" is not used on the web. No results: "No reports found for 'xyz'" with "Clear search". Offline: "Needs a connection to search." with the typed text kept. Search words are not kept in the URL or the browser.

### S6-B4 Filters and chips (DF-2) after TL-6 option A
DF-2 section "Label" is a plain multi-select of four fixed labels, shown in this order with one meaning each: "Not optimised", "Handwritten", "Source deleted", "Unverified values" (system labels, STORY-023 AC9). No person-made labels exist (OD-015). Selected labels are chips: "Label: Handwritten, remove filter". The switch "Out of range only" follows O5-B (the printed flag, else the report's own range): the filter's help line says "Uses the range printed on each report." Result: "No reports match. Change a filter." (button `aria-disabled` with that reason); chip text "Type: Lab report, remove filter". At 1280 the filter panel shows the same sections. Calm keeps Person, Year, Type and "Out of range only"; the labels are under "More filters".

### S6-B5 Trash (SC-1 web spec)
**v1.1 (OD-039, 23 Dec 2026): not built in v1.** When built (OD-037), five changes; `../contracts/CORRECTIONS.md` section 9 wins where it differs.
Reconciled with the Android SC-1 full spec (`mobile/secondary-screens.md` Interim, branch `docs/s5-design-mobile`) by the design-manager, 20 Dec 2026: same words, order and behaviour; only the layouts below are web. Standard: More, Trash. Calm: Settings, Trash (level 3). Title "Trash".
- Intro, above the list: "Reports stay here for 30 days. After that they are deleted permanently. While a report is here, its test values stay on your charts marked Source deleted."
- Rows (newest first): type icon plus word, "Lab report, 14 Jun 2026", person, "Deleted by <name> on 12 Dec 2026", "Deleted permanently in 22 days" (30 minus whole days; "in 1 day", "today", as Android); former member: "Deleted by a former member". "Restore" on rows the person may restore (Owner: any; Caregiver and Member: own uploads), as an outlined button with the accessible name "Restore Lab report, 14 Jun 2026". Other rows: "Only <uploader> or the owner can restore this" as text, no button; Viewer: "Viewers cannot restore reports". The reason is shown, not hidden.
- Restore result: snackbar "Restored. Undo" (W-4); the row leaves the list; focus moves to the next row's Restore button, or to the heading when none is left. Values that said "Source deleted" are restored and show their normal status again. Undo moves the report back to Trash with its original deletion date (backend to confirm, as Android).
- No "Delete forever" button exists (the purge is automatic at 30 days; OD-013 family).
- Layout: 360 list rows 96 px, Restore full width inside the row; 768 a table (Report, Person, Deleted by, Deleted permanently in, action); 1280 same table in 56rem. 200 percent: the stacked 360 layout.
- States: Empty: icon `delete`, "Trash is empty", "Reports you move to Trash wait here for 30 days." Loading "Loading Trash..." (static). Error `common.loadFailed`, "Try again"; a failed restore keeps the row with "We could not restore this. Try again."; a denied restore shows "Only <uploader> or the owner can restore this" in place. Offline: banner; Restore disabled with "Needs a connection to restore." No disclaimer footer (no values on the rows). Locked n/a. No permission: Viewer sees the list with no Restore; rows are text.
- Keyboard: skip link, heading, rows in order, one Restore per row. Calm: single column at all widths, 64 px buttons, level 3.
- Once this ships, S5-A9's in-Trash repeat message gains the link "Open Trash" (that PR edits only that line), "Move to Trash" appears on DF-3, and the repeat line "You can restore it there." returns (as Android).

### S6-A2 to A6 (web side)
Camera scan, share-to-app and Gemini Nano are Android only. S6-A4 "Import many" web copy is as `upload-and-share.md` (no resume). S6-A5 handwritten chip and line: as specified; web shows the chip but no "on-device AI" chip.

## New keys (all English; i18n keys in `packages/i18n`)
`m.upload.notOptimised` (shared), `w.upload.tooLarge`, `w.upload.locked`, `w.upload.noOcrYet`, `w.waiting.count`, `w.waiting.check`, `w.waiting.by`, `m.review.size`, `m.review.canStop`, `m.review.rest.*`, `w.person.notSaved`, `w.person.gone`, `w.reports.labelsAuto`, `w.doctor.idleClosed`. Removed: `w.upload.notOptimised`.

## Open points for the design-manager and the team lead
1. Doctor Mode exit on web (S6-B1): decided. One click leaves, browser Back from DM-1 equals "Back to my app" (OD-004; team-lead ruling 20 Dec 2026).
2. The upload limit number (TL-7) is not chosen; copy reads it from config.
3. Trash: reconciled with the Android SC-1 by the design-manager (20 Dec 2026).
4. Calm chrome at 200 percent with the pinned Show Doctor button: open in `calm-mode.md`; needs a screenshot and a ruling (web-qa).
5. First DM-1 card at 360 x 640 with 130 percent text: needs a check before build.
6. A-Q14 (key tests) and compliance wording for `w.emergency.about.body` and the contact tick.
