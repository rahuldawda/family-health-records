# Design check before build: S5-A7, add a report on Android

Reviewer: design-manager. Date: 21 Dec 2026. Plan row: `docs/stories/SLICE5_6_PLAN.md`, S5-A7 (STORY-001 AC1, 3, 8; STORY-006 AC4; STORY-007 AC7).

Checked:
- `docs/design/mobile/upload-and-share.md`, including its "Interim (slice 5-6)" section;
- `docs/design/mobile/calm-mode.md` (CM-3 Home and the slot order);
- NAVIGATION 11;
- OD-013 and OD-023;
- my S5-A6 web review and its decisions (`docs/design/reviews/s5-a6-web-upload.md`);
- the strings and components built and approved for the web in #93 (`packages/i18n/locales/en/upload.json`, `common.json` `document.*`).

The mobile design is detailed. What it lacked for this build:
- the copy already changed and shipped on the web (shared catalogue);
- the order of steps (pick, then person);
- the hand-off from the system picker;
- `PageImage` on UP-5;
- where the Android "Add a report" sits and how TalkBack reaches it;
- the Android variants of a few strings;
- suggested test ids.

Those are fixed here. Where this file differs from `mobile/upload-and-share.md`, this file wins for S5-A7.

Screens on Android in S5-A7: UP-1 (sheet), UP-2, UP-5 (only for "Choose photos"), UP-6, UP-7 and UP-9, plus the refusals. UP-3 and UP-4 (camera) are S6-A2, UP-8 (import many) is S6-A4, and UP-10 (share) is S6-A3.

## Verdict per item

| Item | Ready to build? |
|---|---|
| "Add a report" on Home (Standard and Calm) | Yes, with A |
| UP-1 sheet and the system picker hand-off | Yes, with B. Open question Q1: the WhatsApp help (UP-12) |
| UP-2 Who is this for? | Yes (mobile design, unchanged), with the order rule in B |
| UP-5 Your pages, with `PageImage` | Yes, with C |
| UP-6, UP-7, UP-9 | Yes, with D (the same lines as the web; the same follow-ups) |
| Refusals (SR-40, password, HEIC, type, too large) | Yes, with E |
| No connection | Yes, with E |
| Viewer | Yes: no "Add a report" anywhere, nothing reachable |
| `document.updateApp` (Back only) | Yes, with F |
| OD-023 sizes, 200% text, TalkBack order and focus, Calm | Yes, with G |

## A. "Add a report" on Home
- **Standard.** Extended button "Add a report" (icon add plus the word), filled, 56 dp, pinned bottom right above the tab bar on Home (CM-3 item 7).
  - The Home scroll content gets bottom padding equal to the button height plus `space.4`, so it never covers the last line or the disclaimer footer (NAVIGATION 11.3 rule 5).
  - At 200% font the button grows with its label and stays one button; the padding follows it.
- **Calm.** Outlined, full width, 64 dp, in the flow after the Emergency card button (slot 8) and before the footer spacer. Not pinned.
- **Viewer** (any look): not rendered.
- **Test id** `add-report` (as the web). Accessible name "Add a report, button".
- **TalkBack.** In Standard the pinned button is rendered after the scroll content, so TalkBack reaches it last on Home, after the footer.

## B. UP-1 sheet and the system picker
- **Rows.** Bottom sheet titled "Add a report" (`upload.chooseTitle`), two 72 dp rows:
  - "Choose a file" (filled, the main row), grey line `upload.chooseHintPhone` = "A PDF from your phone or WhatsApp.";
  - "Choose photos", grey line `upload.choosePhotosHintPhone` = "Photos of a report. They are saved, but the app does not read them yet.";
  - then "Cancel" (text, 48 dp; Calm 64).
  - No camera row and no "Import many".
  - On opening, TalkBack focus goes to the sheet title.
- **Order: pick first, then the person (UP-2), the same as the web.** This replaces the mobile design's "UP-2 first" for S5-A7.
  - Reason: same order on both platforms (review rule 4), and a cancelled picker then never follows a question.
  - UP-2 is skipped when only one person can be chosen.
  - When S6-A2 brings the camera, the camera path may ask the person first; that is S6-A2's design check.
- **Hand-off.** "Choose a file" opens the system document picker for PDF, JPEG, PNG and WebP; "Choose photos" opens it for JPEG, PNG and WebP, with several allowed. The picker is system UI; we do not style it.
  - Cancelled: the sheet closes, nothing is created, and TalkBack focus returns to "Add a report" (`AccessibilityInfo.setAccessibilityFocus`).
  - Picked: the file is copied to app-private storage (security, plan row). Then type and size are checked before reading (E), then UP-2 or UP-6.
  - Several photos go to UP-5 first.
- **FLAG_SECURE** from UP-5 on: every screen that draws a page or a result (UP-5, UP-6, UP-7, UP-9, refusals). Add them to `SECURE_SCREENS`.

## C. UP-5 Your pages (several photos; `PageImage`)
- **Grid.** Two columns of `PageImage` thumbnails, each with "Page 2" under it (`upload.pageLabel` = "Page {{n}}", `type.bodySmall`). At 200% font, and on narrow phones, one column.
- **Thumbnail states.**
  - Loading: an empty box of the page's shape, with the static words "Loading page {{n}}" (`upload.pageLoading`).
  - Failed: `upload.pageUnavailable` = "This page cannot be shown.", and the page can still be deleted or moved.
- **Actions.** Tapping a page opens a small sheet titled "Page {{n}}" with "Move earlier", "Move later" and "Delete page". Each is 56 dp; "Move earlier" is not shown on page 1 and "Move later" not on the last. There is no drag; no Retake (no camera in S5-A7).
  - Deleting: snackbar "Page {{n}} removed. Undo" (8 s; 15 s with TalkBack on).
  - "Add another page" (outlined, 56 dp) reopens the photo picker; the new photos go after the last page.
  - Main "Done" (pinned, 56 dp; Calm 64) makes one report in this order.
- **TalkBack.** Each thumbnail is one element: "Page 2 of 3, button". The image itself has no text of ours. After a move, focus stays on the moved page at its new place, and a polite announcement says "Page 2 is now page 1" (`upload.pageMoved`).
- **Test ids:** `upload-pages`, `upload-page-<n>`, `upload-page-earlier`, `upload-page-later`, `upload-page-delete`, `upload-add-page`, `upload-pages-done`.

## D. UP-6, UP-7, UP-9: the same lines as the web
- **UP-6.** `upload.working` "Reading the file" in a polite live region, with "Cancel" (text). "Reading page n of m" is the same follow-up as on the web.
- **UP-7 lines, shared keys, exactly as on the web:**
  - `upload.personLine`;
  - `upload.madeSmaller` with the units rule (`sizes.ts` logic in core or copied exactly);
  - `upload.notOptimised` (neutral info icon);
  - `upload.photosAsIs` plus `upload.noOcrYet`;
  - `upload.removedPages_*`, then `upload.readyPages_*`;
  - `upload.saveFailed`.
- **Value counts.** The "What the app read" card and the value-count lines are the same follow-up as on the web (team lead, S5-A6). S5-A7 does not build them.
- **Save.**
  - "Save report" is pinned at the bottom, 56 dp (Calm 64), with "Saving..." while busy and no second press.
  - "Cancel" (text) sits under it in the same pinned area; at 200% font the two stack and the scroll padding follows.
  - Hardware Back equals Cancel and asks nothing, and the app says that the report was not saved (contract UPLOAD-LEAVE).
- **UP-9.**
  - Title `upload.saved`.
  - Body `upload.savedTo` = "Saved to {{name}}'s reports." This is a new shared key; the web may add it later, and it is not a blocker there.
  - Then `upload.removedPages_*` when pages were removed, the "Not optimised" chip, and for photos and scans `upload.savedNotRead`.
  - Main "Done" returns to where the flow started, with TalkBack focus on "Add a report".
  - The snackbar "Saved. Undo" only once S4-8's trash write path is on `main`, as on the web.

## E. Refusals and no connection (Android wording where the phone differs)
- **Treatment.** Shown in UP-6's place: title (header, TalkBack focus on arrival), body, main "Choose another file" (56/64 dp), then "Cancel". No reason code and no file name.
- **Copy:**

| Case | Title | Body |
|---|---|---|
| SR-40 and other cannot-open cases | `upload.refusedTitle` | `upload.refused.cannotOpen` (shared): "We could not open this file. Choose another file, or ask for a new copy of the report." |
| Password | `upload.refusedTitle` | `upload.refused.encryptedPhone` = "This PDF is locked with a password, and the app cannot open it. Ask whoever sent it for a copy without a password." (A phone has no easy way to remove a password, so the web's PDF-viewer steps are not used here.) |
| HEIC | `upload.refusedTitle` | `upload.heicPhone` = "This photo is in a format the app cannot add (HEIC). Take a screenshot of the photo, then add the screenshot." (Android phones make HEIC too, so "from an iPhone" is not used.) |

HEIC and security R6 (decision A): the refusal code stays `upload.heic`, as security R6 requires. Only the words the phone screen shows for that code come from `upload.heicPhone`. If a protected Android test pins the shared `upload.heic` text, the screen uses the shared text and nothing else changes.
| Wrong type | `upload.refusedTitle` | `upload.unsupportedType` (shared) |
| Too large (provisional cap, TL-7 decision) | `upload.tooLargeTitle` | `upload.tooLargeBodyNoLimit` (shared, no number) |

- **No connection on UP-7.** `upload.offlineSavePhone` = "Needs a connection to save. If you leave this screen, you will need to choose the file again." It goes directly above "Save report". Save shows as disabled (opacity 0.7) and stays focusable, with `accessibilityState={{ disabled: true }}` and the reason read with it (`accessibilityHint` = the reason).
  - When the connection returns, the line goes away and Save is live again. Nothing is resent by itself.
  - The repeat check never waits: when offline it says "We could not check for repeats. You can still save." (S5-A9).

## F. `document.updateApp` on Android
`document.updateApp` (common.json): "This report was saved with a newer version of the app. Update the app, then open the report again." It has a neutral info icon and "Back" only (no link is invented), test id `document-update-app`. The report's title stays. It is not mounted until a document screen exists; build the component now, as the web did.

## G. Sizes, 200% text, TalkBack, Calm
- **Sizes** (a look exists by now; OD-023 only covers screens before a look): Standard main buttons 56 dp, rows 72 dp, text buttons at least 48 dp, body 18 sp. Calm 64 dp buttons, 72 dp rows, `type.calm.*`.
- **200% font.** Every screen scrolls. Pinned footers (Save; Done on UP-5) grow with their labels and the scroll padding follows. Grey row lines and refusal text wrap at whole words. The UP-5 grid drops to one column.
- **TalkBack order:**
  - UP-7: title, person line, the result lines in order, the offline reason, then the pinned "Save report" and "Cancel".
  - UP-9: title, body, lines, "Done".
  - Refusal: title, body, "Choose another file", "Cancel".
  - Every new screen puts accessibility focus on its title (header role).
- **Calm.**
  - UP-1: the two rows at Calm sizes; the filled row is 64 dp tall.
  - UP-2: initials circles.
  - UP-7: person, the plain lines and "Save report" only (S5-A8 adds its banner and date later).
  - UP-9 as Standard.

## H. Suggested test ids (shared with the web where the element is the same; the qa-lead may rename)
- Shared with the web: `add-report`, `upload-choose-file`, `upload-choose-photos`, `upload-person-<id>`, `upload-continue`, `upload-progress`, `upload-cancel`, `upload-made-smaller`, `upload-not-optimised`, `upload-photos-as-is`, `upload-removed-pages`, `upload-kept-pages`, `upload-offline-reason`, `upload-save`, `upload-save-failed`, `upload-refused`, `upload-refused-body`, `upload-choose-another`, `upload-saved`, `upload-chip-not-optimised`, `upload-values-not-read`, `upload-done`, `document-update-app`, `document-back`.
- Android only: `upload-sheet` and the UP-5 ids in C.

## Decisions (team lead, 21 Dec 2026)
- **Q1. No WhatsApp help sheet (UP-12) in S5-A7.**
  - The plan row lists only UP-1, UP-2 and UP-5 to UP-9, and the "Choose a file" hint already names WhatsApp. UP-1 shows no help text button.
  - Follow-up: UP-12 ships in its own PR once android-qa has checked its steps on a real phone with WhatsApp installed.
- **Q2. The value-count follow-up (S5-A6) covers Android too.**
  - S5-A7 shows only the photo and scan line (`upload.noOcrYet` on UP-7, `upload.savedNotRead` on UP-9).
  - The "What the app read" card and the count lines come with that follow-up, on both platforms at once.

## Sign-off

Signed off for build: design-manager, 21 Dec 2026.
