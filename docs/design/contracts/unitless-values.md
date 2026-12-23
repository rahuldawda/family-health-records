# UI contract: values without a unit (urine pH and ratios)

Owner: design-manager. Date: 23 Dec 2026. Stories: STORY-026, STORY-028, STORY-014, STORY-108. Clinical source: `docs/clinical/unitless-markers.md`.
Applies to every marker with `unitless: true` in the dictionary (today `URINE_PH`, `CHOL_HDL_RATIO`, `AG_RATIO`). Same on web and Android, Standard and Calm.

## Rule
**Show the number alone.** The name already says "pH" or "ratio". The stored word ("pH", "ratio") only keeps the values on one chart; no screen shows it and no screen reader says it.
Nothing takes its place: no "no unit", no dash, no empty line, no double space, no space before a comma. Strings that hold `{{unit}}` get their own form without it.

| Place | Shown | Not shown |
|---|---|---|
| Value line (Trends row, point details) | 6.0 | 6.0 pH |
| Chart axis | the numbers; `trend-axis-unit-<n>` is not rendered | an empty line |
| Chart table | no Unit column, and no "Unit" label in the narrow layout | empty cells |
| Range | Report range 5 to 8 | Report range 5 to 8 pH |
| Summary card | 4.2; "Up 0.3 since 14 Jun 2026" | 4.2 ratio; "Up 0.3 ratio since ..." |
| "Reported as" and "converted" | never | "Reported as 6.0" beside "6.0" |
| Add a test | grouping by the stored word, as today; "Different unit" stays | |
| Values to check, what the app read | 6.0 | 6.0 pH, also when the paper prints "pH" or ":1" |
| Change this value; Unreadable row | no unit field | a list with "ratio" and an empty row |
| Report screen and Saved page | counts only: no change | |

## Values to check
- The picture of the row shows what the paper prints, so the person can still compare.
- **Exception:** the app read a unit that the dictionary does not accept for this test (for example "mg/dL" beside a pH). Show it as read. It is a sign that the row was read wrongly.
- Without the unit field, the focus order is value, Save, Cancel. Saving must still store the word that keeps the value on its chart, so the app fills it in; the person is never asked. In "Unreadable row" the unit field disappears when a test without a unit is chosen, and comes back for another test.

## Screen reader
- Point: "14 Jun 2026, 6.0, In range, report range 5 to 8".
- Summary card: "Urine pH 6.0, In range, ...".
- Values to check: "Urine pH 6.0, In range, report range 5 to 8, unverified".

## Order of merging
The core fix (`fix/unitless-markers`) can merge first. No app saves values before S5-A12, so nobody can see the words.
The words are a follow-up PR on top of #114 and #125, web and Android together. **S5-A12 must not merge before both are in.**

## Tests (qa-lead)
For each marker, printed with no unit, with its word and with a dash: no "pH" or "ratio" outside the name; no double space; no empty axis line or Unit column; no unit field; a value changed by hand lands on the same chart; a unit that is not accepted is shown as read.
