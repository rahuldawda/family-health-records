# UI contract: results that can't be drawn ("<50", ">100") on Trends and Home

Owner: mobile-designer. Status: DRAFT for design-manager review, 23 Dec 2026. **Must be built before the first family build** (design review of PR #114, report section 75).
This is an addition to `S5-B7.md` (Trends) and `S5-B8.md` (Home). Where they differ, this file wins. Web and Android, Standard and Calm, same ids and words. The rule lives in `packages/core`.

**The fault.** With LDL 190 High in 2020 and "<50" in 2026, Trends says "Last: 10 Jan 2020", High, and nothing says a newer result exists. That is untrue.

## 0. Rules
1. **A result that can't be drawn is still a result.** It is a checked (`confirmed` or `auto_accepted`), dated value of a known test that the chart cannot draw: printed with `<`, `>`, `<=`, `>=`, `≤`, `≥`, or with no number or unit the app can draw (for example "Positive"). Below: **printed result**.
2. **Never plot it and never compute with it:** no point, no line to or from it, no band, no conversion, no difference, no average. Deciding High, Low or In range is the existing rule (`printedStatus`) and stays.
3. **As printed.** The value with its sign, in the unit the report printed, never converted. The sign and the number never break onto two lines. No "Reported as".
4. **"Newest" means newest by date of report**, drawn or not (same day: the later id, as today). No screen calls an older result the latest or the last.
5. Every word about a printed result comes from the catalogue. No advice, no interpretation.

## 1. Status, when it can't be decided
"<150" against "up to 100" could be either. "No range on report" would be untrue, because a range is printed.
- A printed result whose status is not decided and whose report printed a range (a bound or range text) has the fifth state **unclear**: icon `help` (outline), colour role `statusNoRange`, word `status.unclear` **"Can't tell if High or Low"**. Never the In range tick.
- Its range line is shown as usual, in the printed unit ("Report range under 100 mg/dL"); range text that is not numbers: "Report range {{text}}" (`trends.details.range`).
- No range printed: "No range on report", as today. A printed H or L still wins: High or Low.
- The same state is used wherever a status of a printed result is shown, the report's value list included.

## 2. Trends row (TR-1)
No new element and no new words. `trends-row-latest-`, `-status-`, `-last-` and the chips come from the newest result, printed or not: "<50 mg/dL", "In range", "Last: 10 Jan 2026". `-count-` counts printed results too. A test with only printed results has a row like any other.

## 3. The test's page (TR-2)
Order per chart: `trend-summary-<n>`, then **the new lines**, then `trend-axis-unit-<n>` and the chart. They are plain body text with the `info` icon, not an alert, and are read before the chart.

| Case | Id | Words (key) |
|---|---|---|
| The newest result of a test on this chart is printed | `trend-newest-<n>-<testKey>` | one test on the chart: "Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart." (`trends.newest.notDrawn`); two or more: "{{test}}. Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart." (`trends.newest.notDrawnFor`) |
| Printed results that are not the newest, and no line above on this chart | `trend-notdrawn-<n>` | "{{count}} result is not on the chart. It is in the list." / "{{count}} results are not on the chart. They are in the list." (`trends.notDrawn.count_one/_other`) |
| Printed results besides those named in the line above | `trend-notdrawn-<n>` | "{{count}} other result is not on the chart. It is in the list." / "{{count}} other results are not on the chart. They are in the list." (`trends.notDrawn.other_one/_other`) |
| No result of this chart can be drawn | `trend-nochart-<n>` | "These results can't be drawn on a chart. Here they are as a list." (`trends.notDrawn.all`). The table is shown at once; no chart, axis unit, band, legend, key, toggle, Earlier or Later |

- `{{result}}` is value, then unit when there is one: "<50 mg/dL". `{{date}}` as everywhere: "14 Jun 2026".
- `trend-summary-<n>` uses the newest result: "Ravi, LDL cholesterol: 7 results, latest <50 mg/dL, In range".
- A preset: a test that has only printed results joins the charts of the preset with its own `trend-nochart-<n>` block under its name, so a preset never leaves a test out silently.
- "Add a test": a test with only printed results is listed and cannot be added: "Nothing to draw on a chart" (`trends.add.notDrawn`), as "Different unit" is shown today.
- Point details (TR-3) has no entry: there is no point. The list row carries its actions.

## 4. "Show as list"
One table, drawn and printed results together, in the table's present date order.
- Row `trend-row-<resultId>`: Date; Value "<50" with under it "Not on the chart" (`trend-row-nochart-<resultId>`, `trends.table.notDrawn`); Unit as printed; Status; Report range in the printed unit; Source: "See on report" (or "Source deleted"), and the correction button where `CORRECTIONS.md` puts it, as for any row.
- "Unverified", "Source deleted" and "Corrected" chips as for any row.

## 5. Home (B8)
**Which result the card shows.** The existing rule, now counting printed results:
1. The newest result of the test.
2. Except (clinical ruling, unchanged): a High or Low stays, with its own date, until a newer result is **judged** (High, Low or In range). A judged "<50" ends it. An unclear or no-range result does not.
3. In case 2 the card **says that a newer one exists**: `summary-newer-<testKey>`, under the date and change line: "Newer result: {{result}} on {{date}}, {{status}}." (`summary.newerResult`). This also covers a newer drawn value with no range.
4. Sections as today: High or Low in "Out of range" (a printed one too); everything else of the key tests in "Latest results", unclear included.

**A card with a printed result:** `summary-value-` "<50", `summary-unit-` the printed unit, status, `summary-range-` in the printed unit (also for unclear), date. No `summary-reported-`. It is a link: TR-2 has its list. `noTrend` stays only for a test whose page would be empty.

**Change since last time.** Shown only when the shown result and the one right before it are both drawn numbers in one unit. If either is printed, there is **no change line** and no icon: nothing is said, and the app does not reach back to an older number. "First result" only when the test has one result.

**"Not shown" count.** A dated printed result of a test that has cards is now shown, so it leaves `notShownFlagged`.

**Nothing High or Low, but something unclear.** `summary-out-none` must not sound like an all-clear. When the newest result of one or more core tests is unclear, it reads instead: "No High or Low found. {{count}} result can't be compared with its report's range. See Trends." / "No High or Low found. {{count}} results can't be compared with their report's range. See Trends." (`summary.outNoneUnclear_one/_other`).

## 6. Screen reader
Visible text keeps the sign. Spoken text says it in words, on both platforms: `<` "under 50", `>` "over 50" (`trends.words.under`, `.over`), `<=` and `≤` "50 or under" (`trends.words.orUnder`), `>=` and `≥` "50 or over" (`trends.words.orOver`). On web, where a text holds a sign (summary line, new lines, table value), the visible string is hidden from the reader and a spoken copy is given; on Android `accessibilityLabel`.
- List row and table row: "14 Jun 2026, under 50 milligrams per decilitre, In range, report range under 100, not on the chart" (`trends.words.notDrawn`), then ", unverified", ", source deleted", ", corrected" when true.
- Card: the existing card name with the spoken value; with no change line it simply ends after the date; rule 5.3 adds ", newer result under 150 milligrams per decilitre on 14 Jun 2026, Can't tell if High or Low" (`summary.labelNewer`).
- The new lines on TR-2 are normal text, read in order after the summary; they are not live regions.

## 7. Sizes, 320 px and 200% text
- Everything wraps; nothing is cut, truncated or scrolled sideways for these lines. Value and sign are one unbreakable piece ("<50"); the unit may go under it, as on cards today.
- "Can't tell if High or Low" wraps inside the status chip; the icon stays at the first line.
- The table already stacks below 768 and at 200%: "Not on the chart" sits under the value in the stacked row.
- Standard body 18 (`type.body`), Calm 22 (`type.calm.body`); card value sizes unchanged (36, Calm 44). No new colour. Calm "More tests" rows follow section 2.

## 8. New and changed English (`en.json`)
| Key | English |
|---|---|
| `status.unclear` | Can't tell if High or Low |
| `trends.newest.notDrawn` | Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart. |
| `trends.newest.notDrawnFor` | {{test}}. Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart. |
| `trends.notDrawn.count_one` / `_other` | {{count}} result is not on the chart. It is in the list. / {{count}} results are not on the chart. They are in the list. |
| `trends.notDrawn.other_one` / `_other` | {{count}} other result is not on the chart. It is in the list. / {{count}} other results are not on the chart. They are in the list. |
| `trends.notDrawn.all` | These results can't be drawn on a chart. Here they are as a list. |
| `trends.table.notDrawn` | Not on the chart |
| `trends.add.notDrawn` | Nothing to draw on a chart |
| `trends.words.orUnder` | {{value}} or under |
| `trends.words.orOver` | {{value}} or over |
| `trends.words.notDrawn` | not on the chart |
| `summary.newerResult` | Newer result: {{result}} on {{date}}, {{status}}. |
| `summary.labelNewer` | newer result {{result}} on {{date}}, {{status}} |
| `summary.outNoneUnclear_one` / `_other` | as section 5 |

Examples use made-up values. Doctor Mode, when built (S6-B1), follows rules 1 to 4.
