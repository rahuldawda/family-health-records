# Flow: add a report (scan, choose files, import many, share to the app)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.upload.*`.
Pipeline facts come from `docs/architecture/DOCUMENT_PIPELINE.md` sections 4.6 (result card), 9.3 (bands), 10 (handwriting), 12 (jobs); no thresholds are shown or invented here.

Purpose: get a paper or file into the app for the right person in as few steps as possible, show what the app did to it (smaller file, pages removed), and ask the person to confirm only what the app is unsure of.

Stories: STORY-001 (file or photo), STORY-002 (camera scan, several pages), STORY-003 (share to the app), STORY-004 (many files, progress), STORY-005 (resume), STORY-006 (optimise, keep only the optimised copy), STORY-007 (remove blank pages, count recorded; graph and summary pages stay, OD-041), STORY-008 (type suggested), STORY-009 and STORY-010 (duplicates), STORY-011 (date, person, lab, doctor suggestions), STORY-020 (handwritten: stored, labelled, not read), STORY-059 (who may add for whom), STORY-013 (what happens to values after saving).

## Screens

| ID | Title | One main action |
|---|---|---|
| UP-1 | Add a report (sheet) | choose how: "Scan with camera" is the filled option |
| UP-2 | Who is this for? | Continue |
| UP-3 | Camera access | Allow camera |
| UP-4 | Scan (our entry; the scanner screens are Google's) | Open the scanner |
| UP-5 | Your pages | Done |
| UP-6 | Getting ready | none: progress with Cancel (text) |
| UP-7 | Check before saving | Save report |
| UP-8 | Import many | Start (then: Done) |
| UP-9 | Saved | Done |
| UP-10 | Shared to the app | Continue |
| UP-11 | Not optimised | Save report (label, not a separate step) |

### UP-1 Add a report (bottom sheet from the "Add a report" button)
Three rows, 72 dp, icon + words + one grey line each: "Scan with camera" (photo_camera; "Take photos of a paper report"), "Choose a file" (upload_file; "PDF from your phone or WhatsApp"), "Choose photos" (photo_library; "Saved, but not read by the app yet."). Standard mode adds a fourth row "Import many" (UP-8) below a divider. Calm: three rows only, no bulk (STORY-004 edge). Order of steps after choosing: UP-2 (person) first when more than one person is allowed, otherwise skip it; then capture or pick.
Keys `m.upload.add.scan|file|photos|many`.

### UP-2 Who is this for?
List of people, own person first marked "(you)". People the user may not add for are listed but disabled with the reason line "The owner and caregivers can add reports for <name>." (Member sees only own person enabled; Viewer never reaches this screen, the Add button is not shown). In Calm Mode: large names with initials in a circle, own person first. Main "Continue" is disabled until one is picked, reason "Choose a person first". Skipped when the user came from a person's page (person preselected, shown in the top bar). Share path: first screen is UP-10.
One person per batch (STORY-004).

### UP-3 Camera access (CONSENT.md C5, verbatim)
Title "Add papers". Body "To scan a paper, the app needs the camera. To add a photo or PDF, you choose it from your phone; the app sees only what you choose." Main "Allow camera" (then the system prompt). Secondary outlined "Choose files instead" (goes to the file picker). If denied: "The camera is off for this app." with main "Open phone settings" and secondary "Choose files instead" (STORY-002 AC-5).

### UP-4 Scan (entry point only; the scanner's own screens are Google's)
On phones that support it, "Scan with camera" launches Google's ML Kit Document Scanner (DOCUMENT_PIPELINE section 2). The scanner has its own capture, edge detection, crop, retake, multi-page and finish screens. Those screens are Google's, not ours: we do not specify or restyle them. What we specify:
- Our entry: after UP-2 (person) and UP-3 (camera access words), a short pre-screen line in our app "Take a photo of each page. Tap the scanner's finish button when you have them all." with the main button "Open the scanner" (64 dp Calm). It is one tap; no custom camera is built.
- Hand-back: the scanner returns the pages and we show UP-5 (our own screen), then UP-6 and UP-7. Cancelling the scanner returns to where the user was, nothing saved.
- Check of the scanner's own UI against our rules (record in slice 1 on a real phone; problems we cannot fix are written down, not hidden): labelled buttons, 48 dp targets, large-font behaviour, TalkBack. Recommendation if it fails the check for Calm users: show our one-line instructions before opening (as above) and in UP-5 offer "Scan more pages" which reopens the scanner.
- Fallback camera (phones without the scanner; DOCUMENT_PIPELINE says it needs enough memory): our own simple camera screen: full-screen preview, shutter 72 dp labelled "Take photo", counter in words "Page 3", top "Cancel", and a visible button "Finished: 3 pages" (appears after the first page, 64 dp, filled) that goes to UP-5. After each photo: preview with "Retake" and "Use" ("Use" main). Edge finding is not available there: message "Edge finding is not available on this phone. Take a clear photo of the whole page." Still one document.

### UP-5 Your pages
Grid of page thumbnails (2 columns, each with the page number in words "Page 2", `type.bodySmall`), tap a page for a menu "Retake", "Delete page", "Move earlier", "Move later" (no drag-only reordering). Main "Done" (saves the scan as one document, in picked order). Secondary "Add another page" (outlined). Deleting a page: instant with snackbar "Page 3 removed. Undo". Leaving with pages unsaved: back asks nothing; the pages are kept as an "Unfinished scan" for the session (undo principle). It shows as a card on Home ("Unfinished scan: 3 pages", buttons "Continue" and "Discard" with undo) so the person can find it again.

### UP-6 Getting ready (processing; core job states, pipeline 12.1)
Shows steps in words with a single current line: "Reading page 2 of 5", "Making the file smaller", "Checking for repeats". A progress bar always carries the words and the number (tokens section 7); with reduced motion the bar is static. "Cancel" text button (leaves nothing behind). Time target for a 5-page scan is under a minute (REQ-001); on slow phones the text adds "This can take a minute".

### UP-7 Check before saving (one screen; scroll)
Regions, top to bottom:
1. Person (name, "Change" text button, only among allowed people).
2. Type chip row: the suggested type as a selected chip "Lab report", other types behind the button "Change" (its spoken name is "Change type"; bottom sheet list of the nine types). The chip "Suggested" stands beside it; there is no helper line (STORY-008, STORY-122).
3. Suggestions to confirm (STORY-011): fields "Date of report", "Lab or hospital", "Doctor", each prefilled with the suggestion and a small word "Suggested". Each field is editable text or date. Suggestions are never saved without the Save press. The person suggested is checked against the chosen person; if they differ: banner "The name on this report looks like <name>. Is it for <chosen>?" with buttons "Yes, keep <chosen>" and "Change person" (buttons not colour only).
4. Result card (pipeline 4.6, wording from it): "Made smaller: 4.2 MB to 1.1 MB. Removed 2 pages (1 blank, 1 chart). 3 pages kept." Buttons: "Show removed pages" (thumbnails, `m.upload.removed.show`) and, inside, per page "Keep this page" (re-runs the optimising with that page; the optimiser result replaces the card). Once saved, removed pages are gone for good: line "After you save, removed pages cannot be brought back." (OD-013, decided 19 Dec 2026: removal preview optional, counts always shown). When nothing was removed: "No pages removed." When the engine kept everything because it was unsure: "Nothing removed because we were not sure." If more than the allowed fraction would go the card says "Nothing removed" with the same reason.
5. Repeat warnings (STORY-009, STORY-010) as neutral warning banners on `color.surfaceContainerHigh` with an icon (info) and words, not error styling (a possible repeat is not an error): "This file is already saved for <Asha> (14 Jun 2026)." or "A report from <lab> on <date> with the same values is already saved." Buttons: "Skip" (main, large, the default) and "Save anyway" (text). If the match is in Trash: "This file is in the Trash for <Asha>. You can restore it there." with "Open Trash" and "Save anyway". If the check cannot run: "We could not check for repeats. You can still save." (no block).
6. Handwritten label (STORY-020; pipeline 10): if handwriting is detected, a chip "Handwritten" and the line "Handwritten reports are saved but not read by the app. Medicines are never guessed from handwriting." The person can untick the label ("This is not handwritten") with an undo snackbar; ownership of the call is pending A-Q8.
7. Main button "Save report" (pinned at the bottom, 56 dp; Calm 64). Under it, `disclaimer.footer` is not needed on this screen (no values shown yet).
Keys `m.upload.check.*`.

### UP-11 Not optimised (optimisation failed; DISCOVERY_SUMMARY D13)
Decided (OD-013, decided 19 Dec 2026): if making the file smaller fails, the original is saved unmodified and labelled. On UP-7, before saving, the result card reads "It will be saved, but we could not make this file smaller." (the web adopts this exact wording); after saving, UP-9 and DF-3 show only the chip with a chip "Not optimised" (icon info + words); nothing else is asked. The same chip shows on UP-9 and on the report page (DF-3, header line "Not optimised: we could not make this file smaller, so it may use more space"). Main action stays "Save report"; no extra step. Pages are not removed (page removal needs the optimiser), so the card says "No pages removed." Values are still read if reading works; if reading also fails the report is saved with "Not read by the app" and the person can add values by hand.
Considered and not chosen: refusing the file, because a parent has no different file.
Keys `m.upload.notOptimised.*`.

### UP-8 Import many (standard mode only; STORY-004, STORY-005)
Step A: pick files (system multi-picker) then show "<n> files for <person>". Batch rules: switch "Skip files already saved" on by default. Main "Start". Step B (running): "12 of 200" in `type.title`, a bar carrying the same words, the current file name, outlined "Pause". If the connection drops: "Waiting for connection" and it continues by itself. If the app closes, reopening shows "Import paused: 80 of 200 done" with main "Continue" (STORY-005; web resume pending A-Q5). Step C (finished): "197 added, 3 could not be added." List of failed file names with outlined "Try failed ones again"; a second line per file group "Removed pages: 2 in 18 files, listed here" (counts always shown, preview optional, pipeline 4.6/Q4). "Values to check: 24" with button to VR-1. Main "Done". Import does not stop for review (STORY-004 AC-6).

### UP-9 Saved
Title "Saved to <Asha>'s reports" ("Saved" when the name is not known). Lines: "<n> values added to the charts" and, if any, "<m> values to check" with a button "Check them", or "Check it" for one value (VR-1), for people who may confirm. If values are added automatically the words are "Added. Shown as Unverified until checked" (OD-006, decided 19 Dec 2026). Main "Done". Snackbar "Saved. Undo" on arrival: Undo moves the new report to Trash (only available to the person who added it, 8 s).

### UP-10 Shared to the app (STORY-003)
Opened by the system share (ACTION_SEND or SEND_MULTIPLE). Shows "<n> file(s) received" with file names and sizes, then main "Continue" to UP-2. Several files: "Each file becomes its own report" with a switch "Make one report from these photos" for photos only (STORY-001 AC-3). Unsupported types: "This file type can't be added. Use PDF or a photo." Unreadable (sender revoked it): "Please share again." Empty share: "Nothing to add." Not signed in: sign-in first, file kept only in app-private storage; locked: unlock first (see states).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | Picker cancelled: back to where the user was, nothing created. Scan with no pages and Back: nothing saved. UP-8 with zero files: Start disabled with reason "Choose some files first" |
| Loading | UP-6 steps with words and numbers; Save shows "Saving..." and cannot be tapped twice; no half-saved report (a failed upload rolls back, STORY-001 edge) |
| Error | "We could not save this. Nothing was added. Try again." Scan failed mid-way: "Page 3 could not be read. Retake it." Unreadable PDF: "We could not open this file." In bulk, failed files are listed and the rest continue |
| Offline | Scanning, picking and optimising work offline (they run on the phone); Save shows "Needs a connection" and the draft stays with a button "Save when online" which queues it (the queue persists, STORY-005). Bulk shows "Waiting for connection" |
| Locked | Sharing to a locked app: lock screen CM-6 first, then UP-10 with the file still attached (STORY-003 AC-6). Signed out: SI-1, file kept only in app-private storage and deleted if the user does not continue |
| No permission | Viewer: no Add button, nothing here. Member: only own person is enabled in UP-2. Caregiver and Owner: any person. A person under 18 without recorded parental consent: listed disabled "Consent needed first" (STORY-092) |

## Calm Mode variant
Three source rows, no Import many; large shutter and "Page 3" in words; "Done" clearly labelled; UP-7 hides everything but person, "Save report", and the plain messages (removed pages are told, no decision asked: "3 pages kept, 2 blank pages removed.", STORY-007 AC-7); "Skip" is the default for repeats; no type chip row unless the suggestion is "Other" (then one question "What kind of report is this?" with large buttons).

## Accessibility
Camera screen: the shutter, retake, use and cancel are 48 dp or larger with spoken labels; guidance is spoken once ("Page found. Hold still."); a live region announces "Page 3 captured". All counts and progress are plain text for TalkBack. File names are read in full. Focus order on UP-7: person, type, suggestions, result card, warnings, Save. At 200% font the pinned Save button never overlaps fields (scroll padding equals button height + `space.4`). No gesture-only actions (page reorder has Move earlier and Move later).

## Decisions
- OD-013 (decided 19 Dec 2026): original stored unmodified, labelled "Not optimised" (UP-11); removal preview optional, counts always shown.
- OD-006 (decided 19 Dec 2026): confident digital values go to charts as `auto_accepted`, drawn "Unverified"; OCR and AI values always wait for review.
- OD-016 (decided 19 Dec 2026): medicines are suggested from printed prescriptions for confirmation, plus manual entry; handwriting is never read.
- Team-lead positions, not owner decisions: camera scan on Android only (A-Q4); duplicates warn with Skip (default) and Save anyway (A-Q7); handwriting detection suggests the label and the person can change it (A-Q8).

## Interim (slice 5-6) (added 20 Dec 2026; applies to S5-A7 to S6-A3; rules in NAVIGATION section 11)

Defaults in force: O1 (every value waits for review), O2-B (scans are not made smaller, only pages removed), no OCR before S6-A1, no saved copy before slice 7. Order of builds on Android: S5-A7, then S6-A3 (share to the app), then the rest of slice 5. A person must never meet a button that leads nowhere or a line that is untrue.

### UP-1 in S5-A7 (before S6-A2 and S6-A4)
- Two rows, 72 dp: "Choose a file" (icon upload_file, grey line "PDF from your phone or WhatsApp") is the **filled** row; "Choose photos" (icon photo_library, grey line "Saved, but not read by the app yet.", the same on the web). No "Scan with camera", no "Import many", no divider.
- Under the rows, a text button "Adding a PDF from WhatsApp" (icon help, 48 dp) opens UP-12.
- Calm: the same two rows at 72 dp, text `type.calm.*`; the filled row is 64 dp tall.
- When S6-A2 lands, "Scan with camera" becomes the filled row and "Choose a file" becomes outlined (as in UP-1 above).

### UP-12 Adding a WhatsApp PDF (help sheet; both modes; new)
Title "Adding a PDF from WhatsApp". Numbered steps in real text, `type.body` (Calm `type.calm.body`), no pictures with words in them. Two short parts:
- "The easy way" (shown only once S6-A3 is built; before that the part is not shown): "1. In WhatsApp, open the chat with the PDF. 2. Press and hold the PDF, tap the three dots, then Share. 3. Choose <app name> in the list."
- "From this app": "1. Tap Choose a file. 2. Tap the three lines at the top left, then Downloads. WhatsApp PDFs are saved there, in a folder called WhatsApp or in Documents. 3. Tap the PDF."
Main button "Choose a file" (closes the sheet and opens the picker); the sheet closes with "Close" (48 dp) or Back. UNVERIFIED: the exact WhatsApp menu words and the picker's folder names differ by phone and by WhatsApp version. QA and the android-developer check them on a real phone with WhatsApp installed before this ships; the steps are then reworded to match what is on screen, or reduced to the steps that are the same everywhere.
Keys `m.upload.whatsapp.*`.

### UP-2 (unchanged) and UP-5 for "Choose photos"
Several photos become one report in the picked order (STORY-001 AC3): UP-5 "Your pages" opens with the photos, "Done" saves. "Add another page" opens the photo picker again (not the camera, which is S6-A2). Switch "Make one report from these photos" is not needed here (the person already chose the photos together); it exists only on UP-10.

### UP-6 and UP-7 in S5-A7
1. UP-6 steps for a PDF with a text layer: "Reading page 2 of 5", "Looking for pages to remove", "Checking for repeats". For photos: no "Reading" step; the steps are "Preparing page 2 of 3", "Checking for repeats".
2. UP-7 gets a first card, **"What the app read"**, above the result card, so the person is told at the moment of saving what happened. Wording by case, exactly one of:
   - PDF with values: "The app found 25 values. After you save, they wait for you to check them. They are not on the charts yet."
   - PDF with no values found: "The app found no test values in this report. It will be saved so you can open it any time."
   - Photos: "The app does not read photos yet. The photos will be saved as one report, with no values."
   - Handwritten (S6-A5): existing handwritten line.
   `type.body`, icon info, on `color.surfaceContainer`. In Calm it is the first plain message under the person name.
3. Result card in S5-A7: page removal and "Not optimised" wording as above. Photos (O2-B): no size line (STORY-122) and no "Not optimised" chip.
4. Repeat warnings in S5-A9, before S6-B5: the Trash variant reads "This file is in the Trash for <Asha>. It is deleted permanently on <date>." Buttons "Skip" (main) and "Save anyway" (text). No "Open Trash" link. After S6-B5 the line "You can restore it there." and the link "Open Trash" return. Other variants as above. When the match belongs to a different person than the one chosen: "This file is already saved for <Asha>." with "Skip" and "Save for <Chosen> anyway".
5. Skip: the screen closes, snackbar "Skipped. Nothing was added." (8 s, no Undo needed).
6. Files the app refuses, with plain words (STORY-001 AC7, SR-40, TL-7), each shown on UP-6's place with one button "Choose another file":
   - cannot open: "We could not open this file."
   - password: "This PDF needs a password, and the app cannot open it. Ask whoever sent it for a copy without a password."
   - too large: "This file is too large to add. The limit is <n> MB. Choose a smaller file." `<n>` is the number the backend sends from `maxUploadBytes` (TL-7); the design writes no number.
   - not a PDF or photo: "This file type can't be added. Use PDF or a photo."

### Suggestions, S5-A8
- UP-7 fields "Date of report", "Lab or hospital", "Doctor": each shows the small word "Suggested" until edited.
- **Calm shows two suggestions on UP-7**, not none: (a) the wrong-person banner, (b) the report date. A Calm user is the most likely to file a report under the wrong person, so the banner is never hidden.
  - Banner (both modes, same words): "The name on this report looks like <Asha>. Is it for <Ravi>?" Buttons stacked, full width, 56 dp (Calm 64): "Yes, keep <Ravi>" and "Change person". Save is disabled until one is tapped, with the reason line "Please answer the question above." Choosing "Change person" opens the list of people the user may add for (UP-2 list in a sheet).
  - Date in Calm: one line "Date of report: 14 Jun 2026" with the small word "Suggested" and a text button "Change" (48 dp, opens a sheet with one typed date field, as date of birth: hint "For example 5.3.2019" above the field and read with it, the shared date message read with it, a space, dot, slash or dash between the parts; TL decision, 22 Dec 2026, see `docs/design/contracts/S5-A8.md`, "Android Calm date sheet"). Not found: "Date of report: not found" with "Choose date"; the person may save without one (the report shows under "Undated").
  - Lab and doctor stay hidden in Calm and are not saved there. TL decision D5, 22 Dec 2026 (security finding 5): only what the person saw and confirmed is saved; they can be added later in S5-B10 "Edit details" (`docs/design/contracts/S5-A8.md`, section 3).

### UP-9 Saved in S5-A6 and S5-A7
**The value lines below are replaced by `docs/design/contracts/S5-A12.md` (23 Dec 2026).**

Title "Saved to <Asha>'s reports". Then exactly one line, by case (the line "<n> values added to the charts" is never shown, and a zero is never shown):
- Values read: "<n> values were read from this report. They are not on the charts yet."
- Values read and the person may confirm and S5-A11 is built: the same line, then "Check them" (outlined; VR-1) is the first button; "Done" stays the main button.
- No values read, PDF: "No values were read from this report. You can open it any time."
- Photos: "The app does not read photos yet, so no values were read. The report is saved."
Snackbar "Saved. Undo" stays; after Undo: "Report removed." (8 s; 15 s with TalkBack on).
Viewer never reaches UP-9. Main "Done" returns to where the person came from.

### UP-7 and UP-9: offline in S5-A7 (no queue; the queue is S6-A4)
- Picking and processing work offline. Save is disabled, with the reason line "Needs a connection to save." and below it "If you leave this screen, you will need to choose the file again." The draft stays only while the screen is open. When the connection returns, the lines disappear and Save is enabled; the person taps it.
- Back while offline does not ask; the line above already said what happens. The picked file is still on the phone, so choosing it again is possible.
- UP-6 never waits for the network: the repeat check says "We could not check for repeats. You can still save." when offline.
After S6-A4: "Save when online" replaces the disabled Save and the line "It will be saved when you are online."

### S6-A1 OCR states (Android; ML Kit text recognition, compliance still to say bundled or Play services)
- First use, only if the recogniser files must be fetched: UP-6 line "Getting the reader ready. This happens once." with the bar and "<n> of <m> MB" or, if size is not known, "Getting the reader ready" with a static bar and the word "Working". Needs a connection the first time only; offline: "The reader is not ready. Connect once so the app can get it, then try again." with buttons "Try again" and "Save without reading" (outlined: saves the pages, no values, wording as the Photos case).
- Reader failed mid-way: "We could not read this report. You can save it without reading it, or try again." Buttons "Try again" (main), "Save without reading".
- Scan or photo with no values found: UP-7 card "The app found no test values in this report. It will be saved so you can open it any time." (not "you can add values by hand": that is not built).
- O2-B, scans and photos: the result card has no size line (STORY-122); for a scan it says the pages kept and removed. The chip "Not optimised" is never shown for this case (it means a failure, UP-11).
- Values read from a scan always wait for review (existing rule); UP-9 uses the lines above.

### S6-A2 camera: scanner check to record before build (TL-11 asked for it in slice 1; no result exists)
NOT RUN. The mobile-designer cannot run it here; it needs a real phone. Before S6-A2 starts, the android-developer runs the ML Kit Document Scanner on a real phone and records the result in the S6-A2 acceptance contract (`docs/testing/s6/S6-A2.md`), with what we cannot fix. Checklist (each a pass or fail with the phone model and Android version):
1. Every button has a visible word or a spoken label (TalkBack on).
2. Shutter, retake, crop handles, finish: touch targets at least 48 dp.
3. System font at 200%: nothing clipped; the finish button reachable.
4. TalkBack can take a photo, retake it and finish without sight.
5. Page limit: is it fixed or can we set it, and what the finish screen says about it.
6. Does it need the camera permission or does Play services hold it (UNVERIFIED, DOCUMENT_PIPELINE).
Pass rule: items 1, 2 and 4 pass. If they fail for Calm users, S6-A2 ships with our one-line instruction before opening ("Take a photo of each page. Tap the scanner's finish button when you have them all."), "Scan more pages" in UP-5, and the written list of what fails, shown to the design-manager.
Camera refused: UP-3 existing copy "The camera is off for this app." with "Open phone settings" and "Choose files instead".
"Unfinished scan" Home card has its slot from S5-0b (NAVIGATION 11.1): "Unfinished scan: 3 pages", buttons "Continue" and "Discard" (Undo snackbar).

### S6-A3 share to the app, built right after S5-A7
As specified in UP-10. Interim facts: the locked and signed-out cases follow STORY-003 AC6 and AC7 (lock screen first; signed-out keeps the file only in app-private storage). The receiving screen is the first thing a parent meets from WhatsApp, so it carries the person's reassurance: under "<n> file(s) received" the line "Nothing is saved yet." (true until Save on UP-7).
