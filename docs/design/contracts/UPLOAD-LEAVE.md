# UI contract: leaving "Check before saving" (UP-7) without saving (STORY-011)

Owner: design-manager. 31 Dec 2026. Web and Android, Standard and Calm.
Read at 0ee41834 (code read, no test or browser run). "Not tried" marks what a builder must confirm. Part A is built; part B is not.

## Decision
1. **Leaving still ends it at once and asks nothing.** Cancel and Back stay one and the same.
2. **Part A, v1, small, does not block the release:** the app says "The report was not saved." Today this is the only
   ending without a word: Skip, the app lock and a lost answer each say what happened.
3. **Part B, v1.1:** the same note gets "Undo", which brings the screen back as it was. On the web the browser's Back
   becomes Cancel.
4. No "Discard this report?" question. It breaks "undo instead of are you sure" (NAVIGATION rule 3), stops everyone who
   means Cancel, and a person who presses Back twice by habit closes the question too.

## Why the gain is small, and what the real harm is
- What can be lost is little: Standard has a type, a date, a lab and a doctor, mostly filled in by the app; Calm has a type,
  a date and the person. The file is still on the phone. Cost: choose the file again, wait for the reading, type again.
  Several photos cost more: they must be chosen and put in order again.
- Likely accident: on Android, Back to close the keyboard, pressed once too often.
- The real harm is silence. A 70-year-old lands on Home and may believe that the report is saved. Part A cures that.
  Part B only saves retyping.

## What happens today
| Way out of UP-7 | Android | Web |
|---|---|---|
| Cancel | ends at once, no word | ends at once, no word |
| Back | same as Cancel; an open sheet (type, person, date) closes first | no history entry of its own. Between Home, Reports and Trends the screen should stay while the address changes; to any other page the report is dropped with no word (read from `App.tsx`, not tried) |
| Escape | none | nothing on the page; closes an open sheet |
| Closing or reloading the tab | none | the browser's own question |

## Part A: say it (v1)
| Item | Rule |
|---|---|
| When | UP-7 is left by Cancel (both) or Back (Android), edited or not |
| Words | `upload.notSaved`: "The report was not saved." New key. `upload.droppedByLock` is not reused: "Add it again." is wrong for someone who meant Cancel |
| Id | `upload-not-saved` (web and Android) |
| Component | the existing `Snackbar`, without a button. Android: placed and lifted as `SkippedNote` |
| Time | Android 8 s, 15 s with TalkBack. Web 15 s, paused by hover or focus |
| Focus | web: "Add a report", as today. Android: as after Skip, TalkBack is not pulled to the button, so the note is not cut off |
| Spoken | once, politely |
| Goes early | when "Add a report" is opened or a file is dropped on the page, and when the host is left |
| Not shown | saving or no answer yet (`upload.droppedUnsure`, as today); Skip (its own note); leaving before UP-7 (sheet, pages, person, reading), where nobody was asked to save |

The web's Back stays as it is in part A.

## Part B: Undo (v1.1)

### B1. What counts as edited
- **Nothing has to.** Undo is offered each time the note of part A shows. The file, the reading and the order of the photos
  are lost even when no field was touched, and one rule is easier to learn and to test. This differs on purpose from the
  emergency card, where nothing is lost if nothing was typed.
- Suggestions are therefore never compared with what was typed.

### B2. What Undo brings back
| Item | Rule |
|---|---|
| Button | "Undo" (`common.undo`), id `upload-not-saved-undo` |
| Screen | UP-7 as it was left: person, type, date as typed (also a wrong or half date), lab, doctor, the answer to the name question, an error that was showing. Sheets are closed |
| Never | a save. A Save press that was waiting for the repeat check is forgotten |
| Repeat checks | a file check that failed or had not ended runs again when online. The same-content check is asked for the fields as they are now, not taken from the first opening |
| Focus | the title `upload-review-title`, page at its top, as when UP-7 first opens |
| Again | the person can leave and undo again |

### B3. What is kept, and for how long
- **In memory only.** No temporary file is needed: before UP-7 opens the phone has already put several photos together and
  deleted every copy. That deletion stays. Undo returns to UP-7, not to the page list.
- Kept in the state of the upload host, never in a module-level store as the emergency card does. Then leaving the host
  is enough to lose it.
- One report at a time. All of it is released when the note ends, "Add a report" is opened, a file is dropped, or the host
  is left (another page, app lock, sign-out, ended session).
- **`leave()` runs when the note ends, not when UP-7 closes.** It marks the job as left for good. After an Undo, a save with
  no answer would be given up although the screen says it may be saved.
- Android: `useUnsavedWork` holds while the note shows, so an invite link waits. Web: no leave-page question during the note.

### B4. Saving, lock, sign-out
| Moment | Rule |
|---|---|
| "Saving..." or no answer (`unsure`) | as today: `upload.droppedUnsure`, **no Undo**. "Not saved" could be untrue |
| A save that failed for certain (`upload.saveFailed`) | note and Undo; the error is there again after Undo |
| Lock or sign-out on UP-7 | as today: dropped; after a lock Home says `droppedByLock` or `droppedUnsure` |
| Lock while the note shows | the report is gone, no Undo and no second note after unlocking: it was already said |
| Sign-out or ended session while the note shows | everything is gone at once; nothing shows on the sign-in screen |

### B5. The browser's Back
- From UP-2 to UP-9 the flow has one history entry, as the value sheet has (`useValueSheet.ts`). The state holds a flag only.
- Back does what the screen's own way out does: Cancel (note and Undo on UP-7), or Done on UP-9. The person stays on the page
  where they started. With a sheet open, Back closes only the sheet.
- Cancel, Skip and Done remove the entry, so no later Back press is dead. Forward does not reopen the flow.
- Escape still does nothing on the page itself.

### B6. Size and layout
- Undo: at least 48 dp high in Standard, 64 in Calm. The note's text is body size of the look (18/28, Calm 22/32). The shared
  Snackbar has one size today, so it needs a Calm size.
- 320x640 at 200%: the words wrap and "Undo" goes under them, whole; no sideways scrolling.
- The note stands clear of the bottom bar and "Add a report". Checked in part A: the fixed distance (72 px) was too
  small at large text in both looks; it now follows the bar's height.
- Web: the note comes directly after "Add a report" in the DOM, so one Tab reaches Undo. It takes no focus itself.

## Acceptance
**A**
1. Cancel on UP-7, both looks, web and Android: the page returns at once and `upload-not-saved` shows. Android Back: the same.
2. Cancel while saving or after no answer: only the "may not be saved" note. Skip: only the skipped note.
3. The note goes after its time, and at once when "Add a report" is opened.

**B**
4. Change the date, lab and doctor, Cancel, Undo: all three are back, focus is on the title, nothing was sent.
5. The same after three photos (Android): after Undo, Save stores one report with three pages.
6. Untouched, Cancel, Undo: UP-7 is back and the "Suggested" marks still show.
7. Undo, then a save with no answer: the report is not given up while UP-7 is open.
8. Lock, sign-out or another page during the note: no Undo afterwards, and no copy of the file is left.
9. Web Back on UP-7: the starting page with the note. With a sheet open: only the sheet closes.
10. 320x640 at 200%, both looks: note and Undo whole, bottom bar free.

## Changes to older texts
- `docs/design/reviews/s5-a7-android-upload.md`, "Hardware Back equals Cancel and asks nothing": stays true. Add "and the app
  says that the report was not saved".
- `docs/team/OPEN_FOLLOWUPS.md`: replace "Consider 'Discard this report?'" by "Part A v1, part B v1.1, no question"; delete
  the row when B is built.
- The offline line "If you leave this screen, you will need to choose the file again." stays: it is true once the note ends.
