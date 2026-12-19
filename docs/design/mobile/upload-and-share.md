# Flow: add a report (scan, choose files, import many, share to the app)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.upload.*`.
Pipeline facts come from `docs/architecture/DOCUMENT_PIPELINE.md` sections 4.6 (result card), 9.3 (bands), 10 (handwriting), 12 (jobs); no thresholds are shown or invented here.

Purpose: get a paper or file into the app for the right person in as few steps as possible, show what the app did to it (smaller file, pages removed), and ask the person to confirm only what the app is unsure of.

Stories: STORY-001 (file or photo), STORY-002 (camera scan, several pages), STORY-003 (share to the app), STORY-004 (many files, progress), STORY-005 (resume), STORY-006 (optimise, keep only the optimised copy), STORY-007 (remove blank, graph and summary pages, count recorded), STORY-008 (type suggested), STORY-009 and STORY-010 (duplicates), STORY-011 (date, person, lab, doctor suggestions), STORY-020 (handwritten: stored, labelled, not read), STORY-059 (who may add for whom), STORY-013 (what happens to values after saving).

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
Three rows, 72 dp, icon + words + one grey line each: "Scan with camera" (photo_camera; "Take photos of a paper report"), "Choose a file" (upload_file; "PDF from your phone or WhatsApp"), "Choose photos" (photo_library; "Photos of a report"). Standard mode adds a fourth row "Import many" (UP-8) below a divider. Calm: three rows only, no bulk (STORY-004 edge). Order of steps after choosing: UP-2 (person) first when more than one person is allowed, otherwise skip it; then capture or pick.
Keys `m.upload.add.scan|file|photos|many`.

### UP-2 Who is this for?
List of people, own person first marked "(you)". People the user may not add for are listed but disabled with the reason line "Only the owner or a caregiver can add reports for <name>" (Member sees only own person enabled; Viewer never reaches this screen, the Add button is not shown). In Calm Mode: large names with initials in a circle, own person first. Main "Continue" is disabled until one is picked, reason "Choose a person first". Skipped when the user came from a person's page (person preselected, shown in the top bar). Share path: first screen is UP-10.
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
2. Type chip row: the suggested type as a selected chip "Lab report", other types behind "Change type" (bottom sheet list of the nine types). Helper line "Suggested. You can change it." (STORY-008).
3. Suggestions to confirm (STORY-011): fields "Date of report", "Lab or hospital", "Doctor", each prefilled with the suggestion and a small word "Suggested". Each field is editable text or date. Suggestions are never saved without the Save press. The person suggested is checked against the chosen person; if they differ: banner "The name on this report looks like <name>. Is it for <chosen>?" with buttons "Yes, keep <chosen>" and "Change person" (buttons not colour only).
4. Result card (pipeline 4.6, wording from it): "Made smaller: 4.2 MB to 1.1 MB. Removed 2 pages (1 blank, 1 chart). 3 pages kept." Buttons: "Show removed pages" (thumbnails, `m.upload.removed.show`) and, inside, per page "Keep this page" (re-runs the optimising with that page; the optimiser result replaces the card). Once saved, removed pages are gone for good: line "After you save, removed pages cannot be brought back." (OD-013, decided 19 Dec 2026: removal preview optional, counts always shown). When nothing was removed: "No pages removed." When the engine kept everything because it was unsure: "Nothing removed because we were not sure." If more than the allowed fraction would go the card says "Nothing removed" with the same reason.
5. Repeat warnings (STORY-009, STORY-010) as neutral warning banners on `color.surfaceContainerHigh` with an icon (info) and words, not error styling (a possible repeat is not an error): "This file is already saved for <Asha> (14 Jun 2026)." or "A report from <lab> on <date> with the same values is already saved." Buttons: "Skip" (main, large, the default) and "Save anyway" (text). If the match is in Trash: "This file is in the Trash for <Asha>. You can restore it there." with "Open Trash" and "Save anyway". If the check cannot run: "We could not check for repeats. You can still save." (no block).
6. Handwritten label (STORY-020; pipeline 10): if handwriting is detected, a chip "Handwritten" and the line "Handwritten reports are saved but not read by the app. Medicines are never guessed from handwriting." The person can untick the label ("This is not handwritten") with an undo snackbar; ownership of the call is pending A-Q8.
7. Main button "Save report" (pinned at the bottom, 56 dp; Calm 64). Under it, `disclaimer.footer` is not needed on this screen (no values shown yet).
Keys `m.upload.check.*`.

### UP-11 Not optimised (optimisation failed; DISCOVERY_SUMMARY D13)
Decided (OD-013, decided 19 Dec 2026): if making the file smaller fails, the original is saved unmodified and labelled. On UP-7, before saving, the result card reads "It will be saved as it was. We could not make this file smaller." (the web adopts this exact wording); after saving, UP-9 and DF-3 show only the chip with a chip "Not optimised" (icon info + words); nothing else is asked. The same chip shows on UP-9 and on the report page (DF-3, header line "Not optimised: the file is saved as it was, so it may use more space"). Main action stays "Save report"; no extra step. Pages are not removed (page removal needs the optimiser), so the card says "No pages removed." Values are still read if reading works; if reading also fails the report is saved with "Not read by the app" and the person can add values by hand.
Considered and not chosen: refusing the file, because a parent has no different file.
Keys `m.upload.notOptimised.*`.

### UP-8 Import many (standard mode only; STORY-004, STORY-005)
Step A: pick files (system multi-picker) then show "<n> files for <person>". Batch rules: switch "Skip files already saved" on by default. Main "Start". Step B (running): "12 of 200" in `type.title`, a bar carrying the same words, the current file name, outlined "Pause". If the connection drops: "Waiting for connection" and it continues by itself. If the app closes, reopening shows "Import paused: 80 of 200 done" with main "Continue" (STORY-005; web resume pending A-Q5). Step C (finished): "197 added, 3 could not be added." List of failed file names with outlined "Try failed ones again"; a second line per file group "Removed pages: 2 in 18 files, listed here" (counts always shown, preview optional, pipeline 4.6/Q4). "Values to check: 24" with button to VR-1. Main "Done". Import does not stop for review (STORY-004 AC-6).

### UP-9 Saved
Body "Saved to <Asha>'s reports." Lines: "<n> values added to the charts" and, if any, "<m> values to check" with a button "Check them" (VR-1) for people who may confirm. If values are added automatically the words are "Added. Shown as Unverified until checked" (OD-006, decided 19 Dec 2026). Main "Done". Snackbar "Saved. Undo" on arrival: Undo moves the new report to Trash (only available to the person who added it, 8 s).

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
Three source rows, no Import many; large shutter and "Page 3" in words; "Done" clearly labelled; UP-7 hides everything but person, "Save report", and the plain messages (removed pages are told, no decision asked: "2 pages removed (blank or graph pages)", STORY-007 AC-7); "Skip" is the default for repeats; no type chip row unless the suggestion is "Other" (then one question "What kind of report is this?" with large buttons).

## Accessibility
Camera screen: the shutter, retake, use and cancel are 48 dp or larger with spoken labels; guidance is spoken once ("Page found. Hold still."); a live region announces "Page 3 captured". All counts and progress are plain text for TalkBack. File names are read in full. Focus order on UP-7: person, type, suggestions, result card, warnings, Save. At 200% font the pinned Save button never overlaps fields (scroll padding equals button height + `space.4`). No gesture-only actions (page reorder has Move earlier and Move later).

## Decisions
- OD-013 (decided 19 Dec 2026): original stored unmodified, labelled "Not optimised" (UP-11); removal preview optional, counts always shown.
- OD-006 (decided 19 Dec 2026): confident digital values go to charts as `auto_accepted`, drawn "Unverified"; OCR and AI values always wait for review.
- OD-016 (decided 19 Dec 2026): medicines are suggested from printed prescriptions for confirmation, plus manual entry; handwriting is never read.
- Team-lead positions, not owner decisions: camera scan on Android only (A-Q4); duplicates warn with Skip (default) and Save anyway (A-Q7); handwriting detection suggests the label and the person can change it (A-Q8).
