# UI contract: words for when the app does not know (lost answers, a file left behind, "Open file")

Owner: design-manager. Date: 23 Dec 2026. Same ids and English on web and Android, unless a row says otherwise.
Behaviour it belongs to: `fix/write-outcome-truth` (cases 1 to 7), `fix/story-087-android-export` (case 8), `feat/s5-b9-followups` (case 9), STORY-109 (case 10).

## 0. Rules for cases 1 to 7
- **When:** the change was sent, no answer came, and reading it back failed too. If it could be read back, the screen shows what is there, as built, and none of these sentences.
- **What it says:** only that the change *may not be saved*, and the next step. Never "Nothing was saved", "Nothing was changed" or "Saved".
- **Look:** the plain notice (`Banner` without `error`; web `.banner`), not the error colour. `role="status"` on the web, a polite live region on Android. Spoken once.
- **Place:** where that screen shows its "We could not save" sentence. Never both at once.
- Focus stays on the button that was pressed. What the person typed stays. The sentence goes at the next press.
- **Sizes:** Standard `type.body` 18 / 28; Calm `type.calm.body` 22 / 32. The words are the same in both looks. At 200% text they wrap and nothing is cut.
- When the phone or browser is offline, the button is off and "Needs a connection" shows as today, under the sentence (case 4 differs).

## 1. Emergency card (EC-3)
| Id | Key | English |
|---|---|---|
| `ec-save-unsure` | `emergency.saveUnsure` | This may not be saved. Check your internet, then press Save again. |

Directly above "Save". Pressing Save again sends the same card, so it is safe. Standard sizes only: this form is never drawn in Calm.

## 2. About you (FS-1)
| Id | Key | English |
|---|---|---|
| `about-unsure` | `family.about.unsure` | This may not be saved. Check your internet, then press Continue again. |

Under the title, where `about-banner` is. Sizes of the look the screen already has.

**If the lost answer was "under 18", the account is already gone.** After case 2, an answer "no such account" (401 or 404) must not show "We could not save. Try again.", because it can never work:
- the date in the form is under 18: the existing under-18 screen, "You need to be 18 to have your own sign-in. Ask a parent to add you.";
- otherwise: sign out and show the first screen, with the words of section 11.

Which code really comes back was not tested. The developer checks it on the local stack first.

## 3. Person choice (`whose-button`)
| Id | Key | English |
|---|---|---|
| `whose-not-saved` (same id) | `person.unsure` | The app may not remember this choice. |

Same place and look as "We could not remember your choice." (not the notice of section 0). Sizes as that line has today. The person can go on: the screen already shows the person they chose, with the name.

## 4. Saving a report (UP-7)
| Id | Key | English |
|---|---|---|
| `upload-save-unsure` | `upload.saveUnsure` | This report may not be saved yet. Stay on this screen, check your internet, then press Save report again. |

- Directly above "Save report". It is also the description of that button (`aria-describedby`; Android `hint`).
- While it shows, the offline line (`upload-offline-reason`) is **not** drawn: "you will need to choose the file again" may be untrue now, and would lead to a second copy. The button is still off while offline.
- "Cancel" and Back stay as they are and ask nothing.

**The form is read-only while a save runs, and stays so while this sentence shows.** A change made then would be on the screen but not in the record.
- Every field and control stays in its place with its value. No new words while saving: the button says "Saving...".
- They must *look* off, all of them, also the type rows in Calm: a person who presses something that looks normal and gets no answer thinks the phone is broken. Look: the disabled colours of STORY-103 AC11 (words in `onSurfaceVariant`, pale border, full opacity), not a faded control.
- While the sentence shows, it is also the description of every control that is off, so TalkBack and screen readers say why.
- The warning about a report that is there already is not shown again after the sentence: pressing "Save report" sends the same report, it makes no second copy.

**Android, the app lock closed the flow while a save was running or after this sentence.** "The report you were adding was not saved. Add it again." may be untrue then. Instead:

| Id | Key | English |
|---|---|---|
| `upload-dropped` (same id) | `upload.droppedUnsure` | The report you were adding may not be saved. Look in Reports before you add it again. |

It needs the Reports tab (#113). Before the save was pressed, the old sentence stays: it is true.

## 5. A change in Family
| Id | Key | English |
|---|---|---|
| `family-change-unsure` | `family.changeUnsure` | Your last change may not be saved. Check your family list before you do it again. |

- On the existing "could not load" screen, as the first line. Under it the existing line stays: "Needs a connection" or "We could not load your family. Try again.", and the button "Try again".
- It covers: add a person, agreement, undo of a withdrawal, withdraw consent, role, remove, transfer, leave and its answer, approve or decline a child.
- When the family loads, the sentence goes and the screen shows what is true now.
- **After "Try again", adding a person opens the Family list, not the filled form.** Otherwise the person presses Save again and the same relative is there twice. The other changes return to their own screen.
- Standard sizes. In Calm (these screens opened from "Delete my account", STORY-110 section 3c) Calm sizes.

## 6. The invite was made, but its link was lost
The app opens "Open invites" (SI-9), as built. New at the top, under the title:

| Part | Id | Key | English |
|---|---|---|---|
| Notice | `invites-link-lost` | `signin.open.linkLost` | We could not get the invite link. Please make a new invite. |
| Main button (filled) | `invites-new` | `family.list.invite` (exists) | Invite someone |

- True whether or not an invite was made: a link is given only once, so an invite without its link cannot be sent. It stops working after 7 days by itself.
- Only when the person arrives this way. Never when they open "Open invites" themselves.
- "Invite someone" opens an empty SI-7. Offline: off, with "Needs a connection".
- If the list cannot be read, the notice still shows, and "Try again" is the main button in place of "Invite someone".
- Focus goes to the title; the notice is read next. Sizes as in case 5.

## 7. Agree again (after "Keep my account", and STORY-110)
"You need internet to sign in" is wrong here: the person is signed in. So are "Sign-in did not work. Try again.", "Signing in..." and "Next you sign in with Google." on the same screen. On the way **in** with an invite all four stay.

| State | Id | Key | English |
|---|---|---|---|
| Saving (button) | `consent-acknowledge` (STORY-110: `consent-next`) | `disclaimer.saving` (exists) | Saving... |
| Refused or failed | `consent-save-failed` | `disclaimer.saveFailed` (exists) | We could not save your answer. Try again. (error look) |
| No answer, not readable | `consent-save-unsure` | `consent.saveUnsure` | Your answer may not be saved. Check your internet, then try again. |
| Offline before the press | the button is off | `family.needsConnection` (exists) | Needs a connection |
| "Next you sign in with Google." | | | not drawn |

Agreeing twice does no harm. Sizes of the look.

**Delete my account and Keep my account:** "Needs a connection" with "Try again" stays. It claims nothing about the request.

## 8. Download my data on Android: the unfinished file could not be deleted
Used when the app tried to delete the half-written file and that failed: after an error, and after "Stop". In every other case today's sentences stay: they are true.

| Part | Id | Key | English |
|---|---|---|---|
| Line 1 after an error | `export-error` | `export.failedTitle` (exists) | We could not finish |
| Line 1 after "Stop" | `export-error` | `export.stopped` | Stopped |
| Line 1, only the owner / too large | `export-error` | as today | as today |
| Line 2 | `export-leftover` | `export.leftover` | Part of your file may still be in the folder you chose. It can hold health records, so please delete it. |
| Line 3 | `export-leftover-name` | `export.leftoverName` | File name: {{file}} |

- At the next start of the app a sheet says it again, until OK. One file: "Your download did not finish" (`export.leftoverTitle`), then lines 2 and 3. Two or more: "Some of your downloads did not finish", then
  "Parts of {{count}} files may still be in the folders you chose. They can hold health records, so please delete them all.", and one "File name:" line for each different name that is known. The count includes files whose name is not known.
- One error notice (`Banner error`), three lines, line 1 in `type.title` (Calm `type.calm.title`). Spoken as one message. "Nothing was saved" is never drawn with it, also not in "The export is not available right now. ...".
- `{{file}}` is the name Android gave the file, which can end in " (1)". It holds the day and the time of the export, to the second, so another export practically never has the same name. If the app cannot read that name, line 3 is left out. The name is shown, never logged.
- After "Stop" the person stays on this screen to read it, instead of going back to "Your privacy". When the file was deleted, "Stop" goes back as today.
- Main button "Try again", or "Back" where today's screen has "Back". The notice stays until the next press.

## 9. "Open file" on the web (DF-3)
The file is not opened: the browser saves a copy. The words say that.

| Part | Id | Key | English |
|---|---|---|---|
| Main button | `report-open` | `reports.report.openWeb` | Download file |
| While it works | `report-opening` | `reports.report.gettingWeb` | Getting the file... |
| Line under the button | `report-open-copy` | `reports.report.copyNote` | This saves a copy on this device. If other people use it, delete the copy when you are done. |
| After it was handed to the browser | `report-open-started` | `export.doneWhere` (exists) | Look in your browser's downloads. |
| Failed, also when the browser blocked it | `report-open-error` | `reports.report.getFailedWeb` | We could not get this file. Try again. |
| Too many | `report-open-limit` | `reports.report.openLimit` | unchanged |
| Activity line | `report-open-note` | `reports.report.openNoteWeb` | Activity will show that you opened this report. |

- "(opens in a new tab)" goes, and with it `target="_blank"`. It is a button. **No tab should open at all**: the file is saved from this page. If a browser needs one, it closes by itself and the person is back on this page.
- Order: button, "Look in your browser's downloads." or the error, copy line, Activity line. The copy line is the description of the button, so it is heard before the press.
- `report-open-started` is `role="status"`, body size. It does not say "Saved": the page cannot know that. Focus stays on the button.
- The device can be a phone, so never "this computer".
- Calm: same words; button 64 px, lines 22 / 32, the two notes 20 / 28. Standard: 56 px, 18 / 28 and 16 / 24.
- Android stays without this button until S5-B10. There the file opens inside the app, so the word there is "Open file".
- This replaces the "Open file" row in `S5-B9.md`. The end-to-end and unit tests that pin the old words need a qa-lead amendment.

## 10. Who runs this app (STORY-109)
| Part | Id | Key | English |
|---|---|---|---|
| Button | `privacy-contact-write` | `common.contact.write` | Send an email |
| Not set | `privacy-contact-not-set` | `common.contact.notSet` | The contact details are missing in this version of the app. |

- "Build" is a word for developers. Only a test version can show the second sentence.
- On "Delete your account" (public page) the same block (name, address, "Send an email") stands directly under the "How to ask" paragraph, above the "Privacy policy" link. That page tells the person to write to someone, so it must say to whom.

## 11. The session has ended (the server refuses it): sign-in screen, SI-1 and SI-5
The words are the same in Standard and Calm.

| When | Id | Key | English |
|---|---|---|---|
| Android, no saved reports were removed from the phone (for example in About you) | `signin-signed-out` | `signin.status.signedOut` | You have been signed out. Please sign in again. |
| Android, saved reports were removed from the phone | `signin-signed-out` | `signin.again.wiped` (approved with SI-5, new in the catalogue) | Please sign in again. For your safety, the reports saved on this phone were removed. They come back when you sign in. |
| Web, always, also in About you | `signin-signed-out` | `signin.status.again` (exists) | Please sign in again. Nothing about your records is saved in this browser. |

- One of the three, never two. The web needs no `signedOut` text.
- **Place:** directly under the title, above the first paragraph. At 200% text it would be off screen under the three paragraphs.
- **Look:** the plain notice, not the error colour. `role="status"` on the web, a polite live region on Android. Spoken once.
- It goes when the person presses "Continue with Google". "You need internet to sign in" or "Sign-in did not work. Try again." then takes its place.
- **Not shown** after the person pressed "Sign out", after "You are no longer in this family", or after the account was deleted.
- No connection is not an ended session: the person stays where they are, as SI-5 says.
