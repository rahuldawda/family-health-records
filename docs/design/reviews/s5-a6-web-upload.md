# Design re-check before build: S5-A6, add a report on the web

Reviewer: design-manager. Date: 21 Dec 2026. Plan row: `docs/stories/SLICE5_6_PLAN.md`, S5-A6.

Checked:
- `docs/design/web/upload-and-share.md`;
- `docs/design/web/slice5-6-addendum.md`, S5-A6 items A-1 to A-5;
- `docs/design/web/calm-mode.md` (the slice 4 shell and Home order);
- `docs/design/mobile/upload-and-share.md` (shared copy);
- OD-013 and OD-023;
- STORY-001, STORY-006, STORY-007 and STORY-015 acceptance criteria;
- the strings already built in S5-A3 (`packages/i18n/locales/en/upload.json`).

The plan's "UP-5" does not exist on web: UP-3 to UP-5 are Android only (addendum, S5-A6). The web screens are UP-1, UP-2 and UP-6 to UP-9. UP-8 (Import many) is not rendered until S6-A4.

The designs are complete on order, states and most copy. What was missing for a build: real catalogue keys (the docs still say `m.upload.*` / `w.upload.*`; the catalogue is `upload.*`), sizes under OD-023 for this flow, the size units, one removed-pages sentence for every platform, the SR-40 refusal copy (the S5-A3 strings drift from the design), where the flow sits in the shell, and suggested test ids. Those are fixed below. Where this file differs from the two design files, it wins for S5-A6.

## Verdict per item

| Item | Specified enough to build? |
|---|---|
| UP-1 Add a report (dialog at 360, popover at 768, drop zone at 1280) | Yes, with E and F |
| UP-2 Who is this for? | Yes |
| UP-6 Getting ready | Yes. Step words as in the design. The built `upload.working` "Making the file safe to keep" is replaced (B5) |
| UP-7 Check before saving | Yes, with B (copy and keys) and E (sizes) |
| UP-9 Saved | Yes, as addendum A-5 |
| "Not optimised" | Yes (B1) |
| Sizes before and after | Yes, with the units rule (B2) |
| The removed-pages note | Yes, with one sentence for every platform (B3). The preview is open question Q1 |
| A refused file (SR-40) | Yes, with the copy change in B5 |
| No connection | Yes (B6) |
| Viewer sees no upload control | Yes, with the stale-address case (C) |

## A. Where the flow sits in the shell (slice 4)
- **Entry points.** UP-1 opens from "Add a report" on Home (slot 8, `AddReportFab`) and on Reports, in both looks. Standard at 360 uses the extended button fixed bottom right, with content padding as in `calm-mode.md` (web). Standard at 768 and up uses a filled button in the heading row. Calm uses an outlined button, in flow, at the bottom of Home.
- **UP-2 to UP-9 are level-2 pages with no app navigation** (no AppNav and no Calm tab bar), like the export and delete pages. A tab click can then never abandon a half-made report. The h1 takes focus on arrival (`PageTitle`).
- **"Cancel" and leaving.**
  - "Cancel" on UP-2, UP-6 and UP-7 goes back to the page the flow started from, with focus on its "Add a report" button. Nothing is kept.
  - The browser's leave-page prompt is armed from the moment files are chosen until UP-9 or Cancel. It is the only `beforeunload` use besides the export.
  - Browser Back from UP-7 goes to UP-2. A "Cancel" there takes the person out.
- **UP-1 dialog** (360) is a native `dialog` (W-3). At 200% text its rows grow and the dialog scrolls; it is never taller than the window.

## B. Copy and keys (all in `packages/i18n/locales/en/upload.json`, prefix `upload.`)

1. **Not optimised** (OD-013, A-1).
   - UP-7 line, in the result-card place: `upload.notOptimised` = "It will be saved as it was. We could not make this file smaller." It uses a neutral `info` icon with the words.
   - UP-9, DF-3 and the Reports row show the chip `upload.notOptimisedChip` = "Not optimised" (word with the `info` icon, neutral, not an error).
   - Android uses the same keys.
2. **Sizes before and after** (STORY-006 AC5).
   - `upload.madeSmaller` = "Made smaller: {{before}} to {{after}}."
   - Units: one decimal in MB from 1 MB up, a whole number in KB below 1 MB ("Made smaller: 820 KB to 310 KB."). 1 MB is 1,000,000 bytes, which is the same unit as the size-limit copy, so the two numbers agree. If both values round to the same text, show two decimals.
   - Keys: `upload.sizeMb` = "{{n}} MB", `upload.sizeKb` = "{{n}} KB". Numbers use `en-IN` formatting.
   - A file that is not made smaller uses B1. Photos use `upload.photosAsIs` = "Saved at its original size." (no chip).
3. **Removed pages** (STORY-007 AC7). One sentence on every platform and in both looks, the AC wording, so the web drops the "(1 blank, 1 chart)" variant:
   - `upload.removedPages_one` = "1 page removed (a blank or graph page)."
   - `upload.removedPages_other` = "{{count}} pages removed (blank or graph pages)."
   - Then the existing `upload.readyPages_*` ("3 pages kept.").
   - With nothing removed, there is no removed line and only the kept line.
   - UP-9 repeats the removed line under "Saved." when pages were removed, so the person sees it after saving too (Q6: the removed pages are gone for good).
4. **File too large** (TL-7, A-3).
   - `upload.tooLargeTitle` = "This file is too large to add."
   - `upload.tooLargeBody` = "The limit is {{limit}} MB and this file is {{size}} MB. Choose a smaller file, or split it into parts and add each part."
   - When the limit is not known, only the title.
   - The S5-A3 parse limit (`upload.refused.too_large`) shows this same copy, so the person meets one "too large" message, not two.
5. **A refused file (SR-40 and the other S5-A3 refusals).**
   - Title: the built `upload.refusedTitle` = "This file cannot be added."
   - Body for `verification_failed`, `bad_pages`, `too_many_objects` and `unreadable`: `upload.refused.cannotOpen` = "We could not open this file. Choose another file, or ask for a new copy of the report."
   - The built strings "make this file safe" and "make safe" are replaced, because "safe" suggests the person's report is dangerous (nothing alarming). The SR-40 reason is never shown; the log carries the code only.
   - `encrypted`, `too_many_pages` and `timeout` keep their built words.
   - UP-6's `upload.working` becomes "Reading the file", and the step lines of the design follow it.
   - Treatment: icon `error` with the words, `role="alert"`, focus on the title. Actions "Choose another file" (main) and "Cancel"; Escape equals Cancel.
   - If a protected S5-A3 test pins the old words, the qa-lead amends it with this PR.
6. **No connection** (B6).
   - UP-7: `upload.offlineSave` = "Needs a connection to save. Keep this page open." It sits directly above "Save report", with `id="upload-offline-reason"`.
   - "Save report" is `aria-disabled` with `aria-describedby` pointing at that line (it stays focusable). The common offline banner is at the top.
   - Choosing and reading still work offline, in the tab.
   - When the connection returns, the line goes away and Save is live again. Nothing is resent by itself.
   - A save that fails part way: `upload.saveFailed` = "We could not save this. Nothing was added. Try again." Typed choices are kept.
7. **Photos and scans until S6-A1**: `upload.noOcrYet` (A-5 wording).
   **Dropped folder**: `upload.folder` = "Folders can't be added. Choose the files inside."
   **Wrong type**: `upload.unsupportedType` = "This file type can't be added. Use PDF or a photo."

## C. Viewer and other roles
- **Viewer.** No "Add a report" anywhere, no drop zone, no UP-1. The elements are not rendered at all, not greyed. Reports says `calm.tab.askFamily` = "Ask your family to add one".
- **Stale or typed address.** A viewer who opens a typed or old address of the flow gets `NotAllowedNotice` with "Only the owner, a caregiver or the person themselves can add reports." (`upload.notAllowed`) and "Back". No picker opens.
- **Member.** UP-2 lists only their own person as enabled. The others are disabled with the design's reason line.

## D. Calm (only once Calm is chosen; OD-023 does not apply here, the flow is always after a look exists)
- UP-1 shows "Choose a file" and "Choose photos" only. No drop zone, no "Import many".
- UP-7 shows the person, the B1, B2 and B3 lines and "Save report", plus the S5-A8 banner and date when they apply. Duplicates use "Skip" as the default.
- Sizes: buttons and rows 64 px, `type.calm.*`.

## E. Sizes (Standard)
- Main buttons ("Continue", "Save report", "Choose another file", "Done") are 56 px (`--size-target-main`), `type.body` 18 px.
- UP-1 rows and UP-2 radio rows are 72 px.
- Text buttons ("Cancel", "Change") are at least 48 px.
- At 200% zoom every width falls back to the 360 column. On UP-7 there is no fixed bar (design). The result card and the refusal text wrap at whole words.

## F. Suggested test ids (the qa-lead may rename in the S5-A6 contract)

| Element | Test id |
|---|---|
| Entry button | `add-report` |
| UP-1 | `upload-dialog`, rows `upload-choose-file` and `upload-choose-photos` |
| Drop zone | `upload-dropzone` |
| UP-2 | `upload-person-<profileId>`, `upload-continue` |
| UP-6 | `upload-progress` (the `role="status"` line), `upload-cancel` |
| UP-7 | `upload-made-smaller`, `upload-not-optimised`, `upload-photos-as-is`, `upload-removed-pages`, `upload-kept-pages`, `upload-offline-reason`, `upload-save`, `upload-save-failed` |
| Refusals | `upload-refused` (title), `upload-refused-body`, `upload-choose-another`, `upload-too-large` |
| UP-9 | `upload-saved` (h1), `upload-chip-not-optimised`, `upload-done` |
| Viewer | no `add-report` and no `upload-dropzone` in the DOM; stale address shows `not-allowed` |

## G. Focus order (adds to the design's)
- UP-7: person ("Change"), type, suggestions, result card ("Show removed pages" only if Q1 is yes), warnings, the offline reason (not focusable), "Save report", "Cancel".
- Refusal: title (focused), body, "Choose another file", "Cancel".
- UP-9: h1 focused, then "Done", then the snackbar's Undo once S4-8 is on `main` (W-4).

## Decisions (team lead, 21 Dec 2026)
- **Q1. No removed-page preview in S5-A6: the count line only (B3).** "Show removed pages" and "Keep this page" are not rendered.
  - This holds as long as the qa-lead confirms STORY-007 AC6 does not need the preview. AC6 as written is the pgTAP check of `documents.removed_page_count`, and Q6 calls the preview optional.
  - The UP-7 focus order (G) has no preview step.
- **Q2. TL-7: the production cap is PROVISIONAL** and equal to the engines' existing input limit in `packages/core/src/pdf/limits.ts`. It could not be measured here, because the owner's reports are not in this environment. The e2e fixtures set their own value in config.
  - While the cap is provisional, the "too large" copy is number-free: `upload.tooLargeTitle` "This file is too large to add." plus `upload.tooLargeBodyNoLimit` = "Choose a smaller file, or split it into parts and add each part."
  - The numbered body `upload.tooLargeBody` is not used until the team lead fixes the cap.
- **The B5 copy change is accepted.** The S5-A3 refusal bodies become "We could not open this file. Choose another file, or ask for a new copy of the report.", and `upload.working` becomes "Reading the file". The qa-lead amends any protected test that pins the old words.

## Sign-off

Signed off for build: design-manager, 21 Dec 2026.

## Addendum, 21 Dec 2026: `document.updateApp` (STORY-057 AC5)

Shown in place of a stored report whose encryption or format version this build cannot read. It is never an error banner: nothing is wrong with the report.

**Keys.** Both go in `packages/i18n/locales/en/common.json`, under a new top-level object `"document"`. No other catalogue file has a `document` key, so the shallow merge is safe.

| Key | Where | Text |
|---|---|---|
| `document.updateApp` | Android, and the key core returns | "This report was saved with a newer version of the app. Update the app, then open the report again." |
| `document.updateAppWeb` | web only | "This report was saved with a newer version of the app. Reload this page to get the newest version, then open the report again." |

The web screen maps core's `update_app` code to `document.updateAppWeb`, because on the web a reload is the update.

**Treatment.**
- Plain paragraph in the report's place, test id `document-update-app`. The page title stays the report's own h1, so nothing names the report's contents beyond what the list already shows.
- Neutral `info` icon with the words. No `role="alert"`; it is in the reading order.
- Buttons:
  - web: the filled button "Reload page" (`document.reload`), 56 px Standard / 64 px Calm, then "Back";
  - Android: "Back" only. The update banner (STORY-089) carries "Download" once it exists, and no download link is invented here.
- 200% text: it wraps at whole words. Same words in Calm, at Calm sizes.

## Follow-ups after the build review, 21 Dec 2026 (team lead decision)
- **UP-9 value lines (addendum A-5).** This PR ships the photo and scan line only: "The app has not read the values in this file yet." (`upload.savedNotRead`, shown for a photo or a PDF with no text layer). The lines with value counts ("<n> values were read from this report...", "No values were read...") come with S5-A11, which is the first PR that reads values on the web. Never "0 values added".
- **UP-6 progress words.** The reading step says "Reading the file" without page numbers: the engine workers report no progress yet. "Reading page 2 of 5" needs a progress message from the inspector worker; recorded as a gap, not built here.
- **UP-2 per-row reason.** The one note under the list stays ("You can add reports only for yourself.").
- `UploadNotAllowed` and `DocumentUpdateApp` are not mounted anywhere yet (no address for the flow, no document screen); recheck when DF-3 lands.
