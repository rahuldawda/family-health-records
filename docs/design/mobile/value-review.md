# Flow: values to check (value review)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.review.*`.
Confidence facts: `docs/architecture/DOCUMENT_PIPELINE.md` section 9.3. The user never sees a score or a percentage: only words.

Purpose: the person checks the values the app was unsure of, one at a time, beside a picture of the row on the paper, and corrects or confirms them in seconds.

Stories: STORY-014 (review beside the source-row crop), STORY-013 (routing and the "values to check" entry), STORY-015 (every value links to its page), STORY-019 (AI suggestions), STORY-012 (extraction), STORY-074 (status component), STORY-083 and STORY-084 (source deleted), STORY-090 (disclaimer footer on screens with values).

Stored status names (ADR-003): `verification_status` is `auto_accepted`, `pending`, `confirmed` or `rejected`; origin is `parser`, `gemini_nano` or `manual`. Mapping: `auto_accepted` = drawn and listed with the word "Unverified"; `pending` = in this queue, not charted; `confirmed` = solid, no chip; `rejected` = never shown ("Not a test result"). `gemini_nano` origin always starts `pending` and shows the AI chip; `manual` entries (VR-3, VR-4) are saved `confirmed`.

Three bands (pipeline 9.3) become three user experiences:
- Read automatically (auto-accept): appears on charts at once, marked "Unverified" until a person confirms (OD-006, decided 19 Dec 2026). Not in the review queue (only digital values qualify; accuracy floors come after the first golden run and are only ever raised).
- Please check (review): waits in the queue (VR-1), not on charts yet.
- Could not read (reject): shown as an "Unreadable row" (VR-4) with the picture and manual entry; counted and visible, never silently dropped.

## Screens

| ID | Title | One main action |
|---|---|---|
| VR-1 | Values to check | Start checking |
| VR-2 | Check this value | Yes, it matches |
| VR-3 | Change this value (sheet) | Save |
| VR-4 | Unreadable row | Save value |

### VR-1 Values to check
Entry points: Home card "<n> values to check" and the Saved screen (UP-9); also from a report (DF-3) banner "<n> values to check". Regions: the title is the number, "7 values to check" (STORY-122; no line repeats it); list grouped by report (report type, date, person), each row "<n> to check" with a chevron; main button "Start checking" (starts at the newest report, or the one the user came from). Unreadable rows are counted separately: "2 rows could not be read" with a row that opens VR-4. Order is by report date, newest first, on both platforms.
Done state: "Nothing to check" (plain words) and "All your values are on the charts" if every one was confirmed; main "Done".
Keys `m.review.list.*`.

### VR-2 Check this value (one value per screen; same layout in both modes)
Regions, top to bottom:
1. Progress "Value 2 of 7" (words; `type.bodySmall`) and the report line "Lab report, 14 Jun 2026, Asha".
2. Picture: the crop of the source row from the stored page, using its box with a margin. Height at least 140 dp (80 dp in both looks on a window under 760 high and under 768 wide, design section 149), full width, pinch zoom plus buttons "Bigger" and "Smaller" (tap alternative). The picture is a document image, so no text of ours is baked in. A small text button "Open full page" opens DF-4 at that page (STORY-015).
3. "Read as" block: test name (`type.title`), value (`type.value`, 36 sp; Calm 44 sp), unit, "Report range 150 to 199 mg/dL" (as printed; never ours), status triple (icon + colour + word) computed from the report's own flag or range; if none printed: "No range on report". Word "Unverified" chip with help icon on every value on this screen.
4. For AI suggestions (STORY-019; `src = nano`): a chip above the block "Suggested by on-device AI - please check" (icon auto_awesome plus words; never colour only). AI values always come here.
5. Question line: "Does this match the paper?" (plain; the two answers say what they do: "Yes, it matches" / "No, change it").
6. Buttons, in the scroll after the question, never pinned at any size, font or look (design-manager, 23 Dec 2026: on a small phone, pinned buttons leave too little room for the picture and the value): main "Yes, it matches" (filled, 56 dp, Calm 64); outlined "No, change it" (opens VR-3); text "More" opens a sheet with "Not a test result" (rejects; the row will never appear on charts) and "Skip for now".
After "Yes, it matches": the value becomes confirmed and chart-eligible, snackbar "Marked as matching. Undo" for 8 s, and the next value loads at once. "Not a test result": "Removed from your values. Undo". No "are you sure?".
Page image cannot load: the crop is replaced by the line "We could not show the picture" and the button "Open full page"; "Yes, it matches" is still allowed (STORY-014 edge); text "Check against your paper".
Disclaimer footer `disclaimer.footer` after the buttons, at the end of the scroll. Every new value opens at the top of the screen, so the picture comes before the answers.
Keys `m.review.check.progress|question|matches|changeIt|more|notResult|skip|ai|noPicture`.

### VR-3 Change this value (bottom sheet)
Fields: "Value" (numeric keyboard; decimal point `.`), "Unit" (list limited to units valid for the test; typing an unknown unit shows "This unit does not fit <test>"), "Report range low" and "high" (optional, as printed). Main "Save" stores the typed value as confirmed and keeps the original read text in the record (STORY-014 AC-2). Validation messages are plain: "Enter a number", "This unit does not fit <test>". A hint line under value: "Type what is printed on your paper." Dismissing the sheet changes nothing.

### VR-4 Unreadable row (reject band)
Picture of the row (same as VR-2) and the line "We could not read this row. You can type it in." Fields: test name (pick from the list; search allowed), value, unit, range as printed. Main "Save value", in the scroll after the fields and never pinned, as on VR-2 (saved as confirmed, the typed text is recorded as the person's entry). Secondary text "Skip". Handwritten pages never show here: a handwritten page shows "Handwritten pages are not read by the app" in the report (DF-3).

### Values on a report (read-only list, in DF-3)
Each value row shows test name, value, unit, status triple, "Report range ...", chip "Unverified" or none, chip "Source deleted" when relevant, and the text button "See on report". Rows still waiting for review show chip "To check" and open VR-2 when the user may confirm. Unverified auto-read values have a text button "Matches the paper" for people who may confirm (one tap, undo snackbar); bulk "Confirm all" is not in the PRD and not designed (later).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | "Nothing to check" with a check_circle icon and the word "All done" |
| Loading | VR-2: block placeholders and "Loading the picture..." with static text under reduced motion; buttons present but disabled with reason "Loading" for under 1 s, never blank screen |
| Error | Save fails: "We could not save. Your answer is kept. Try again." (the value stays on screen); picture fails: as above; list fails: `common.loadFailed` with Try again |
| Offline | Own person's values can be checked offline only if the encrypted copy holds the page image; otherwise "Needs a connection" with the value still readable (STORY-014 edge). Others' values: "Available when online". Saves made offline are not supported (ADR-006 item 5): "Yes, it matches" and Save show "Needs a connection" |
| Locked | Lock screen CM-6 first; the review position is kept, nothing from the picture is visible in the recents thumbnail |
| No permission | Owner and Caregiver: any person. Member: own person only. Viewer, and a Member on another person: values and pictures are visible but no "Yes, it matches", "No, change it", More or "Matches the paper" controls exist (STORY-014 AC-7); a line says "The owner and caregivers can check these. Members can check their own." |

## Calm Mode variant
One value per screen already. Large picture (at least 200 dp), `type.calm.value` for the value, two large buttons "Yes, it matches" and "No, change it" (64 dp); "Not a test result" and "Skip for now" under "More". "Values to check" appears on Home only for people who may confirm. VR-1 to VR-2 are levels 2 and 3. The words "Unverified" and "Suggested by on-device AI - please check" stay. Confirm-all does not exist.

## Accessibility
The crop has a text alternative built from the read text: "Row from the paper: <raw text>". TalkBack reads the block as "<test> <value> <unit>, <status word>, report range <low> to <high>, unverified". Focus order: progress, picture, read-as block, question, Yes it matches, No change it, More. The snackbar is announced and its Undo is reachable for 8 s (extended while TalkBack is on to 15 s; android-developer to confirm API). 48 dp targets; zoom buttons are 48 dp; text 18 sp minimum. A swipe to confirm is not offered (no gesture-only).

## Decisions
- OD-006 (decided 19 Dec 2026): `auto_accepted` digital values are drawn and listed as "Unverified" until a person confirms; pending and rejected are never charted.
- OD-016 (decided 19 Dec 2026): medicines suggested from printed prescriptions go to a check screen like this one (same buttons); handwriting is never read.
- Not owner decisions: per-report "Matches the paper for all" is not designed (not in the PRD); High/Low rule (A-Q11): printed flag, else printed range, else "No range on report".

## Interim (slice 5-6) (added 20 Dec 2026; S5-A11, S6-A6; rules in NAVIGATION section 11)

Under O1 (auto-accept off until the first golden run) every value read from a report waits here. After a person's first upload the queue holds 25 to 40 values (a lipid profile plus a blood count), and until she finishes, Home, Trends and Doctor Mode show nothing checked. If this job feels like a chore, she stops and the app shows nothing. The design therefore does five things: says the size of the job in words before she starts, asks one question per screen, makes "No, change it" as easy as "Yes, it matches", gives a rest point after every report, and resumes exactly where she stopped. If O1 later becomes "A" (floors approved), only fewer values reach this queue; nothing here changes.

### Order and resume (replaces "starts at the oldest report" in VR-1)
- The queue is ordered by report date, newest report first, and inside a report in the order printed on the page. Reason: if she stops halfway, the latest results (the ones a doctor wants) are the ones already on the charts.
- Nothing is saved as "my place". The place is the queue itself: a checked value leaves it. Reopening VR-1 from anywhere starts at the first value still waiting, so resume is exact after Back, a phone call, the app lock or a restart.
- "Skip for now" moves the value to the end of the queue for as long as VR-1 or VR-2 stays open. It is not stored; after the app closes, a skipped value is back in its normal place. A skipped value is never marked or hidden: it stays waiting everywhere.
- System Back on VR-2 returns to VR-1 with nothing lost.

### VR-1 in S5-A11
Regions, top to bottom:
1. Headline (`type.headline`; Calm `type.calm.title`): "25 values to check". Line under it: "in 2 reports". A sentence in `type.body`: "You can stop at any time. Your place is kept."
2. List grouped by report, newest first, each row 72 dp and one target: report type and date ("Lab report, 14 Jun 2026"), person ("for Asha") and "3 of 18 checked" in words. A thin bar sits under the words with the same numbers as its text alternative. The row opens VR-2 at the first waiting value of that report. Rows for finished reports are not listed.
3. "2 rows could not be read" row (VR-4), only when present.
4. Main button, pinned, 56 dp (Calm 64): "Start checking" on the first visit; "Carry on checking" when any value of the listed reports has been checked. No line above it: each report's row says how many are checked (STORY-122).
5. Footer `disclaimer.footer` (NAVIGATION 11.3).
Cases: one report only: the list has one row and the title says "18 values to check". Fewer than 5 values: no explanatory sentence, only the title, the list and the button. Skipped values at the end: a row "2 skipped" with the words "Still waiting" opens VR-2 at the first of them.

### VR-2 in S5-A11
- Progress line (`type.bodySmall`, Calm `type.calm.bodySmall`): "Value 4 of 18. 37 left in all."; with one report waiting only "Value 4 of 18.", because the second count would say the same (STORY-122). Both numbers are text; the same sentence is the TalkBack summary.
- Picture, read-as block, question: as above. Status triple from the report's own flag or printed range (O5-B), else "No range on report".
- **Buttons stacked, same width and same height, so "No, change it" is as easy as "Yes, it matches":** "Yes, it matches" (filled) above "No, change it" (outlined, 2 dp `color.primary` border), both full width, 56 dp (Calm 64), `type.label` for both, 16 dp apart. "More" (text, 48 dp) below. Nothing about "No" is smaller, greyer or further away.
- After "Yes, it matches": snackbar "Marked as matching. Undo" 8 s (15 s with TalkBack), with a 64 dp Undo button in Calm; the next value loads at once. The snackbar is pinned at the bottom of the window while it shows; nothing else is pinned there on VR-2 and VR-4 (design-manager, 23 Dec 2026). The scroll area ends above it, so it never covers a button. Undo restores the value to waiting and shows it again.
- Row not a test result: "Not a test result" under More, snackbar "Removed from your values. Undo".
- The AI chip (STORY-019) is not shown before S6-A6, because no value has the origin `gemini_nano`. The chip rule above stays for S6-A6.
- Errors and the unreadable picture: as above.

### VR-5 Report checked (rest point; level 3; shared strings `m.review.rest.*` with the web, `docs/design/web/slice5-6-addendum.md`)
A rest point, not a gate. After the last value of a report a full screen appears instead of the next value, only when more reports remain; after the last report VR-1's done state shows instead.
Regions: icon check_circle and "<Lab report, 14 Jun 2026>: done" (`m.review.rest.title`, `type.headline`); line "12 of 25 values checked." (`m.review.rest.count`; checked over all values read in the queue); line "Next: Blood count, 3 Jun 2026. 12 values." (`m.review.rest.next`; kept because it tells the person what Carry on does; the web adopts it). Main "Carry on" (`m.review.rest.carryOn`, next report, newest first); outlined "Stop for now" (`m.review.rest.stop`, to VR-1, which then says "Carry on checking"). Same size for both buttons (56 dp; Calm 64). Skipped values are not mentioned here; they appear in VR-1 as "2 skipped".
Differences from the web addendum resolved: the web's count line and title wording are used; the "now on your charts" line is dropped here (the finish screen says it). Strings are one set.

### Done state of VR-1 (replaces "Nothing to check")
Icon check_circle, "All done." and "Your checked values are on your charts." (true). Main "See Trends" (opens TR-1 for the same person), outlined "Done". If rows were marked "Not a test result" nothing is said about them.

### The "waiting" state across the app (S5-A11 and S5-B7, B8, B9)
Strings and rules: NAVIGATION 11.4. On VR-1 for people who may not confirm there is no VR-1 at all (Home hides the card); the Home line is "Waiting for <name> to check them." and DF-3 shows the same line in place of the "Check them" button.
Home "Values to check" card (region 4, CM-3, above the results; OD-046): the heading "<n> values to check" and the button "Check them", or "Check it" for one value (outlined, 56 dp; Calm 64). When no value has been checked yet this card is replaced by the waiting panel (11.4 state 3), which carries the same button, so the screen never shows both.

### Offline in S5-A11 (replaces "own person's values can be checked offline")
There is no saved copy of pages yet. Opening VR-1 or VR-2 offline shows "Needs a connection", the line, and "Try again" (NAVIGATION 11.2). A VR-2 already open keeps its picture and value; both buttons and "More" are disabled with "Needs a connection to save your answer." Answers are never queued. When the connection returns the buttons enable at once.

### Not built, and not shown
"Confirm all" and "Matches the paper for all" do not exist (PRD). See the report to the team lead: with O1 the per-value job is the biggest friction in the first week; a "Show me the whole page" view (DF-4 with all of a report's rows highlighted) plus "Yes, they all match" for one report would cut it, but it is a requirement change and is not designed here.
