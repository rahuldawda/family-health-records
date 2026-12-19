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
Entry points: Home card "<n> values to check" and the Saved screen (UP-9); also from a report (DF-3) banner "<n> values to check". Regions: summary line "7 values to check in 3 reports" (words, not a badge only); list grouped by report (report type, date, person), each row "<n> to check" with a chevron; main button "Start checking" (starts at the oldest report, or the one the user came from). Unreadable rows are counted separately: "2 rows could not be read" with a row that opens VR-4. Order is by report date, newest first.
Done state: "Nothing to check" (plain words) and "All your values are on the charts" if every one was confirmed; main "Done".
Keys `m.review.list.*`.

### VR-2 Check this value (one value per screen; same layout in both modes)
Regions, top to bottom:
1. Progress "Value 2 of 7" (words; `type.bodySmall`) and the report line "Lab report, 14 Jun 2026, Asha".
2. Picture: the crop of the source row from the stored page, using its box with a margin. Height at least 140 dp, full width, pinch zoom plus buttons "Bigger" and "Smaller" (tap alternative). The picture is a document image, so no text of ours is baked in. A small text button "Open full page" opens DF-4 at that page (STORY-015).
3. "Read as" block: test name (`type.title`), value (`type.value`, 36 sp; Calm 44 sp), unit, "Report range 150 to 199 mg/dL" (as printed; never ours), status triple (icon + colour + word) computed from the report's own flag or range; if none printed: "No range on report". Word "Unverified" chip with help icon on every value on this screen.
4. For AI suggestions (STORY-019; `src = nano`): a chip above the block "Suggested by on-device AI - please check" (icon auto_awesome plus words; never colour only). AI values always come here.
5. Question line: "Does this match the paper?" (plain; the two answers say what they do: "Yes, it matches" / "No, change it").
6. Buttons, pinned bottom: main "Yes, it matches" (filled, 56 dp, Calm 64); outlined "No, change it" (opens VR-3); text "More" opens a sheet with "Not a test result" (rejects; the row will never appear on charts) and "Skip for now".
After "Yes, it matches": the value becomes confirmed and chart-eligible, snackbar "Marked as matching. Undo" for 8 s, and the next value loads at once. "Not a test result": "Removed from your values. Undo". No "are you sure?".
Page image cannot load: the crop is replaced by the line "We could not show the picture" and the button "Open full page"; "Yes, it matches" is still allowed (STORY-014 edge); text "Check against your paper".
Disclaimer footer `disclaimer.footer` at the bottom (not inside the pinned buttons).
Keys `m.review.check.progress|question|matches|changeIt|more|notResult|skip|ai|noPicture`.

### VR-3 Change this value (bottom sheet)
Fields: "Value" (numeric keyboard; decimal point `.`), "Unit" (list limited to units valid for the test; typing an unknown unit shows "This unit does not fit <test>"), "Report range low" and "high" (optional, as printed). Main "Save" stores the typed value as confirmed and keeps the original read text in the record (STORY-014 AC-2). Validation messages are plain: "Enter a number", "This unit does not fit <test>". A hint line under value: "Type what is printed on your paper." Dismissing the sheet changes nothing.

### VR-4 Unreadable row (reject band)
Picture of the row (same as VR-2) and the line "We could not read this row. You can type it in." Fields: test name (pick from the list; search allowed), value, unit, range as printed. Main "Save value" (saved as confirmed, the typed text is recorded as the person's entry). Secondary text "Skip". Handwritten pages never show here: a handwritten page shows "Handwritten pages are not read by the app" in the report (DF-3).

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
| No permission | Owner and Caregiver: any person. Member: own person only. Viewer, and a Member on another person: values and pictures are visible but no "Yes, it matches", "No, change it", More or "Matches the paper" controls exist (STORY-014 AC-7); a line says "Only the owner, a caregiver or <name> can check these" |

## Calm Mode variant
One value per screen already. Large picture (at least 200 dp), `type.calm.value` for the value, two large buttons "Yes, it matches" and "No, change it" (64 dp); "Not a test result" and "Skip for now" under "More". "Values to check" appears on Home only for people who may confirm. VR-1 to VR-2 are levels 2 and 3. The words "Unverified" and "Suggested by on-device AI - please check" stay. Confirm-all does not exist.

## Accessibility
The crop has a text alternative built from the read text: "Row from the paper: <raw text>". TalkBack reads the block as "<test> <value> <unit>, <status word>, report range <low> to <high>, unverified". Focus order: progress, picture, read-as block, question, Yes it matches, No change it, More. The snackbar is announced and its Undo is reachable for 8 s (extended while TalkBack is on to 15 s; android-developer to confirm API). 48 dp targets; zoom buttons are 48 dp; text 18 sp minimum. A swipe to confirm is not offered (no gesture-only).

## Decisions
- OD-006 (decided 19 Dec 2026): `auto_accepted` digital values are drawn and listed as "Unverified" until a person confirms; pending and rejected are never charted.
- OD-016 (decided 19 Dec 2026): medicines suggested from printed prescriptions go to a check screen like this one (same buttons); handwriting is never read.
- Not owner decisions: per-report "Matches the paper for all" is not designed (not in the PRD); High/Low rule (A-Q11): printed flag, else printed range, else "No range on report".
