# UI contract: correct a value (v1); move to Trash and see what was changed (v1.1) (OD-037, OD-039)

Owner: design-manager. Status: v1 cut for OD-039 (23 Dec 2026), on top of the text the team lead accepted (9b347f48). **v1 is correcting a value. Deleting, Trash and the Changes screen are v1.1:** every section, row or line marked **v1.1** is not built, not drawn and not worded in v1. It stays here so that nothing is redrawn.
Source: `docs/OWNER_DECISIONS.md` OD-036 to OD-039. Stories (`docs/stories-corrections` e4d3ddf7): v1 is STORY-113 (v1 part), 114 (correct) and 087 AC10 (the download); v1.1 is 115 (delete one value), 116 (look it up) and 081 (report to Trash). Database: ADR-012.
Same ids, words and order on web and Android, in Standard and Calm, unless a row says otherwise. Ids are `data-testid` (web) and `testID` (Android). Copy keys go in `changes.json` (new); v1.1 adds `trash.json`.
Reused, not redrawn: TR-3 (`S5-B7.md`), the values list of DF-3 (section 2), the picture of VR-2 (`CropPicture`, `ValueFrame`), VR-3's checks, `Sheet` and the web dialog, `RadioRow` / `RadioRows`, `Banner`, `Snackbar`, `StatusChip`, SC-1.
Words follow NAVIGATION: "value" (never "reading" or "result"), "report", "Trash", "Changes" (never "history"), "Restore" (never "put back" on a button). No medical wording and no advice anywhere. This text says "history" for the stored record only.

**Not to be built from this contract:** everything marked v1.1, and sections 15 and 16 (owner).

**What v1.1 adds, and where it goes**

| Place | v1 | v1.1 |
|---|---|---|
| Entry button (section 1) | "Correct" | "Correct or delete"; "See changes" for people who may not change |
| VC-1 row 7 | the line `value-remove-ask` | `value-trash` takes its place; the line goes |
| VC-1 row 8 | nothing | "Changes to this value" |
| DF-3 | no button of this contract at the foot; the line `report-remove-ask` | `report-changes`, then `report-trash` (takes the place of the line), above the footer |
| More and Calm Settings | no new row | "Changes" above "Trash" |
| `reason-kept` (section 5) | "The old value and your reason are kept." | the line that names Changes |

**New v1 keys** (`changes.json`): `changes.correct` "Correct"; `changes.correctLabel` "Correct {{test}}, {{value}}, {{date}}"; `changes.keptNote` "The old value and your reason are kept."; `changes.removeAsk` "If this value does not belong here, ask the person who runs this app to remove it."; `changes.removeAskNamed` "If this value does not belong here, ask {{name}}, who runs this app, to remove it."; `changes.reportRemoveAsk` "If this report does not belong here, ask the person who runs this app to remove it."; `changes.reportRemoveAskNamed` "If this report does not belong here, ask {{name}}, who runs this app, to remove it." The keys of v1.1 words are not added in v1.

## 0. Rules
1. **A reason, not "are you sure?".** A correction has one short step, "Why?". It says what changes and asks for a reason; its button does it. No second question follows. (v1.1: moving to Trash works the same way.)
2. **A correction has no Undo:** the person corrects again, with a reason. (v1.1: after a value or a report is moved to Trash, "Undo" is offered to people who may restore it. Undo is a restore: no reason, and it is recorded as one.)
3. **No reason is chosen in advance.** The person must pick one.
4. **Who** (PRD matrix, unchanged). Correct: Owner and Caregiver for any person, Member for their own person; Viewer never. Controls a person may not use are not drawn. (v1.1: move to Trash as Correct. Restore, for reports and values alike: Owner anything; Caregiver and Member only when they added the report; not known who added it: Owner only; Viewer never. Everyone who can see the person can read the changes.)
5. **Both looks.** The older rule "Calm has no edit control" stays for "Edit details" only.
6. **Not in Doctor Mode.**
7. **Privacy.** Reasons and old values are health data. They are never in Activity, logs, error texts, addresses (URLs), browser storage or notifications. Activity says only that a change was made. In v1 no screen shows them; they are in "Download my data" (STORY-087 AC10).
8. **Nothing works offline** (NAVIGATION 11.2). Buttons that change something are off, with "Needs a connection" under them.
9. **Decided by the owner (OD-038, OD-039).** The values of a report that is gone stay on the charts, marked "Source deleted" (in v1 only the app administrator can remove a report). A change inside "Values to check" asks for no reason.

## 1. Where it starts
| From | Id | Who sees it | Words |
|---|---|---|---|
| TR-3, each card, under its chips | `trend-change-<pointId>` | may change | Correct |
| v1.1: TR-3, same place | `trend-changes-<pointId>` | may not change, and the value was changed before | See changes |
| TR-2 "Show as list", each row | `trend-row-change-<pointId>` (v1.1: `trend-row-changes-<pointId>`) | as above | as above |
| DF-3, each row of "Values in this report" | `report-value-change-<valueId>` (v1.1: `report-value-changes-<valueId>`) | as above | as above |
| TR-3, each card; TR-2 "Show as list", each row; DF-3, each value row | `trend-see-<pointId>`, `trend-row-see-<pointId>`, `report-value-see-<valueId>` | everyone who can see the person, while the report exists and is not in Trash | See on report |
| DF-3, foot of the page, above the footer | `report-remove-ask` | may change | a line, not a button (below) |
| v1.1: DF-3, above `report-trash` | `report-changes` | everyone, when this report or a value of it was changed | Changes to this report |
| v1.1: DF-3, last control before the footer | `report-trash` | may change | Move report to Trash |

- All are outlined buttons, 48 dp or more (Calm 64), full width on a phone. In TR-3 with several cards each card has its own.
- "Correct" opens VC-1. (v1.1: it reads "Correct or delete", and "See changes" is the second label of the same way in; a row never has both.)
- **Spoken name, both platforms:** "Correct LDL cholesterol, 142 mg/dL, 14 Jun 2026". In a chart with several persons the person is added. (v1.1: "Correct or delete LDL cholesterol, ..." and "See changes to LDL cholesterol, ...".)
- **"Show as list"** is the way for anyone who can't hit a small point. Below 768 and at 200% text each row stacks: date, value and status, chips, then the button at full width. From 768 the button is in the last column.
- **"See on report"** is in v1 for every role (team lead, 23 Dec 2026, CD-Q10): people can only notice a wrong value when they can compare it with the paper. Its look, words and ways in are those of `S5-B7.md` and `S5-B10.md` section 4; its spoken name adds the date, because in "Show as list" every row has the same test: "See on report: LDL cholesterol, 14 Jun 2026"; it is the main button of TR-3 and stands above "Correct". It opens DF-4. With the report gone (v1.1: or in Trash) it is not drawn, and "Source deleted" says why.
- A value still waiting ("To check") keeps its own way in, "Values to check". It has no "Correct".
- **`report-remove-ask`** (v1): "If this report does not belong here, ask {{name}}, who runs this app, to remove it." (no name in the build: "If this report does not belong here, ask the person who runs this app to remove it."). Plain body text with the `info` icon (the icon has no label); not a button, not error style. It is drawn also when no value was read from the report, and not while the report loads, failed to load or is not available. v1.1: `report-trash` takes its place.
- v1.1: `report-trash` is the outlined error style (icon `delete` and words), at least 24 dp below the control before it.

**`S5-B10.md` (branch `feat/s5-b10-report-page`, planned for v1.1).** OD-037 needs these parts in v1: `report-values-title`, `report-values` with its rows, loading and error, the page view DF-4 and "See on report" (STORY-114 AC2, CD-Q10). DF-5 is not needed. Where the two differ this contract wins: values can be corrected in Calm too (v1.1: and deleted); in the table the last column holds "Correct" under "See on report"; the "Corrected" chip stands where "Unverified" does. On a card the order is chips, "See on report", "Correct".

## 2. VC-1 One value (a full-height sheet)
One question: is this value right?

**Level.** VC-1 and its steps (sections 3 and 4) are one sheet whose content changes: value, then correct, then why. A sheet is not a level (NAVIGATION rule 1), so every way in stays within three levels in Calm:

| From | Levels under the sheet |
|---|---|
| Chart point | Trends 1, chart 2 (3 through "More tests"). The sheet takes the place of TR-3; the two are never on top of each other |
| "Show as list" | the same |
| Report row | Reports 1, report 2 |
| v1.1: An entry in Changes | Settings 2, Changes 3 (Calm) |

- "Open full page" lays the page view over the sheet at full screen, with "Back" to the sheet. It is not a level either.
- **"See on report" from a chart** (TR-3 or "Show as list") does the same: the page view lies over the chart as a full-screen sheet, and "Back" returns to the point or row. So Trends, "More tests", chart stays at three levels in Calm. From a report (DF-3) DF-4 is a screen at level 3, as before. Same content and ids both ways.
- Android Back, Escape and `value-back` go one step back inside the sheet, then close it. The sheet is not closed by dragging: that would fight with moving the picture. The web's browser Back closes the sheet; nothing is saved.
- Web: a dialog with focus kept inside; full window below 768. No address of its own. Android: it opens only over screens that are already secure; v1.1 adds the secure screens `changes` and `trash`.

| Order | Element | Id | Words and notes |
|---|---|---|---|
| 1 | Back | `value-back` | Back. Closes; focus returns to the button that was pressed (from TR-3: to the point; when the point is no longer in this chart, because the test was changed (v1.1: or the value deleted): to the chart title) |
| 2 | Title | `value-title` | the test, "LDL cholesterol" |
| 3 | Report line | `value-report` | Lab report, 14 Jun 2026. For Asha |
| 4 | Picture of the row | `value-crop` | as VR-2, with "Bigger", "Smaller" and "Open full page". Never narrower or lower than VR-2's |
| 5 | What the app has | `value-read` | value and unit (large), status, report range, chips. As VR-2's block |
| 6 | Correct | `value-correct` | Correct this value (the one filled button) |
| 7 | Not to be here | `value-remove-ask` | "If this value does not belong here, ask {{name}}, who runs this app, to remove it." (no name in the build: "If this value does not belong here, ask the person who runs this app to remove it."). Plain body text with the `info` icon, 24 dp below; not a button, not error style, no warning colour. v1.1: `value-trash`, Move value to Trash (outlined, error style), takes this place |
| 8 | v1.1: Changes | `value-changes-title`, `value-changes` | Changes to this value; section 6. Not drawn when nothing was changed |
| 9 | Footer | `disclaimer-footer` | |

- No button is pinned. The sheet opens at its top, so the picture comes before the buttons.
- VC-1 is reached in v1 only by people who may change. If the role goes while it is open, 6 and 7 are not drawn.
- **Why the line is there.** A thing that is not a test result, or another person's result, can be corrected but not removed in v1 (OD-039). The line names the one way out: the app administrator removes it on request (STORY-109 contact, the name in `{{name}}`; the email is in Settings, "Your privacy"). It is one sentence, the same for every value.
- **No picture because the report is in Trash or gone:** `value-no-picture`, "The report was deleted, so there is no picture to compare." Correcting still works (STORY-114 AC11). (v1.1: so does moving to Trash, STORY-115 AC12.)
- **Picture failed:** as VR-2 ("We could not show the picture", "Try again", "Check against your paper").
- v1.1, **Value in Trash:** `value-in-trash`, "This value is in Trash. You can restore it until 22 Jan 2027." with "Restore" in place of 6 and 7. For others the line of section 9 item 1.

## 3. VC-2 Correct this value
**Step 1, `correct-value`.** Takes the place of VC-1's content in the same sheet. Web from 1280: the right half; the whole page stays on the left, as VR-2.

| Order | Id | Words and notes |
|---|---|---|
| 1 | `correct-title` | Correct this value |
| 2 | `correct-about` | LDL cholesterol. Lab report, 14 Jun 2026. For Asha |
| 3 | `correct-crop` | the same picture of the row, so the person types while looking at the paper. Not drawn when there is none |
| 4 | `correct-now` | The app has: 142 mg/dL. Next line: Report range 0 to 130 mg/dL / No range on report |
| 5 | `correct-field`, label "Value on the paper" | number keyboard; starts with the present value |
| 6 | `correct-field-error` | Enter a number / Nothing was changed. Change something, or press Cancel. |
| 7 | `correct-unit`, label "Unit" | only units this test allows, as VR-3 |
| 8 | `correct-test`, label "Test" | the present test; opens VR-4's list of tests in place, as a step of the sheet. Changing it checks the unit again |
| 9 | `correct-range-note` | The report range can't be changed here. |
| 10 | `correct-next` | Next (filled) |
| 11 | `correct-cancel` | Cancel (back to VC-1) |

- Android does not open the keyboard by itself: it would cover the picture. The web puts focus on the title.
- With the keyboard open at 320x640 the field being typed in and its label stay in view.

**Step 2** is the reason step (section 4), titled "Why are you correcting it?", with "From 142 mg/dL to 124 mg/dL", the line `reason-kept` (section 5) and the button "Save". "Back" returns to step 1 with everything typed kept; the reason is kept too.

**After Save** the sheet shows VC-1 with the new value and the chip "Corrected" (section 7). Message `changes-done`: "Value corrected." It has no button. "Unverified" goes, "Corrected" comes.
**What v1 shows about a correction: the chip, and no more.** Not who, not when, not the old number and not the reason: those are looking a change up (STORY-116, v1.1). They are recorded (STORY-113) and are in "Download my data". VC-1 has no line for them, so nothing extra is read or can fail. v1.1 shows them in row 8.

**Status after a correction** (clinical ruling, 23 Dec 2026). The same rule holds for a number changed inside "Values to check" (VR-3).

| What the person did | Old High or Low mark | Range | Status shown |
|---|---|---|---|
| Changed the number (also together with unit or test) | dropped | stays | worked out from the number as printed against the range as printed, in the printed unit; no range: "No range on report" |
| Changed only the unit or only the test | stays | stays | the same as before |
| "Yes, it matches" | stays | stays | the same as before |
| Nothing; mark and range disagree | stays | stays | the printed letter wins, as today |

- The status and the range never use a converted number, also when the chart shows another unit. "Report range" always has the unit printed on the report (the corrected one, when the unit was corrected).
- Writing the same number in another way (142 and 142.0) is not a change of the number.
- The dropped mark is kept in the record and in the download (v1.1: shown under Changes). Correcting back to the old number does not bring it back.
- **With the owner:** a printed letter without a range, after the number was corrected. Built now: no High or Low, "No range on report".

Test cases (made-up values): 412 marked High, range up to 200, corrected to 142: "In range"; the same corrected to 242: "High", from the range. 412 marked High, no range, corrected to 142: "No range on report". 3.7 mg/dL, range up to 4.1, only the unit corrected to mmol/L: "In range" before and after. 142 marked High, range up to 200, "Yes, it matches": still "High".

**A result with a sign ("< 5"; OD-037; design-manager, 23 Dec 2026).** It is corrected like any value. Web and Android, Standard and Calm. "Change this value" and the unreadable row in Values to check have the same control and words (ids `review-change-sign`, `unreadable-sign` and their choices; design-manager, 23 Dec 2026).
1. `correct-sign`, label "Sign before the number", stands after `correct-field` and its error and before `correct-unit`. It is the same control as Unit on each platform (web `select`, Android choice rows). The number keyboard stays.
2. Choices, ids `correct-sign-none`, `-lt`, `-lte`, `-gt`, `-gte`, in this order: "No sign", "Less than (<)", "Less than or equal to (≤)", "More than (>)", "More than or equal to (≥)". A plain value starts on "No sign". "Or equal" is offered only when the stored value has it ("<=" and "≤" are one choice), and stays offered while the sheet is open. Android speaks a choice without the bracket.
3. `correct-field` holds the number only. A sign typed or pasted there: `correct-field-error` "Enter only the number. Choose the sign below." The sign is not moved by the app.
4. Shown as printed. A changed value is written without a space ("<5"); an untouched sign keeps its printed form; sign and number never break over two lines. A screen reader hears "under 5" and so on (SIGNED-VALUES section 6), also in "from ... to ...", in what, conflict and earlier, and in the name of "Correct".
5. "< 5" and "<5" are the same: "Nothing was changed". Another sign is a change of the number (STORY-014), so the old High or Low mark is dropped. The status comes from the printed rule, "Can't tell if High or Low" included. A signed value is never drawn or computed with.
6. In VC-1 a signed value has "Not on the chart" under it (`value-nochart`). After closing, focus goes to the list row, or to the chart title when the point is gone.

## 4. The reason step (`reason`; one component, v1 uses it for a correction)
From VC-1 it is the next step of the same sheet. (v1.1: from a report it is a sheet of its own; Android full height at large text, web a dialog.)

| Order | Id | Words and notes |
|---|---|---|
| 1 | `reason-title` | see below |
| 2 | `reason-what` | value: "LDL cholesterol, 142 mg/dL. Lab report, 14 Jun 2026. For Asha". Report: "Lab report, 14 Jun 2026. For Asha", then "City Lab. 3 pages. 12 values", then "Added by Ravi on 20 Jun 2026, 4:15 pm" (the time tells two copies of one day apart). A part that is not known is left out |
| 3 | `reason-effect` | for a correction: from what to what, then `reason-kept`. (v1.1, Trash: what goes, what stays, how to get it back, section 5) |
| 4 | `reason-error` | Choose a reason. |
| 5 | `reason-option-<code>` | radio rows, 56 dp (Calm 72), one group named by the title |
| 6 | `reason-text`, label "Say why, in a few words" | only after "Something else"; one to three lines, 3 to 200 characters (one constant, inside ADR-012's 3 to 500) |
| 7 | `reason-text-note` | The person this is about and the family owner can read this reason. Do not type anything you do not want them to see. (compliance wording, 9d1bc27a) |
| 8 | `reason-text-error` | Write a few words. (under 3 characters) / "Too long. Take out 12 characters." Typing is never cut off |
| 9 | v1.1: `reason-values-warning` | reports only; section 5 |
| 10 | `reason-save` | Save (v1.1: Move to Trash, error style) |
| 11 | `reason-cancel` | Cancel (Back in VC-2). Nothing is changed |

From 180 characters `reason-text-note` is followed by "20 characters left" (`reason-text-left`), announced politely at 20 and at 0.
The button is always on (except offline and while saving). Pressed without a reason, it shows the error of the missing part and moves focus to it. A greyed button would not say what is missing.

| Change | Title | Choices, in this order (`code`, as in ADR-012) |
|---|---|---|
| Correct a value | Why are you correcting it? | The app read it wrong (`read_wrong`) · It was typed wrong before (`typed_wrong`) · The lab sent a corrected report (`lab_corrected`) · Something else (`other`) |
| v1.1: Value to Trash | Why are you removing this value? | The app read it wrong (`read_wrong`) · It is not a test result (`not_result`) · It is here twice (`twice`) · It belongs to someone else (`other_person`) · Something else (`other`) |
| v1.1: Report to Trash | Why are you removing this report? | It was added twice (`twice`) · It belongs to someone else (`other_person`) · It is hard to read (`unclear`) · It was added by mistake (`mistake`) · Something else (`other`) |

The code is stored, not the sentence, so the words can be translated later. The apps send text only with `other`.

## 5. `reason-kept` (v1), and what goes, what stays, how it comes back (v1.1)
**v1:** under "From what to what" one line, `reason-kept`: "The old value and your reason are kept." It names no screen, because v1 has none. `reason-text-note` (section 4) names who can read the reason in v1, through "Download my data": the person it is about and the family owner.

**Everything below in this section is v1.1.**
Short lines, each on its own, in this order. The "Back" row depends on who is asking.

| | Value | Report |
|---|---|---|
| Goes | It leaves the charts and lists now. | The report leaves the list now. |
| Stays | The report and its other values stay. When its report is in Trash or gone ("Source deleted"): "Its other values stay on the charts.", and nothing when there are none | "Its values stay on the charts, marked Source deleted." and "To take a value off the charts, delete it as well." with the text button `reason-see-values` "See its values" |
| Not checked yet | none | only when the report has such values: "Values you have not checked yet are deleted for good after 30 days." |
| Back, may restore | You can restore it from Trash for 30 days. | the same |
| Back, may not | Only Ravi or the owner can restore it, for 30 days. | the same |
| Back, adder not known | Only the owner can restore it, for 30 days. | the same |
| Kept (`reason-kept`) | Your family can see the old value and your reason under Changes. | Your family can see your reason under Changes. |

- A correction has only the "from what to what" lines and "Kept".
- No value on the charts from this report: the "Stays" lines and `reason-see-values` are not drawn; the "Not checked yet" line still is.
- When "It belongs to someone else" is picked, "Kept" adds: "To remove it from Changes too, ask the app administrator."

**`reason-see-values`** closes the step without a change and puts focus on "Values in this report" (`report-values-title`), where each row has "Correct or delete". It is 48 dp (Calm 64) and never the filled button.

**`reason-values-warning`** (icon and words, announced politely) appears above "Move to Trash" when one of these reasons is picked and the report has values on the charts. It informs; the button still works. While it shows, it replaces "To take a value off the charts, delete it as well."

| Reason picked | Words |
|---|---|
| `other_person` | Its 12 values will still be on Asha's charts. Delete the wrong ones here first. Then add the report again for the right person. |
| `twice` | The copy you keep has its own values. Delete the values of this copy here first, so they don't show twice. |

`other_person` without values on the charts: "Add the report again for the right person." Adding it again is not blocked while this copy is in Trash: the repeat warning says so and offers "Save for Ravi anyway" (STORY-009).

After the report is in Trash its values are still reached from their chart points and "Show as list", by the same "Correct or delete".

**Afterwards** the sheet closes and the person is where they came from: the chart (the point is gone), the report, or the Reports list. Focus goes to that screen's title. Message `changes-done`:
- may restore: "LDL cholesterol moved to Trash. Undo" / "Report moved to Trash. Undo".
- may not: the same words without Undo.

Undo shows for 8 s (15 s with TalkBack), on the web 15 s and paused on hover and focus. It is 48 dp, in Calm 64. Undo failed: `changes-undo-failed`, "We could not undo. You can restore it from Trash."

## 6. Changes (v1.1, not to be built)
**v1 has only this from the section:** Activity gets one row for a correction, without values or reasons ("Ravi corrected a value in a lab report of Asha"); it opens the report while it exists. It has no `activity-changes` link.

**One entry (`change-<changeId>`), the same everywhere:**
1. Who and what. "Ravi corrected this value" / "moved this value to Trash" / "restored this value"; reports: "moved this report to Trash" / "restored this report"; from "Values to check": "changed this value while checking" / "marked this as not a test result". The person themselves reads "You corrected this value". An account that is gone: "A former member". Undo reads "restored".
2. When: "23 Dec 2026, 4:15 pm".
3. From what to what, one line for each part that changed:
   - number, or number and unit: "From 412 mg/dL to 142 mg/dL"; "From 7.9 mg/dL to 7.9 mmol/L". Both sides always have their unit.
   - test: "Test: from HDL cholesterol to LDL cholesterol".
   - a mark that was dropped (section 3): "It was marked High" / "It was marked Low". Not "on the report": the app can't always tell a printed letter from a star.
   - moved to Trash: "It was 142 mg/dL".
4. Why. "Reason: The app read it wrong". For "Something else": "Reason: " and the typed words. When none was asked (values to check, restore, Undo): "No reason was asked."

Newest first. The last line of a value's changes is where it began: `change-start`, "Read from the report: 412 mg/dL" or "Typed in by Asha: 412 mg/dL". No entry can be changed or removed on any screen.
An entry the administrator erased (ADR-012) keeps lines 1 and 2 and then says "The details were removed by the app administrator."

**A value in Trash can be restored from here too.** The newest entry of a value that is still in Trash ends with "In Trash until 22 Jan 2027" and, for people who may restore it, the outlined button "Restore" (`change-restore-<changeId>`, spoken "Restore LDL cholesterol, 142 mg/dL, 14 Jun 2026, for Asha"). It does the same as "Restore" in Trash: no reason, message "Restored.", a new entry on top, focus on that entry. Others see the date only. After 30 days neither is drawn.

**Where a family member finds it later:**
| Looking for | Path | Shows |
|---|---|---|
| one value | chart point, list or report row, "Correct or delete" / "See changes" | `value-changes` on VC-1 |
| something deleted in the last 30 days | Trash | the row, its reason and "Restore" |
| one report, also values deleted long ago | the report, "Changes to this report" | HC-1 for that report |
| one person, also when the report is gone | Standard: More, "Changes". Calm: Settings, "Changes". Also from Activity, `activity-changes` "Changes to values and reports" | HC-1 for the chosen person |

**HC-1 Changes** (`changes`, title "Changes"). The person button on top, or the report line when opened from a report. Each entry first names the thing: "LDL cholesterol. Lab report, 14 Jun 2026"; when the test was changed, the name it has now. Then the lines above. 20 at a time, "Show older changes" (`changes-older`). An entry whose value still exists opens VC-1 with "Open value" (`change-open-<changeId>`, spoken with test and date); the text itself is not a button. Ends with the disclaimer footer.
Level: Standard 2 from More; Calm 3 from Settings, 3 from a report. Everything opened from it is a sheet.
Row in More and in Calm Settings: icon `edit` (the icon of the "Corrected" chip), "Changes", directly above "Trash" (`more-changes`, `settings-changes`).

Activity gets its rows from the same events, without values or reasons: "Ravi corrected a value in a lab report of Asha", "Ravi moved a value of a lab report of Asha to Trash". They open the report while it exists. Activity ends after 12 months; Changes stay as long as the person's profile.

## 7. How a changed value looks
| Place | Corrected | v1.1: In Trash |
|---|---|---|
| Chart | an ordinary checked point: solid, its normal shape, no extra mark | not drawn; the line joins the points on either side |
| TR-3, list, DF-3, VC-1 | chip `<place>-corrected-<valueId>`: icon `edit` and "Corrected", in the neutral style of "Unverified", in the same place | not listed |
| Screen reader sentence of a point | adds ", corrected" at the end | none |
| Home summary, Calm cards | the value only, no chip | the newest value that is left |

The chart has no mark because a corrected value was checked by a person, which is what "solid" already means. A sixth mark would make the key harder to read. The key row does not change.
A value changed only inside "Values to check" has no chip: it was never on a chart with another number.

## 8. "Values to check"
VR-2, VR-3 and VR-4 stay as built: no reason is asked (OD-038). A change made there is recorded with both values and is in "Download my data" (v1.1: under Changes, with "No reason was asked."). "Yes, it matches" changes nothing and is not recorded.

## 9. SC-1 Trash: does the existing design still fit? (v1.1, not to be built)
Yes, the screen, its place and its states stay (`mobile/secondary-screens.md` "SC-1 Trash: full spec", `web/slice5-6-addendum.md` "S6-B5"). Five changes:

1. **Values are listed too**, in the same list, newest first. A value row, top to bottom: "LDL cholesterol, 142 mg/dL" (row title); "From Lab report, 14 Jun 2026"; "for Asha"; "Deleted by Ravi on 18 Dec 2026"; "Reason: The app read it wrong"; "Can be restored for 22 more days"; then "Restore", or one line: "Only Ravi or the owner can restore this"; not known who added the report: "Only the owner can restore this"; for a Viewer: "Viewers cannot restore values" (on a report row "Viewers cannot restore reports"). Ids `trash-row-<kind>-<id>`, `trash-restore-<kind>-<id>` with kind `value` or `report`.
   - It does not say "Deleted permanently": the old number stays under Changes. Report rows keep "Deleted permanently in 22 days" (STORY-081 AC3), because the file is erased.
   - **Not listed:** rows marked "Not a test result" in "Values to check". They were never on a chart and can't be restored (ADR-012).
2. **The reason is on every row**, under "Deleted by". Older rows without one have no such line.
3. **Intro.** "Reports and values you move to Trash stay here for 30 days. After that they can't be restored. Values of a deleted report stay on the charts, marked Source deleted." Empty line: "Reports and values you move to Trash wait here for 30 days."
4. **Restore has no Undo.** The message is "Restored." To take it out again the person moves it to Trash again, with a reason.
5. **Too late:** `trash-expired`, "This can't be restored any more." (the server's `restore_expired`); the row leaves the list at the next load.

Spoken names. Row: "LDL cholesterol, 142 mg/dL, from Lab report, 14 Jun 2026, for Asha, deleted by Ravi on 18 December, reason: the app read it wrong, can be restored for 22 more days". Button: "Restore LDL cholesterol, 142 mg/dL, 14 Jun 2026, for Asha". Report rows as SC-1, with the reason added.
A value in Trash whose report is in Trash or gone can be restored; it then shows "Source deleted". Restoring a report does not bring back a value that was moved to Trash on its own (STORY-115 AC13).
SC-1's "No disclaimer footer (no values on the rows)" changes: rows now hold values, so the footer is drawn.
"Open Trash" in the repeat warning of an upload arrives with this screen, as planned.

## 10. Layouts and sizes
| | Android, web 360 | Web 768 | Web 1280 |
|---|---|---|---|
| VC-1 | full-height sheet, one column, order of section 2 | dialog 38rem, one column | dialog over the whole window: left the page with the row framed, right the block and button (VR-2's layout) |
| VC-2 step 1 | same sheet, one column, nothing pinned | same dialog | right half, the page stays visible |
| Reason step | same sheet (v1.1: from a report its own sheet) | same dialog | right half (v1.1: from a report a centred dialog 28rem) |
| v1.1: HC-1, Trash | list | list, 38rem | table, 56rem |

Standard: body 18, value 36, buttons 56. Calm: body 22, value 44, buttons 64, one column at every width. At 200% text and at 320x640: everything wraps, nothing is cut, every step scrolls as one, and no button is pinned.

## 11. States
| State | VC-1 | VC-2 and reason step | v1.1: HC-1 and Trash |
|---|---|---|---|
| Loading | "Loading value..." (`value-loading`); Back works | "Saving..." on the button; Cancel and Back are off while it saves, on the web also the browser's Back and Escape; a second press does nothing | "Loading changes..." / as SC-1 |
| Empty | not applicable (v1.1: no "Changes to this value") | not applicable | "Nothing was changed." / as SC-1 |
| Error | `common.loadFailed`, "Try again" | `reason-failed`: "We could not save. Nothing was changed. Try again." What was picked and typed stays. Only when the server refused or a read-back shows no change | as VC-1 |
| No answer | | the app reads the value again and shows what is there; a second try makes no second entry. If that fails too: `reason-unsure`, "This change may not be saved. Check your internet, then look at the value again." (rules of `LOST-ANSWERS.md` section 0) | |
| Saved, the new values are being read | the sheet stays and shows the saved value; nothing moves behind it, except after a failed read, when the loading words already stand there. Once it is closed, the chart, the Trends list and the report's list show their loading words (`trend-loading`, `trends-loading`, `report-values-loading`) in place of the old number until the new one is there. "Corrected" comes with the new number, never before it, and does not depend on a second read. Focus: the button that opened the sheet if it is on the screen, else the title of the chart or list | | |
| Saved, but the new values cannot be read (three tries, 1 s and 3 s apart) | the sheet stays. Behind it, in place of the old number: `common.loadFailed` and "Try again"; the chart and the Trends list say `trends.offline` when there is no connection, the report's list always says `common.loadFailed`. Read again by "Try again" and, on the chart and the Trends list, when the connection is back. Focus, chart and report's list: Android goes to these words once no sheet covers them; web goes to the title when the sheet closes, and announces the words (`alert`) when they appear with no sheet open. After "Try again" both go to the title or heading. The Trends list behaves as after any failed load | | |
| Value changed meanwhile | | nothing is overwritten. `reason-conflict`, names what it is now in full: "Someone else changed this value. It is now LDL cholesterol, 128 mg/dL." (test and unit always). Back on step 1, `correct-now` shows the new value, what was typed and the reason stay, "Next" goes on (STORY-114 AC7). v1.1, Trash: `reason-what` shows the new value, "Move to Trash" goes on | a row someone else restored leaves the list |
| v1.1: Value deleted meanwhile | `value-in-trash` (section 2) | "Someone else moved this value to Trash." and "Back"; VC-1 then shows `value-in-trash` | |
| v1.1: Report moved to Trash while the value is open | the picture goes, `value-no-picture` | `reason-report-gone`: "This report was moved to Trash. The value is still here." What was typed and the reason stay; the picture goes; pressing the button again saves | |
| v1.1: Report already in Trash or gone, when moving the report | | `report-gone`, "This report is not available any more." (existing), and "Back" to the Reports list | |
| Value gone | "This value is not here any more." and Back | the same | "Open value" is not drawn |
| Too many | | `changes.limit` (new; the pattern of `reports.openLimit`): "You have made many changes in the last hour. Try again later." | the same |
| Offline | what is on screen stays; buttons off, "Needs a connection" | the same; typed text is kept | "Needs a connection", "Try again" |
| Locked (Android) | lock first; blank in recents | the typed text is dropped | as VC-1 |
| No permission | read only | not reachable; role changed meanwhile: "You can't change this person's records" | rows readable; Restore per matrix |

## 12. Reading order, focus, contrast
- Reading and Tab order is the order of the tables above. The picture's text alternative is VR-2's.
- Opening and each new step: focus on its title. The options are one radio group (web: arrow keys; Android: "selected" is spoken). `reason-text` appears right after its option and takes focus.
- Closing without a change: focus returns to the button that opened it.
- `changes-done`, errors, and `reason-effect` (v1.1: or the warning) when they change, are announced once.
- `value-remove-ask` is read after "Correct this value", once, as plain text; it is not announced on its own. The icon has no label.
- Error style never stands alone: icon and words always. Existing tokens only; no new colour.
- v1.1: An entry is one stop in TalkBack, then its button: "Ravi corrected this value, 23 December 2026, 4:15 pm, test: from HDL cholesterol to LDL cholesterol, from 412 milligrams per decilitre to 142 milligrams per decilitre, it was marked High, reason: the app read it wrong". Units are spoken in full on both sides.

## 13. Walk-through (first try, alone)
**Asha, 70, Calm, sees 412 where her paper says 142:** Trends, the test, taps the point. The details show "Correct". She presses it and sees her paper's row above "412". "Correct this value" is the filled button. She types 142, "Next", picks "The app read it wrong", "Save". She reads "Value corrected." The chart shows 142. Every step has one question and one filled button; Back always goes one step.
**A wrong correction:** she corrects it again. (v1.1: a value in Trash comes back with "Undo", in Trash, or under Changes, and the old number is under "Changes to this value".)
**Not a result at all:** she reads under the button who to ask. Nothing on the screen says she did something wrong.
**Riskiest step:** a small point on the chart. "Show as list" gives the same button at full width.
**Ravi, a year later:** the value says "Corrected". The old number and the reason are in "Download my data" (v1.1: "Correct or delete" shows who, when, from what to what, and why).

## 14. Open points (working answer in bold; the build follows it)
1. **Owner: a printed High or Low without a range, after the number was corrected.** **No High or Low is shown (section 3).** Nothing else is designed.
2. v1.1: **Owner: does restoring need a reason?** **No.** If yes, "Restore" opens the reason step with "It was deleted by mistake", "It is needed again" and "Something else". Undo right after the change never asks.
3. **Owner: sections 15 and 16.** **Not built.**
4. v1.1: **Requirements-analyst: STORY-116** says the list for a whole person is in Standard only and is opened from Activity. Section 6 adds the row "Changes" in More and in Calm Settings, and "Restore" on an entry. **Built as section 6; the story is changed to match before its tests are written.**
5. **Backend:** ADR-012 (e78f0fec) keeps the old mark in `before`, but still calls the rule for dropping it open. **Section 3 is the rule.**
6. v1.1: **Compliance's draft sentences** for the delete screens say "Delete this result?" and "history". The screens say "value", "Trash" and "Changes"; every fact in those sentences is kept in section 5. **Compliance confirms the words.**
7. **Compliance:** the three v1 lines `reason-kept`, `value-remove-ask` and `report-remove-ask` are new. **Used as written here.**

---

## 15. WAITS FOR THE OWNER: delete all values of one report (STORY-118)
**Not in v1 unless the owner says yes. Not to be built. Sketch only; the full design follows the answer.**
Why: a report added for the wrong person, or twice, leaves its values on the charts (OD-038). One by one that is about four presses each, 80 for 20 values. A 70-year-old will not finish it, and until then another person's values are on Asha's charts.
Shape, if yes: one outlined button "Delete all 12 values" under "Values in this report" and in `reason-values-warning`; the reason step of section 4 with the choices of "Value to Trash", saying how many values go and whose they are; Undo brings all of them back, and is offered only to people who may restore them; in Trash one row per value. It is always the person's choice, never a part of deleting the report.
If no: sections 4 and 5 stay as they are.

## 16. WAITS FOR THE OWNER: correct the date of a report (STORY-119)
**Not in v1 unless the owner says yes. Not to be built. Sketch only; the full design follows the answer.**
Why: a wrong report date puts every value of the report at the wrong place in the charts.
Shape, if yes: "Correct the date" beside the date on DF-3, for people who may change; a sheet with the person's name and the report line, "Open the report" and one date field, the line "The report and its 12 values move to this date.", then the reason step with the choices of "Correct a value"; the entry under Changes reads "Date: from 14 Jun 2012 to 14 Jun 2021".
If no: the date stays in "Edit details" (v1.1).
