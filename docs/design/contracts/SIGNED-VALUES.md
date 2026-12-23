# UI contract: results printed with a sign ("<50", ">= 100") on Trends and Home

Owner: mobile-designer. Status: DRAFT for design-manager review, 23 Dec 2026. **Must be built before the first family build** (design review of PR #114, report section 75).
This is an addition to `S5-B7.md` (Trends) and `S5-B8.md` (Home). Where they differ, this file wins. Web and Android, Standard and Calm, same ids and words. The rule lives in `packages/core`.

**The fault.** With LDL 190 High in 2020 and "<50" in 2026, Trends says "Last: 10 Jan 2020", High, and nothing says a newer result exists. That is untrue.

## 0. Rules
1. **Signed result** below means a checked (`confirmed` or `auto_accepted`), dated value of a known test, printed as **a sign and a number**: `<`, `>`, `<=`, `>=`, `≤`, `≥`. It is a result: it is listed, counted and can be the newest. Nothing else changes: **results in words ("Nil", "Trace", "Positive") and other values the chart can't draw stay exactly as they are today** (possible later item: show them on Trends too).
2. **Never plot it and never compute with it:** no point, no line to or from it, no band, no conversion, no difference, no average. High, Low or In range is decided only by the existing rule (`printedStatus`).
3. **As printed.** The value with its sign, in the unit the report printed, never converted. Sign and number never break onto two lines. No "Reported as".
4. **"Newest" means newest by date of report**, signed or not. On one day a High or Low is chosen first, else the later id: a row id never drops a High or Low. No screen calls an older result the latest or the last.
5. Every word comes from the catalogue. No advice, no interpretation.

## 1. Status of a signed result
- High, Low or In range where the sign makes it certain ("<50" against "up to 100", stored as a bound). A printed H or L always wins.
- "<150" against "up to 100" could be either. "No range on report" would be untrue, because a range is printed. A signed result that is not decided and whose report printed a range (a stored bound or range text) has the fifth state **unclear**: icon `help_outline` (ring; layout C sizes 18, Calm 24, Doctor 40; no range line), colour roles `statusNoRange` (tokens 3), word `status.unclear` **"Can't tell if High or Low"**. Never the In range tick. Only signed results can have this state (clinical ruling, 23 Dec 2026).
- No range printed at all: "No range on report", as today.
- Its range line is in the printed unit ("Report range under 100 mg/dL"); range text without stored bounds: "Report range {{text}}" (`trends.details.range`).
- The same state is used wherever the status of a signed result is shown, the report's value list included.

**Range words (clinical ruling; a separate small change, not needed for this build).** "below N" and "less than N" are an upper limit, "above N" and "more than N" a lower limit, when the whole range text is that phrase with an optional unit. All four are strict: N itself is outside, so "200" against "below 200" is High. It applies to plain numbers too. "Up to N" stays inclusive; "N or less" and similar are not matched. It needs **both** the status rule and the parser (`parse.ts` takes only signs today, so these texts store no bound); changing one alone does nothing for parsed reports. Until then "<50" beside "below 200" reads "Can't tell if High or Low".

## 2. Trends row (TR-1)
No new element and no new words. `trends-row-latest-`, `-status-`, `-last-` and the chips come from the newest result: "<50 mg/dL", "In range", "Last: 10 Jan 2026". `-count-` counts signed results too. A test with only signed results has a row like any other.

## 3. The test's page (TR-2)
Order per chart: `trend-summary-<n>`, then **the new lines**, then `trend-axis-unit-<n>` and the chart. Plain body text with the `info` icon, not an alert, read before the chart.

| Case | Id | Words (key) |
|---|---|---|
| The newest result of a test on this chart is signed | `trend-newest-<n>-<testKey>` | one test on the chart: "Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart." (`trends.newest.notDrawn`); two or more: "{{test}}. Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart." (`trends.newest.notDrawnFor`) |
| Signed results that are not the newest, and no line above on this chart | `trend-notdrawn-<n>` | "{{count}} result is not on the chart. To see it, press \"{{list}}\"." / "{{count}} results are not on the chart. To see them, press \"{{list}}\"." (`trends.notDrawn.count_one/_other`) |
| Signed results besides those named in the line above | `trend-notdrawn-<n>` | "{{count}} other result is not on the chart. To see it, press \"{{list}}\"." / "{{count}} other results are not on the chart. To see them, press \"{{list}}\"." (`trends.notDrawn.other_one/_other`) |
| No result of this chart can be drawn | `trend-nochart-<n>` | "These results can't be drawn on a chart. Here they are as a list." (`trends.notDrawn.all`). The table is shown at once; no chart, axis unit, band, legend, key, toggle, Earlier or Later |

- `{{list}}` is the button's own words, so they can't differ: `trends.chart.listToggle` "Show as list", Calm `listToggleCalm` "Show as a list". `trend-notdrawn-<n>` is not drawn while the list is shown: the rows are there, marked "Not on the chart".
- `{{result}}` is value, then unit when there is one: "<50 mg/dL". `{{date}}` as everywhere: "14 Jun 2026".
- `trend-summary-<n>` uses the newest result: "Ravi, LDL cholesterol: 7 results, latest <50 mg/dL, In range".
- A preset: a test that has only signed results joins the preset's charts with its own `trend-nochart-<n>` block under its name, so a preset never leaves a test out silently.
- "Add a test": a test with only signed results is listed and cannot be added: "Nothing to draw on a chart" (`trends.add.notDrawn`), as "Different unit" is shown today.
- Point details (TR-3) has no entry: there is no point. The list row carries its actions.

## 4. "Show as list"
One table, drawn and signed results together, in the table's present date order.
- Row `trend-row-<resultId>`: Date; Value "<50" with under it "Not on the chart" (`trend-row-nochart-<resultId>`, `trends.table.notDrawn`); Unit as printed; Status; Report range in the printed unit; Source: "See on report" (or "Source deleted"), and the correction button where `CORRECTIONS.md` puts it, as for any row.
- "Unverified", "Source deleted" and "Corrected" chips as for any row.

## 5. Home (B8)
**Which result the card shows.** The existing rule, now counting signed results:
1. The newest result of the test.
2. Except (clinical ruling, unchanged): a High or Low stays, with its own date, until a newer result is **judged** (High, Low or In range). A judged "<50" ends it; an unclear or no-range one does not. **On one day any High or Low counts** (the protected rule): if the newest judged day has a High or Low among its results, the card shows it, whatever the row ids.
3. When case 2 keeps an older High or Low and a newer result exists, **signed or a plain number the chart draws**, the card says so: `summary-newer-<testKey>`, under the date and change line: "Newer result: {{result}} on {{date}}, {{status}}." (`summary.newerResult`; for example "Newer result: 185 mg/dL on 14 Jun 2026, No range on report.").
4. Sections as today: High or Low in "Out of range" (a signed one too); everything else of the key tests in "Latest results", unclear included. Which tests can have a Home card does not change.

**A card with a signed result:** `summary-value-` "<50", `summary-unit-` the printed unit, status, `summary-range-` in the printed unit (also for unclear), date. No `summary-reported-`. It is a link: TR-2 has its list. `noTrend` stays only for a test whose page would be empty.

**Change since last time.** Shown only when the shown result and the one right before it are both drawn numbers in one unit. If either is signed, there is **no change line** and no icon: nothing is said, and the app does not reach back to an older number. "First result" only when the test has one result, signed ones counted.

**"Not shown" count.** A dated signed result of a test that has cards is now shown, so it leaves `notShownFlagged`.

**Nothing High or Low, but something unclear.** `summary-out-none` must not sound like an all-clear. When the newest result of one or more Home tests is unclear, it reads instead, for any count: "No High or Low in the latest results, but the app can't tell for {{count}} of them. See Trends." (`summary.outNoneUnclear`).

## 6. Screen reader
Visible text keeps the sign. Spoken text says it in words, on both platforms: `<` "under 50", `>` "over 50" (`trends.words.under`, `.over`), `<=` and `≤` "50 or under" (`trends.words.orUnder`), `>=` and `≥` "50 or over" (`trends.words.orOver`). On web, where a text holds a sign (summary line, new lines, table value), the visible string is hidden from the reader and a spoken copy is given; on Android `accessibilityLabel`.
- List row and table row: "14 Jun 2026, under 50 milligrams per decilitre, In range, report range under 100, not on the chart" (`trends.words.notDrawn`), then ", unverified", ", source deleted", ", corrected" when true.
- Card: the existing card name with the spoken value; with no change line it ends after the date; rule 5.3 adds ", newer result under 150 milligrams per decilitre on 14 Jun 2026, Can't tell if High or Low" (`summary.labelNewer`).
- The new lines on TR-2 are normal text, read in order after the summary; they are not live regions.

## 7. Sizes, 320 px and 200% text
- Everything wraps; nothing is cut, truncated or scrolled sideways for these lines. Sign and number are one unbreakable piece; the unit may go under it, as on cards today.
- "Can't tell if High or Low" wraps inside the status chip; the icon stays at the first line.
- The table already stacks below 768 and at 200%: "Not on the chart" sits under the value in the stacked row.
- Standard body 18 (`type.body`), Calm 22 (`type.calm.body`); card value sizes unchanged (36, Calm 44). No new colour. Calm "More tests" rows follow section 2.

## 8. New English (`en.json`)
| Key | English |
|---|---|
| `status.unclear` | Can't tell if High or Low |
| `trends.newest.notDrawn` | Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart. |
| `trends.newest.notDrawnFor` | {{test}}. Newest result: {{result}} on {{date}}, {{status}}. It is not on the chart. |
| `trends.notDrawn.count_one` / `_other` | {{count}} result is not on the chart. To see it, press "{{list}}". / {{count}} results are not on the chart. To see them, press "{{list}}". |
| `trends.notDrawn.other_one` / `_other` | {{count}} other result is not on the chart. To see it, press "{{list}}". / {{count}} other results are not on the chart. To see them, press "{{list}}". |
| `trends.notDrawn.all` | These results can't be drawn on a chart. Here they are as a list. |
| `trends.table.notDrawn` | Not on the chart |
| `trends.add.notDrawn` | Nothing to draw on a chart |
| `trends.words.orUnder` | {{value}} or under |
| `trends.words.orOver` | {{value}} or over |
| `trends.words.notDrawn` | not on the chart |
| `summary.newerResult` | Newer result: {{result}} on {{date}}, {{status}}. |
| `summary.labelNewer` | newer result {{result}} on {{date}}, {{status}} |
| `summary.outNoneUnclear` | No High or Low in the latest results, but the app can't tell for {{count}} of them. See Trends. |

Examples use made-up values. Doctor Mode, when built (S6-B1), follows rules 1 to 4.
