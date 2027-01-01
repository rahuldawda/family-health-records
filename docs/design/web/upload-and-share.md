# Web flow: add a report (choose files, drag and drop, import many)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/upload-and-share.md` (UP-1 to UP-10; copy and keys `m.upload.*` unchanged). Names: `docs/design/NAVIGATION.md`. Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.upload.*`. Pipeline facts: `docs/architecture/DOCUMENT_PIPELINE.md` (the same steps run in the browser; no thresholds or scores are shown).
Stories: STORY-001 (AC-2 web picker, AC-9 and AC-10 PDF.js hardening), STORY-004 (AC-2: 200 files in one picker action), STORY-005 (AC-5 pending Q5), STORY-006 (AC-5), STORY-007, STORY-008, STORY-009, STORY-010, STORY-011 (AC-6), STORY-020 (AC-4), STORY-059, STORY-092.

## Which screens exist on web

| ID | On web | Note |
|---|---|---|
| UP-1 Add a report | Yes, as a dialog (360) or a page region with a drop zone (768 and up) | Rows: "Choose a file", "Choose photos", "Import many" (standard only). No "Scan with camera" |
| UP-2 Who is this for? | Yes | Same rules |
| UP-3 Camera access, UP-4 Scan, UP-5 Your pages | No | Camera scan with edge finding is Android only (mobile D3, STORY-002 Q4: web uses the file picker). A phone browser's picker may still offer the camera for "Choose photos"; the app does not guide or crop that photo |
| UP-6 Getting ready | Yes | Runs in the browser |
| UP-7 Check before saving | Yes | Same regions |
| UP-8 Import many | Yes (standard) | Resume after closing the tab: see below |
| UP-9 Saved | Yes | Same |
| UP-10 Shared to the app | No | Share-to-app is Android only (STORY-003 puts a Web Share Target out of scope). The web has no equivalent screen |

## Layout

### UP-1 and the drop zone

| Width | Layout |
|---|---|
| 360 | "Add a report" opens a full-width dialog with two or three 72 px rows (icon plus word plus one grey line): "Choose a file" (PDF from your computer or WhatsApp), "Choose photos", and in Standard "Import many" below a divider. No drop zone (no one drags on a phone) |
| 768 | The same rows in a popover under the "Add a report" button; plus a drop zone on the Reports page (below) |
| 1280 | The Reports page (and Home in Standard) shows a drop zone panel: a dashed `color.outline` rectangle at least 12rem tall, icon `upload_file`, the words "Drop files here, or choose them" and two buttons "Choose a file", "Choose photos". The dashed border is 2 px and 3:1 against the surface; the zone is also a button: Enter or Space opens the file picker. Dropping on the whole Reports page also works (the zone only shows when dragging starts: the border turns `color.primary` and the text changes to "Drop to add"; the text change carries it, not the colour) |

Drag and drop is an extra way in, never the only way (WCAG 2.5.7). Dropped folders are refused with "Folders can't be added. Choose the files inside." (`w.upload.folder`). Unsupported types: "This file type can't be added. Use PDF or a photo." Dropping several files goes to UP-2 if a person has not been chosen, then UP-7 per the same rules as mobile. Roles that may not add never see the zone (hidden).

### UP-2 Who is this for?
List of people as radio rows (own first "(you)"; disabled rows list the reason "The owner and caregivers can add reports for <name>."; under 18 without recorded consent: "Consent needed first"). Main "Continue" `aria-disabled` until chosen, reason "Choose a person first". Skipped when started from a person's page. 360: radio list full width. 768 and 1280: 38rem column.

### UP-6 Getting ready
Words and a number: "Reading page 2 of 5", "Making the file smaller", "Checking for repeats"; progress bar always with the words (static under reduced motion). "Cancel" text button leaves nothing behind. Announced through `role="status"`, updated at most once per second. Work runs in a Web Worker (PDF.js with `isEvalSupported` false, own origin, pinned version; STORY-001 AC-9). Large file on a slow machine: "This can take a minute".

### UP-7 Check before saving
Regions in the mobile order: person with "Change"; the type with "Change" beside it (accessible name "Change type"; opens a dialog list of nine); suggestions with the word "Suggested" (Date of report, Lab or hospital, Doctor); result card ("Made smaller: 4.2 MB to 1.1 MB. Removed 2 pages (1 blank, 1 chart). 3 pages kept." with "Show removed pages" and per page "Keep this page"); repeat warnings with "Skip" (main) and "Save anyway", drawn in a neutral warning style (`surfaceContainerHigh`, `color.outline` border, an info icon and words), not the `errorContainer` style, because a possible duplicate is not an error (design-manager); the Handwritten chip and line; main "Save report".

| Width | Layout |
|---|---|
| 360 | One column; "Save report" pinned to the bottom of the viewport is NOT used on web (fixed bars cover content at 200% zoom and in short windows); it follows the form and a sticky copy is not made. The reason: web pages scroll as documents and the button is the last Tab stop either way |
| 768 | One column of 38rem; removed-page thumbnails 4 across |
| 1280 | Two columns: left the form regions (person, type, suggestions, handwritten line, repeat warnings), right (sticky) the result card with removed-page thumbnails and "Save report" below it. DOM order: person, type, suggestions, result card, warnings, Save (as the mobile focus order), so the sticky right column is the later part of the same flow and "Save report" is the last Tab stop |

### UP-8 Import many (standard only)
Step A: files from the multi-file picker or a drop; "<n> files for <person>"; switch "Skip files already saved" (on by default); main "Start" (disabled with reason "Choose some files first" when none). Step B: "12 of 200" (`type.title`), bar with the same words, the current file name, outlined "Pause". Dropping 200 files works the same as the picker (STORY-004 AC-2). Step C: "197 added, 3 could not be added." with failed names (a list, each a real text line), outlined "Try failed ones again", "Removed pages: 2 in 18 files, listed here", "Values to check: 24" with a button to VR-1, main "Done". On 1280 the failed-files list sits in a right-hand column beside the counts; at 768 and 360 it follows them.

Closing the tab (web resume, STORY-005 AC-5): keeping 200 files so an import can continue would need browser storage for health files, which ADR-006 item 8 forbids. Design (follows OD-007, the web caches nothing; the STORY-005 AC-5 criterion changes to match): the web does not resume. While an import runs the browser's leave-page prompt is armed; if the tab is closed anyway the files not yet added are not kept, and on the next start the Skip switch (on by default) lets the person pick the same files again so only the missing ones are added. Copy on UP-8 step B: "If you close this page, the files not yet added are not kept. Choose them again and the ones already saved are skipped." (`w.upload.noResume`). The Android app keeps its resume (STORY-005 AC-1 to AC-4).

### If making the file smaller fails (DISCOVERY_SUMMARY D13; updated for slice 5, see `slice5-6-addendum.md` A-1)
The original file is stored unchanged and labelled "Not optimised". It is never a dead end: UP-7 shows, in the result card place, the line "It will be saved, but we could not make this file smaller." (future tense, because nothing is saved yet; one string with Android) with a neutral icon (`info`, words with it), and "Save report" stays the main action. The label "Not optimised" appears as a chip on UP-9 (after saving, so there the past tense is not used: the chip is only the word) and on DF-3 and the Reports row. Key: the shared `m.upload.notOptimised` (replaces `w.upload.notOptimised`; re-review N1 and N2). The alternative (refuse and ask to try again) is not designed.

### UP-9 Saved
As mobile. Not before S6-B5 (v1.1, OD-039): the "Saved. Undo" snackbar (W-4), which moves the new report to Trash, only for the person who added it. In v1 the screen offers no "Undo".

## Keyboard flow and focus order
- UP-1 dialog: first focus is the first row; Tab goes through the rows; Escape closes and returns focus to "Add a report".
- Drop zone: one Tab stop for the zone button, then "Choose a file", "Choose photos" (the zone button and "Choose a file" do the same; the zone is the larger target for pointer users, so the zone is skipped in Tab order (`tabindex="-1"`) and the two explicit buttons are the keyboard path; a screen reader reads the zone as a region labelled "Add reports by dropping files").
- File picker: the browser's own dialog; when it closes, focus returns to the button that opened it; cancelling creates nothing.
- UP-7 focus order as mobile: person, type, suggestions, result card, warnings, Save. "Skip" is the default (first) button in a duplicate warning.
- UP-6 and UP-8 step B: focus stays on "Cancel" or "Pause"; status text is a live region, not focus.
- After "Save report", focus moves to the h1 of UP-9; after "Done" to the Reports h1.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | Picker cancelled: nothing created, focus back on the opener. UP-8 with zero files: Start disabled with reason "Choose some files first". Reports page with no reports shows the drop zone as the main content (hidden for Viewers, who see "Ask your family to add one") |
| Loading | UP-6 steps with words and numbers. Save shows "Saving..." and cannot be activated twice (`aria-disabled`); no half-saved report (a failed upload rolls back, STORY-001 edge) |
| Error | "We could not save this. Nothing was added. Try again." Unreadable PDF: "We could not open this file." In bulk, failed files are listed and the rest continue. A PDF that tries to run script: processed or rejected normally and no script runs (STORY-001 AC-10); the user sees only "We could not open this file." if rejected |
| Offline | Banner `w.common.offlineBanner`. Choosing and optimising still run in the tab (they need no server), but there is no draft queue: the web keeps nothing in browser storage (ADR-006 item 8). "Save report" shows "Needs a connection" and is disabled; the files stay in the open tab only. Copy on UP-7 when offline: "Needs a connection to save. Keep this page open." (`w.upload.offlineSave`). Differs from Android, where the draft queues |
| Locked | Not applicable (no web app lock; calm-mode.md W-5) |
| No permission | Viewer: no "Add a report", no drop zone, no UP-1. Member: only own person enabled in UP-2. Caregiver and Owner: any person. Under 18 without recorded parental consent: listed disabled "Consent needed first". Hidden, not greyed (disabled only inside the person list) |

## Calm Mode on web
UP-1 shows "Choose a file" and "Choose photos" only (no "Import many"); the drop zone is not shown (Calm is for the first-time 70-year-old: one big button per screen). UP-7 shows only person, "Save report" and plain messages ("3 pages kept, 2 blank pages removed."); "Skip" is the default for repeats. Buttons 64 px, `type.calm.*`.

## Zoom, motion
200% zoom: all layouts fall back to the 360 column; thumbnails wrap; no fixed bottom bar. Reduced motion: progress bar is static, the drag-over state changes the words only. Alt text for thumbnails: "Page 2 of the file <name>" (the page picture has no text of ours baked in).

## Open points
- Web import is not resumable (OD-007, ADR-006 item 8); STORY-005 AC-5 must be changed by the requirements-analyst.
- OD-013 (optimiser failure; designed above), OD-006 (Unverified display), OD-015 and the duplicate and handwriting items as mobile.
