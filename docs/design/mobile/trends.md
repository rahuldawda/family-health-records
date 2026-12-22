# Flow: trends (charts over the years)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md` section 4 (chart tokens), section 3 (status tokens). Key prefix `m.trends.*`.

Purpose: show a test over the years against the report's own range, so a person sees where a value stood and which report it came from. The app never says whether a trend is good or bad.

Stories: STORY-026 (one test, report band), STORY-027 (several tests, 2014 to 2026), STORY-084 (source deleted), STORY-015 (see on report), STORY-074 (status component), STORY-094 (mg/dL default, "reported as"), STORY-017 (units), STORY-090 (disclaimer footer), STORY-028 (tap from summary to trend).

## Screens

| ID | Title | One main action |
|---|---|---|
| TR-1 | Trends | open the first test (rows are the actions); no filled button |
| TR-2 | Trend (title = test name, e.g. "LDL cholesterol") | See on report (inside TR-3); on the screen itself: "Show as list" is not primary; the chart is the content |
| TR-3 | Point details (sheet) | See on report |
| TR-4 | Add a test (sheet) | Add |

### TR-1 Trends (tab)
Regions: person button "Showing: Asha (you)"; search field "Find a test" (56 dp; synonyms and typos work, like Reports search); list "Tests with results" grouped by plain headings (for example Cholesterol, Sugar, Thyroid, Liver, Kidney, Blood count, Vitamins; groups come from the dictionary, `docs/clinical/dictionary-v0.json`), each test row (72 dp): test name, "<n> results", latest value and unit, status triple for the latest, and "Last: 14 Jun 2026". Presets row at the top: "Cholesterol" (Total, HDL, LDL and Triglycerides together), "Sugar" (Fasting glucose, HbA1c: they differ in unit, so shown as two charts; see D3), "Thyroid". Tapping a preset opens TR-2 with those tests. When the tests differ in unit (Sugar) TR-2 stacks one chart per unit, each with its own heading, summary line, band and legend, in that order. Disclaimer footer.
Calm: only the presets as 72 dp cards ("Cholesterol", "Sugar", "Thyroid", "Kidney", whichever have results), then "More tests" opens the full list (level 2). Show Doctor stays pinned.
Keys `m.trends.list.*`.

### TR-2 Trend (level 2)
Regions, top to bottom (Decision 13 of S5-B7, 22 Dec 2026: the chart comes right after the summary line, then the legend and the buttons; the same order on web and Android, Standard and Calm; ids in `docs/design/contracts/S5-B7.md` section 2):
1. Heading: test name; line of text summary (also the accessibility summary): "LDL cholesterol: 6 results, latest 142 mg/dL, High" (tokens 4.2).
2. The chart (see below), 280 dp high minimum (Calm 320 dp).
3. Selected test's band label: "Report range 150 to 199 mg/dL" with its date when ranges differ: "Range on report changed on 14 Jun 2022".
4. Legend in words, one row per series, built from the real series: swatch + pattern + name + direct label. Legend entry is a button that selects the series (its band is shown; STORY-027 Q13). Default: the first series is selected and the band label names its test ("LDL cholesterol: report range under 100 mg/dL"). When values were converted, the band is drawn in the same normalised unit and the tooltip also shows the range as printed ("Printed: 3.9 to 5.6 mmol/L").
5. Row of buttons (48 dp): "Show as list" (toggle; the table of date, value, unit, status word, source) and "Add a test" (standard; opens TR-4); "Earlier" and "Later" scroll the time axis (tap alternative to swiping).
6. Fixed key row: "Circle: in range", "Triangle up: High", "Triangle down: Low", "Diamond: No range on report", "Hollow: Unverified", "Broken link: Source deleted" (Decision 6 of S5-B7; each with its icon drawn; the words are text).
7. Disclaimer footer.
Chart rules (all from tokens section 4):
- Background `color.surface`; series colours `chart.series1`..`chart.series4` by default (at most four on one chart; a fifth is refused: "You can show up to 4 tests on one chart" (Decision 12 of S5-B7, 21 Dec 2026: the maximum is 4)).
- 3 dp lines with pattern per series (solid, dashed, dotted, dash-dot) and a direct label at the line end in `color.onSurface` with a swatch.
- Reference band: `chart.band.fill` with dashed `chart.band.edge` limits and label `chart.band.label`; drawn per report as steps, each step labelled with its date; no range on a report: no band, text "No range on report" beside that point; never a guessed band.
- Markers at least 12 dp, 48 dp touch targets: circle in range; triangle up High; triangle down Low; diamond for a report with no printed range (`status.noRange`, never a circle); unverified = hollow with dashed line into the point; source deleted = badge link_off 16 dp plus the words in the tooltip.
- Several results on one date: each drawn, offset 8 dp horizontally, not joined by a line; one tap on the stack opens TR-3 with all of them (STORY-026 AC-3 and AC-4).
- Axis: points are placed by date (uneven gaps kept); every year from the first to the last result is labelled (STORY-027 AC-4). To keep labels at 16 sp readable, the chart scrolls horizontally at 56 dp per year (13 years from 2014 to 2026 = about 730 dp wide); the value axis stays fixed at the left; the chart opens at the latest results; "Earlier" and "Later" move it; landscape fits more.
- One value only: the point and its band, no line. No animation (tokens 7). No words such as "improving" or "worse".
- Units: normalised values in the default unit (mg/dL where applicable); each point's tooltip adds "Reported as 3.7 mmol/L" when the report's unit differed (STORY-094). Tests with different units cannot share a chart: adding one shows "<test> uses a different unit and cannot be drawn on this chart. Open it on its own." (A-Q13).
Which values are drawn (OD-006, decided 19 Dec 2026): confirmed values as solid; auto-read digital values as hollow "Unverified"; values waiting for review and rejected values are not drawn.
Keys `m.trends.chart.*`.

### TR-3 Point details (bottom sheet; for the tapped point or stack)
Per result a card: date ("14 Jun 2026"), value (`type.value`) and unit, the status triple, "Report range 150 to 199 mg/dL", lab or hospital, chips "Unverified" and/or "Source deleted" (both if both, STORY-084 AC-5). Main button "See on report" opens DF-4 at the page with the row highlighted (hidden and replaced by "Source deleted. The report is gone; this value stays." when the source is deleted). Stack: a list of cards, each with its own See on report. Close with "Close" (48 dp) or back.

### TR-4 Add a test (sheet)
Search field and list of tests with results for this person; tests of another unit are listed disabled with the reason line "Different unit". Main "Add". At the maximum: refused with the message above.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | TR-1: "No results yet" and, for adders, "Add a report". TR-2 test with no values: "No results for <test> yet". A test added with no values: legend says "No results" |
| Loading | Chart area shows an outline and the words "Loading results..." (no draw-in animation); legend and buttons appear immediately; saved copy first |
| Error | `common.loadFailed` and "Try again" in the chart area; the list view button still shows any cached rows |
| Offline | Own person's trends from the saved copy (banner). Other people: "Available when online". The list view works from the saved copy |
| Locked | Lock screen CM-6 first; recents thumbnail blank |
| No permission | All roles view every person's trends; no editing exists here. Viewer: identical to others. Hidden: nothing. "See on report" is allowed for all roles |

## Calm Mode variant
Trends tab shows presets as large cards (`type.calm.*`); the chart is 320 dp high, labels 20 sp, values 44 sp in the point details, markers still shaped as in tokens (circle, triangles, hollow) with larger size 16 dp and 56 dp touch targets; the legend has the words in full; "Add a test" is under "More" (level 3 sheet). "Show as list" is a button named "Show as a list". The disclaimer footer stays. "Earlier" and "Later" are 64 dp buttons.

## Accessibility
The chart is one focus stop with the summary line; "Show as list" gives the table, read row by row ("14 Jun 2026, 142 milligrams per decilitre, High, report range 150 to 199"). Each marker in TalkBack explore mode reads the same sentence plus "unverified" and "source deleted" when true (STORY-026 AC-8). Marker colour is never the only cue (shape, hollow, badge, words). Text on the chart is `color.onSurface`, at least 16 sp (Calm 20 sp). Contrast per tokens: series at least 4.5:1 on `color.surface`, at least 3:1 on the band. Reduced motion: no motion exists anyway. 200% font: legend wraps; chart height grows; text never truncates. Gesture alternatives: Earlier and Later buttons for scrolling, tap for details, buttons for zoom-free reading.

## Decisions
- OD-006 (decided 19 Dec 2026): only confident digital values skip review; they are `auto_accepted` and drawn hollow "Unverified" until confirmed; pending and rejected values are never drawn.
- A-Q11 (not an owner decision): High/Low from the printed flag, else the printed range, else "No range on report". A-Q13: same-unit tests only on one chart.
- Design choice approved by design-manager: horizontally scrolling chart at 56 dp per year.

## Interim (slice 5-6) (added 20 Dec 2026; S5-B6, S5-B7)

Waiting state (O1): while values exist but none is checked, TR-1 shows the panel of NAVIGATION 11.4 ("<n> values from your reports are waiting to be checked." with "Check them" for people who may confirm, else "Waiting for <name> to check them."), never "No results yet". Presets and search appear once a test has a checked value; then "<n> values are still waiting to be checked." stays under the list. TR-2 with only waiting values: "<n> values for <test> are waiting to be checked."
Offline (NAVIGATION 11.2): a drawn chart stays; a test not loaded shows "Needs a connection" and "Try again". No "saved copy" wording.
ADR-011 must support: a pattern per line and a direct end label; marker shapes (circle, triangles, diamond, hollow, link_off badge); a stepped band per report with dashed edges and labels; offset markers for one date; sideways scroll at 56 dp per year with a fixed value axis; 48 dp (Calm 56) touch targets; real text labels; per-marker screen-reader access; no animation; Doctor sizes (24 sp labels, 20 dp markers, 3 dp lines); no network. Anything it cannot do returns to the designers before acceptance.
Copy: "You can show up to 4 tests on one chart" (Decision 12 of S5-B7, 21 Dec 2026: the maximum is 4); "<test> uses a different unit and cannot be drawn on this chart. Open it on its own."; O5-A would only change the word of `status.noRange` to "No flag on report".
