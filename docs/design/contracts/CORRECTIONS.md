# UI contract: correct a value, move a value or a report to Trash, and see what was changed (OD-037)

Owner: design-manager. Status: DRAFT. Reviewers: mobile-designer and web-designer (not the design-manager, who wrote it). Date: 23 Dec 2026.
Source: `docs/OWNER_DECISIONS.md` OD-036 and OD-037. Stories: `docs/stories-corrections` (not yet written when this was drafted; story ids are added when they arrive), STORY-081, 083, 084.
Same ids, words and order on web and Android, in Standard and Calm, unless a row says otherwise. Ids are `data-testid` (web) and `testID` (Android). Copy keys go in `changes.json` (new) and `trash.json`.
Reused, not redrawn: TR-3 (`S5-B7.md`), the values list of DF-3 (section 2), the picture of VR-2 (`CropPicture`, `ValueFrame`), VR-3's checks, `Sheet` and the web dialog, `RadioRow` / `RadioRows`, `Banner`, `Snackbar`, `StatusChip`, SC-1.
Words follow NAVIGATION: "value" (never "reading" or "result"), "report", "Trash". No medical wording and no advice anywhere.

## 0. Rules
1. **A reason, not "are you sure?".** Each change has one short step, "Why?". It says what will happen and asks for a reason; its button does it. No second question follows. This replaces the "Move to Trash?" dialog of DF-3 and the "no confirmation is asked" of STORY-081 AC1.
2. **Undo stays.** After the change a message offers "Undo" to people who may put it back. Undo asks for no reason: the history says "Undone". Both lines stay in the history.
3. **No reason is chosen in advance.** The person must pick one.
4. **Who** (PRD matrix, unchanged). Correct, move to Trash: Owner and Caregiver for any person, Member for their own person. Restore: Owner anything; Caregiver and Member only from reports they added. For a value, "added" means its report. Controls a person may not use are not drawn. Everyone in the family may read the history.
5. **Both looks.** The older rule "Calm has no edit control" stays for "Edit details" only.
6. **Not in Doctor Mode.**
7. **Privacy.** Reasons and old values are health data. They are never in Activity, logs, error texts, addresses (URLs) or notifications. Activity says only that a change was made.
8. **Nothing works offline** (NAVIGATION 11.2). Buttons that change something are off, with "Needs a connection" under them.

### Switches: each open point is one line
| Name | Values | Working value | Waits for |
|---|---|---|---|
| `VALUES_OF_DELETED_REPORT` | `stay` / `go` / `byReason` | `stay` (today's decision and database) | owner; see question 1 |
| `REASON_IN_VALUES_TO_CHECK` | `false` / `true` | `false` | owner; section 8 |

Both live in one file in `packages/core`. The words below that depend on them are picked by the switch, never written twice in a screen. `go` and `byReason` also need a database change; the screens do not.

## 1. Where it starts
| From | Id | Who sees it | Words |
|---|---|---|---|
| TR-3, each card, under its chips | `trend-change-<pointId>` | may change | Correct or delete |
| TR-3, same place | `trend-changes-<pointId>` | may not change, and the value was changed before | See changes |
| DF-3, each row of "Values in this report" | `report-value-change-<valueId>`, `report-value-changes-<valueId>` | as above | as above |
| DF-3, last control before the footer | `report-trash` | may change | Move report to Trash |
| DF-3, above `report-trash` | `report-changes` | everyone, when this report has a change | Changes to this report |

- All are outlined buttons, 48 dp or more (Calm 64), full width on a phone. In TR-3 with several cards each card has its own.
- "Correct or delete" and "See changes" open VC-1. They are two labels of one way in.
- Web names for screen readers add the test and date: "Correct or delete LDL cholesterol, 14 Jun 2026".
- In the "Show as list" table (TR-2) the same button is in the last column.
- A value still waiting ("To check") keeps its own way in, "Values to check". It has no "Correct or delete".
- `report-trash` is the outlined error style (icon `delete` and words), at least 24 dp below the control before it.

DF-3's list of values is specified in `S5-B10.md` section 1 (branch `feat/s5-b10-report-page`, v1.1). OD-037 needs these parts of it in v1: `report-values-title`, `report-values` and its rows, loading and error. The page view (DF-4), "See on report" and "Edit details" are not needed here.

## 2. VC-1 One value (level 3; full screen on Android, a page on the web)
One question per screen: is this value right? Android screen name `valueDetails`, a secure screen. Web address: `/values/<valueId>`, with no name or test in it.

| Order | Element | Id | Words and notes |
|---|---|---|---|
| 1 | Back | `value-back` | Back. Returns to the chart point or the report row, with focus on the button that was pressed |
| 2 | Title | `value-title` | the test, "LDL cholesterol" |
| 3 | Report line | `value-report` | Lab report, 14 Jun 2026, Asha |
| 4 | Picture of the row | `value-crop` | as VR-2, with "Bigger" and "Smaller". Never narrower or lower than VR-2's |
| 5 | What the app has | `value-read` | value and unit (large), status, report range, chips. As VR-2's block |
| 6 | Correct | `value-correct` | Correct this value (the one filled button) |
| 7 | Trash | `value-trash` | Move value to Trash (outlined, error style, 24 dp below) |
| 8 | History | `value-changes-title`, `value-changes` | Changes to this value; section 6 |
| 9 | Footer | `disclaimer-footer` | |

- No button is pinned. The screen opens at its top, so the picture comes before the buttons.
- For people who may not change it, 6 and 7 are not drawn.
- **No picture because the report is in Trash or gone:** `value-no-picture`, "The report was deleted, so there is no picture to compare." Correcting and moving to Trash still work.
- **Picture failed:** as VR-2 ("We could not show the picture", "Try again", "Check against your paper").
- **Value in Trash:** `value-in-trash`, "This value is in Trash. Deleted permanently in 22 days." with "Restore" (or who can) in place of 6 and 7.

## 3. VC-2 Correct this value (two short steps)
**Step 1, `correct-value`.** Android screen `correctValue`; web a dialog below 1280, and from 1280 the right half beside the whole page, as VR-2.

| Order | Id | Words and notes |
|---|---|---|
| 1 | `correct-title` | Correct this value |
| 2 | `correct-crop` | the same picture of the row, so the person types while looking at the paper. Not drawn when there is none |
| 3 | `correct-now` | The app has: 142 mg/dL |
| 4 | `correct-field`, label "Value on the paper" | number keyboard; starts with the present value |
| 5 | `correct-field-error` | Enter a number / This is the same value. Change it, or press Cancel. |
| 6 | `correct-unit`, label "Unit" | only units this test allows, as VR-3 |
| 7 | `correct-next` | Next (filled) |
| 8 | `correct-cancel` | Cancel |

- Android does not open the keyboard by itself: it would cover the picture. The web puts focus on the title.
- With the keyboard open at 320x640 the field being typed in and its label stay in view.
- The report range is shown on VC-1 and cannot be changed (same limit as VR-3).

**Step 2** is the reason step (section 4), titled "Why are you correcting it?", with "From 142 mg/dL to 124 mg/dL" and the button "Save". "Back" returns to step 1 with the typed value kept.

**After Save:** VC-1 shows the new value and the new history line. Message `changes-done`: "Value corrected. Undo". The value is now checked by a person: "Unverified" goes, "Corrected" comes (section 7). High or Low is worked out again from the same report range.
**Undo** puts back the earlier value, unit and "Unverified". If the database cannot put back "Unverified", no Undo is drawn and the message is "Value corrected." (backend to answer, question 4).

## 4. The reason step (`reason`, one component for all three changes)
Android: a sheet, full height at large text. Web: a dialog, 38rem at most. Order:

| Order | Id | Words and notes |
|---|---|---|
| 1 | `reason-title` | see below |
| 2 | `reason-what` | what is changed: "LDL cholesterol, 142 mg/dL, 14 Jun 2026, Asha" / "Lab report, 14 Jun 2026, Asha" |
| 3 | `reason-effect` | what goes, what stays, how to get it back (section 5). For a correction: "From 142 mg/dL to 124 mg/dL" |
| 4 | `reason-option-<code>` | radio rows, 56 dp (Calm 72), one group named by the title |
| 5 | `reason-text`, label "Say why, in a few words" | only after "Something else"; one to three lines, at most 200 characters; `reason-text-note`: "Your family can read this reason. Do not type anything you do not want them to see." (compliance wording, `docs/compliance-corrections` 23 Dec 2026) |
| 6 | `reason-error` | Choose a reason. / Write a few words. |
| 7 | `reason-save` | Save / Move to Trash (error style for Trash) |
| 8 | `reason-cancel` | Cancel (Back in VC-2). Nothing is changed |

The button is always on (except offline and while saving). Pressed without a reason, it shows `reason-error` directly above the choices and moves focus there. A greyed button would not say what is missing.

| Change | Title | Choices, in this order (`code`) |
|---|---|---|
| Correct a value | Why are you correcting it? | The app read it wrong (`read_wrong`) · It was typed wrong before (`typed_wrong`) · The lab sent a corrected report (`lab_corrected`) · Something else (`other`) |
| Value to Trash | Why are you removing this value? | The app read it wrong (`read_wrong`) · It is not a test result (`not_result`) · It is here twice (`twice`) · It belongs to someone else (`other_person`) · Something else (`other`) |
| Report to Trash | Why are you removing this report? | It was added twice (`twice`) · It belongs to someone else (`other_person`) · It is hard to read (`unclear`) · It was added by mistake (`mistake`) · Something else (`other`) |

The code is stored, not the sentence, so the words can be translated later. Only "Something else" stores typed text.

## 5. What goes, what stays, how it comes back (`reason-effect`)
Two or three short lines, each its own line. Line 3 depends on who is asking.

| | Value | Report |
|---|---|---|
| Goes | It leaves the charts and lists now. | The report leaves the list now. |
| Stays | The report and its other values stay. | `stay`: "Its values stay on the charts, marked Source deleted. Values still to be checked go with it." `go`: "Its values leave the charts too." `byReason`: the line of `stay` or `go`, changed when a reason is picked and announced politely |
| Back, may restore | You can bring it back from Trash for 30 days. | You can bring it back from Trash for 30 days. |
| Back, may not | Only Ravi or the owner can bring it back, for 30 days. | the same |

Last line, all three changes (`reason-kept`): "The old value and your reason are kept in the history." (report: "Your reason is kept in the history."). When "It belongs to someone else" is picked it adds: "To remove it from the history too, ask the app administrator." Both are compliance's points.

No values in the report: the "Stays" line is not drawn. Adder's account gone: "Only the owner can bring it back, for 30 days."

**Afterwards** the person returns to where they came from: the chart (the point is gone), the report, or the Reports list. Focus goes to the title. Message `changes-done`:
- may restore: "Moved to Trash. Undo". Undo is a restore.
- may not: "Moved to Trash."

Undo shows for 8 s (15 s with TalkBack), on the web 15 s and paused on hover and focus. Undo failed: `changes-undo-failed`, "We could not undo. You can restore it from Trash."; after a correction: "We could not undo. The corrected value is kept."

## 6. The history
**One line (`change-<changeId>`), the same everywhere:**
1. "Ravi corrected this value" / "moved this value to Trash" / "restored this value" / "undid the change" (reports: "this report"). The person themselves reads "You corrected this value". An account that is gone: "A former member".
2. "23 Dec 2026, 4:15 pm"
3. "From 142 mg/dL to 124 mg/dL" (corrections and their undo). Removed: "It was 142 mg/dL".
4. "Reason: The app read it wrong". For "Something else": "Reason: " and the typed words. Undo and restore have no reason line.

Newest first. The last line of a value's history is always where it began: `change-start`, "Read from the report: 142 mg/dL" or "Typed in by Asha: 142 mg/dL". No line can be changed or removed on any screen.

**Where a family member finds it later:**
| Looking for | Path | Shows |
|---|---|---|
| one value | chart point or report row, "Correct or delete" / "See changes" | `value-changes` on VC-1; only `change-start` when nothing changed |
| something removed in the last 30 days | Trash | the row, its reason and "Restore" |
| everything about one report, also values removed long ago | the report, "Changes to this report" | HC-1 for that report |
| everything about one person, also when the report is gone | Standard: More, Activity, button `activity-changes` "Changes to values and reports" | HC-1 for the chosen person |

**HC-1 Changes** (`changes`, title "Changes"). The person button on top when opened from Activity; the report line when opened from a report. Each entry first names the thing ("LDL cholesterol, 14 Jun 2026"), then the lines above. 20 at a time, "Show older changes" (`changes-older`). An entry whose value still exists opens VC-1; others are plain text. Ends with the disclaimer footer.
In Calm, HC-1 is reached from the report. The list for a whole person is in Standard only, like Activity.
Activity gets its rows from the same events, without values or reasons: "Ravi corrected a value in a lab report of Asha", "Ravi moved a value of a lab report of Asha to Trash". They open the report while it exists. Activity still ends after 12 months; the history does not (question 3).
An entry the administrator removed leaves no trace on screen.

## 7. How a changed value looks
| Place | Corrected | In Trash |
|---|---|---|
| Chart | an ordinary checked point: solid, its normal shape, no extra mark | not drawn; the line joins the points on either side |
| TR-3, table, DF-3, VC-1 | chip `<place>-corrected-<valueId>`: icon `edit` and "Corrected", in the neutral style of "Unverified" | not listed |
| Screen reader sentence of a point | adds ", corrected" at the end | none |
| Home summary, Calm cards | the value only, no chip | the newest value that is left |

The chart has no mark because a corrected value was checked by a person, which is what "solid" already means. A sixth mark would make the key harder to read. The key row does not change.
After Undo of the only correction the chip goes.

## 8. "Values to check"
- `REASON_IN_VALUES_TO_CHECK = false`: VR-2, VR-3 and VR-4 stay as built. A change made there appears in the history as "Asha changed it while checking", with both values and no reason line.
- `true`: after VR-3 "Save" the reason step opens with the choices of "Correct a value". "Not a test result" opens no step: the button is the reason, stored as `not_result`. "Yes, it matches" and VR-4 "Save value" change nothing the app read, so they never ask.

## 9. SC-1 Trash: does the existing design still fit?
Yes, the screen, its place and its states stay (`mobile/secondary-screens.md` "SC-1 Trash: full spec", `web/slice5-6-addendum.md` "S6-B5"). Five changes:

1. **Values are listed too**, in the same list, newest first. Row title "LDL cholesterol, 142 mg/dL"; second line "from Lab report, 14 Jun 2026"; the rest as a report row. Ids `trash-row-<kind>-<id>`, `trash-restore-<kind>-<id>` with kind `value` or `report`.
2. **The reason is on every row**, under "Deleted by Ravi on 18 Dec 2026": "Reason: It was added twice". Older rows without one have no such line.
3. **Intro.** "Reports and values you move to Trash stay here for 30 days. Then they are deleted permanently." With `stay` add: "Values of a deleted report stay on the charts, marked Source deleted." With `go`: "Values of a deleted report leave the charts and come back when you restore it." Empty line: "Reports and values you move to Trash wait here for 30 days."
4. **Restore has no Undo.** The message is "Restored." To take it out again the person moves it to Trash again, with a reason. This also removes the open point about keeping the first deletion date, which the database does not do.
5. **Too late:** `trash-expired`, "This can't be restored any more. It is being deleted." (the server's `restore_expired`).

A value in Trash whose report is in Trash too: with `stay` it can be restored and shows "Source deleted"; with `go` the row says "Restore its report first." and has no button.
Restoring a report does not bring back a value that was moved to Trash on its own.
"Open Trash" in the repeat warning of an upload arrives with this screen, as planned.

## 10. Layouts and sizes
| | Android, web 360 | Web 768 | Web 1280 |
|---|---|---|---|
| VC-1 | one column, order of section 2 | one column, 38rem | left the whole page with the row framed, right the block, buttons and history (VR-2's layout) |
| VC-2 step 1 | one column, nothing pinned | dialog 38rem | right half, page stays visible |
| Reason step | sheet / full-width dialog | dialog 38rem | dialog 28rem over the right half; from the chart or a report centred |
| HC-1, Trash | list | table | table, 56rem |

Standard: body 18, value 36, buttons 56. Calm: body 22, value 44, buttons 64, one column at every width. At 200% text and at 320x640: everything wraps, nothing is cut, every step scrolls as one, and no button is pinned. In a sheet the title and "Cancel" are reachable by scrolling and by Back.

## 11. States
| State | VC-1 | VC-2 and reason step | HC-1 and Trash |
|---|---|---|---|
| Loading | "Loading value..." (`value-loading`); Back works | "Saving..." on the button; Cancel and Back are off while it saves; a second press does nothing | "Loading changes..." / as SC-1 |
| Empty | only `change-start` | not applicable | "Nothing has been changed." / as SC-1 |
| Error | `common.loadFailed`, "Try again" | `reason-failed`: "We could not save. Nothing was changed. Try again." What was picked and typed stays. Only when the server refused or a read-back shows no change | as VC-1 |
| No answer | | the app reads the value again and shows what is there. If that fails too: `reason-unsure`, "This change may not be saved. Check your internet, then look at the value again." (rules of `LOST-ANSWERS.md` section 0) | |
| Changed meanwhile | | `reason-conflict`: "Someone else changed this value. Look at it again before you change it." Button "Look again" opens VC-1 with the new value. Nothing is overwritten | a row someone else restored leaves the list |
| Gone | "This value is not here any more." and Back | the same | |
| Too many | | `changes.limit` (new; the pattern of `reports.openLimit`): "You have made many changes in the last hour. Try again later." | the same |
| Offline | what is on screen stays; buttons off, "Needs a connection" | the same; typed text is kept | "Needs a connection", "Try again" |
| Locked (Android) | lock first; blank in recents | the typed text is dropped | as VC-1 |
| No permission | read only | not reachable; role changed meanwhile: "You can't change this person's records" | rows readable; Restore per matrix |

## 12. Reading order, focus, contrast
- Reading and Tab order is the order of the tables above. The picture's text alternative is VR-2's.
- Opening: focus on the title. Step 2: focus on `reason-title`; the options are one radio group (web: arrow keys; Android: "selected" is spoken). `reason-text` appears right after its option and takes focus.
- Closing without a change: focus returns to the button that opened it. Escape and Android Back equal "Cancel" or "Back".
- `changes-done`, errors and `reason-effect` when it changes are announced once.
- Error style never stands alone: icon and words always. Existing tokens only; no new colour.
- A history line is one stop in TalkBack: "Ravi corrected this value, 23 December 2026, from 142 to 124 milligrams per decilitre, reason: the app read it wrong".

## 13. Walk-through (first try, alone)
**Asha, 70, Calm, sees 412 where she expects 142:** Trends, the test, taps the point. The details show "Correct or delete". She presses it and sees her paper's row above "412". "Correct this value" is the filled button. She types 142, "Next", picks "The app read it wrong", "Save". She reads "Value corrected." The chart shows 142. Every step has one question and one filled button; Back always goes one step.
**Riskiest step:** a small point on the chart. "Show as a list" gives the same button in a row.
**Ravi, a year later:** the point says "Corrected". "Correct or delete" shows who, when, from what to what, and why.

## 14. Questions (working answer in bold; the build follows it)
1. **Owner, open: do the values of a deleted report stay?** One thing the owner should know before answering: with "stay", a report deleted because "It belongs to someone else" leaves that other person's values on Asha's charts, and one deleted because "It was added twice" can leave each value twice. So plain "stay" is wrong in exactly the two most likely cases. **Recommendation: `byReason`:** the values go for those two reasons and stay for the others. Until the answer: `stay`.
2. **Owner, open: a reason in "Values to check"?** **Recommendation: no.** The person is asked to compare each value anyway, and the value is not in a chart yet. The history still shows both numbers.
3. **How long the history is kept.** Compliance's draft (`DATA_INVENTORY.md` row 31, `docs/compliance-corrections`): as long as the person's profile, also after the report or value is gone; in "Download my data" and the family copy; the administrator can remove one entry on request. This contract follows it. That everyone who can see the person can read the history is proposed there and here; an ADR confirms it. If question 1 ends in `byReason` or `go`, compliance must change text row 34 ("Results already read from it stay in the charts") before it is published.
4. **Backend:** can Undo of a correction put back "Unverified" (`auto_accepted`)? Can a change be refused when the value was changed since it was opened?
5. **Team lead: a value read as the wrong test** (HDL taken for LDL). Only value and unit can be corrected here, as in VR-3; the wrong one can only go to Trash, and the right one cannot be typed in. **Recommendation:** add VR-4's test list to VC-2 step 1; not assumed.
6. **Team lead: a wrong report date** moves every point of the report to the wrong place. That is "Edit details" (DF-5, v1.1). OD-037 does not name it. **Recommendation:** bring it into v1 with the same reason step; not assumed.
7. **Team lead: restoring and Undo ask for no reason.** The owner said "any change". **Working answer: no reason,** because they only put back what was there and are logged with name and time.
