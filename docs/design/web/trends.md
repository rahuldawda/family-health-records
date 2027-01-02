# Web flow: trends (larger charts)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/trends.md` (TR-1 to TR-4; copy and keys `m.trends.*` unchanged; the app never says whether a trend is good or bad). Chart tokens: `docs/design/tokens.md` section 4 (series colours, line patterns, band, markers) and section 3 (status). Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.trends.*`.
Stories: STORY-026 (AC-6 web: confirmed, unverified and out-of-range points visibly distinct, legend in words), STORY-027 (AC-2 web), STORY-084, STORY-015, STORY-074, STORY-094, STORY-017, STORY-090, STORY-028.

Desktop adds room: a larger chart that shows more years without scrolling, and room for the legend and point details beside it. All encodings (shape, hollow, badge, pattern, direct label, words) are the same as mobile and are never replaced by hover or colour.

## Screens

TR-1 Trends (list), TR-2 Trend (chart), TR-3 Point details (panel or dialog), TR-4 Add a test (dialog).

### TR-1 Trends
Regions: person button; search field "Find a test"; presets row (Cholesterol, Sugar, Thyroid); list "Tests with results" grouped by plain headings; each row: test name, "<n> results", latest value and unit, status triple, "Last: 14 Jun 2026"; disclaimer footer.

| Width | Layout |
|---|---|
| 360 | As mobile: presets as three wrapping 72 px buttons, rows 72 px |
| 768 | Presets in a row; the list as a table (Test, Results, Latest, Status, Last) with the test name as the link; group headings are `h2` |
| 1280 | Same table, 56rem; presets in a row above. Calm: presets only as large cards (up to 4 across), "More tests" opens the full list |

### TR-2 Trend (title = the test name)
Regions, in this order (Decision 13 of S5-B7, 22 Dec 2026: the chart comes right after the summary line): h1; text summary line ("LDL cholesterol: 6 results, latest 142 mg/dL, High", the same sentence is the chart's accessible description); the chart; band label ("Report range 150 to 199 mg/dL", with "Range on report changed on 14 Jun 2022" where it did); the legend; buttons "Show as list", "Add a test" (standard), "Earlier", "Later"; the key row; disclaimer footer. The full id list is in `docs/design/contracts/S5-B7.md` section 2.

| Width | Chart size and layout |
|---|---|
| 360 | Chart height at least 280 px, scrolls horizontally at 56 px per year (as mobile; 13 years from 2014 to 2026 is about 730 px wide), value axis fixed at the left, opens at the latest results; "Earlier" and "Later" 48 px buttons. Legend below. Point details open as a bottom-aligned dialog |
| 768 | Chart height 360 px, the width of the 48rem column (about 700 px); the horizontal scroll rule stays at 56 px per year, but 12 years or fewer fit without scrolling. Legend below the chart, two columns. Point details open as a dialog |
| 1280 | Chart height 420 px: the year slot is the larger of 56 px and (plot width divided by the number of years). Standard (sidebar about 8.5rem): the plot is about 794 px, so 2014 to 2026 (13 years) is drawn in full with no scrolling at about 61 px per year, and "Earlier" and "Later" are then not rendered because there is nothing to scroll; more than 14 years scroll and the two buttons appear again. Calm (sidebar about 11rem, one column): the plot is about 470 px, about 7 years at a time; more scroll, with the two buttons; the legend stands below. The chart takes the wide column; a right column (14rem) holds, in this order and after the chart in the DOM, the legend (one row per series with swatch, pattern line, name), the buttons and the point details panel; the fixed key row follows. Point details open in a panel under the legend and the buttons (not a dialog), so the chart stays visible; it is a `region` labelled "Point details" and focus moves into it when a point is activated |

Axis text and direct labels are at least 16 px (tokens 5.2; Calm 20 px), `color.onSurface`; value axis labels carry the unit once ("mg/dL"). Every year from the first to the last result is labelled (STORY-027 AC-4); at 1280 labelled once per year on the axis, "D MMM" on tick text for the points' tooltips. Lines 3 px with patterns solid, dashed (8 dash, 4 gap), dotted (2, 4), dash-dot; direct label at the line end with a swatch; reference band `chart.band.fill` with dashed `chart.band.edge` limits and the label, drawn per report as steps, each step labelled with its date; no range: no band and the words "No range on report" beside the point; markers at least 12 px, 48 px invisible hit area (24 px minimum at 1280 with a mouse is allowed by WCAG 2.5.8, but we keep 48 so one component serves all widths); circle in range, triangle up High, triangle down Low, hollow Unverified with a dashed line into the point, 16 px `link_off` badge for Source deleted. Several results on one date: all drawn, offset 8 px, not joined; a click on the stack opens the details with all of them. No animation, no draw-in. Different units cannot share a chart (refusal text as mobile). At most 4 tests on one chart (Decision 12 of S5-B7, 21 Dec 2026).
Drawn values: confirmed solid; auto-read digital values hollow "Unverified"; pending and rejected values never (OD-006, decided).
Rendering: SVG (not canvas) so the browser's zoom, text scaling, high-contrast mode and the accessibility tree work; chart text is real text; print uses the same SVG in black and white (pattern, shape and words carry meaning).

### Hover, focus and click (web only differences, same content)
- Hover on a point shows a tooltip with the TR-3 content summary (date, value, unit, status word, "Unverified", "Source deleted"); the pointer can move into the tooltip without it closing; Escape dismisses it (WCAG 1.4.13). Hover never opens anything that click cannot.
- Click or Enter on a point (or on the stack) opens the point details (TR-3): per result a card with date, value (`type.value`), unit, status triple, "Report range 150 to 199 mg/dL", lab or hospital, chips "Unverified" and/or "Source deleted", and the main button "See on report" (replaced by "Source deleted. The report is gone; this value stays." when the source is deleted). "Close" button (48 px); Escape also closes; focus returns to the point.
- Legend entries are buttons: activating one selects the series and shows its band (STORY-027 Q13). Default: the first series is selected and the band label names its test ("LDL cholesterol: report range 150 to 199 mg/dL"); with several tests the band of the selected series only is drawn.
- "No range on report": a point from a report without a printed range uses the marker shape and `status.noRange` icon, colour and word defined in the tokens (not a circle), and no band is drawn for it. Until the tokens are updated the web follows the mobile-designer's names (`status.noRange`, chart marker for no range).
- Converted units (STORY-094): points are drawn in the default unit; the tooltip shows "Reported as 3.7 mmol/L" and the range as printed on that report; the band label says whether the band is converted ("Report range 150 to 199 mg/dL, converted from the printed 3.9 to 5.2 mmol/L").
- "Sugar" preset: two charts stacked on the page (fasting glucose, then HbA1c), each with its own h2, summary line, legend and "Show as list"; they do not share an axis because the units differ (design-manager trends finding 3).

### TR-4 Add a test
Dialog with a search field and a list of tests with results for this person; tests with another unit are listed disabled with "Different unit". Main "Add". At 4 tests: "You can show up to 4 tests on one chart" (Decision 12 of S5-B7, 21 Dec 2026: the maximum is 4).

## Keyboard flow and focus order
- Order (Decision 13 of S5-B7, 22 Dec 2026): h1, summary line (not focusable), the scroll region (a Tab stop only when the chart scrolls), the chart (one Tab stop, role `group` with the summary line as its label), legend buttons, "Show as list", "Add a test" (Calm "More"), "Earlier", "Later" (when present), footer; the band label and the key row are text, not stops. The visual order is the same, so the chart is on the first screen and tab order and reading order agree.
- Inside the chart (roving tabindex): Left and Right arrow move to the previous or next point of the current series in date order; Up and Down arrow switch to the same date in the previous or next series; Home and End go to the first and last point; Enter or Space opens the point details; Escape closes tooltip or details. Each point's accessible name is the sentence read by "Show as list": "14 Jun 2026, 142 milligrams per decilitre, High, report range 150 to 199, unverified" (plus "source deleted" when true). This is the keyboard equivalent of tapping a point and adds no function.
- "Show as list": a toggle button (`aria-pressed`) that swaps the chart region for a real table (columns Date, Value, Unit, Status, Report range, Source) with a "See on report" link per row. Screen-reader users get the table by default through the same button, and the page remembers the choice only for the tab session (in memory).
- Focus ring on the focused marker: a 3 px `color.primary` ring around the marker with a 1 px surface gap, plus the tooltip appears on keyboard focus too (not only hover).
- No pan or zoom by mouse wheel or drag; the chart scroll is by the buttons and the browser's own horizontal scrollbar on the labelled region (which is focusable with `tabindex="0"` when it scrolls).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | TR-1: "No results yet" and, for adders, "Add a report". TR-2 with no values: "No results for <test> yet". A test added with no values: legend says "No results" |
| Loading | Chart area shows an outline and the words "Loading results..." (no draw-in animation); legend and buttons appear at once |
| Error | `common.loadFailed` and "Try again" in the chart area; "Show as list" is disabled with the reason "Needs data" when there are no rows to show |
| Offline | Banner `w.common.offlineBanner`. The chart already drawn stays (in memory); "Add a test" and "See on report" show "Needs a connection"; a reload shows the browser's offline page. No "saved copy" (nothing is stored on web) |
| Locked | Not applicable (no web app lock; calm-mode.md W-5) |
| No permission | All roles view every person's trends; no editing exists. "See on report" allowed for all. Hidden: nothing |

## Calm Mode on web
Presets as large cards; chart 360 px high at 768 and 1280 (320 px at 360), labels 20 px, values 44 px in the point details, markers 16 px with 56 px hit areas, shapes unchanged. The legend has the words in full. "Add a test" sits under "More". "Show as a list" button; "Earlier" and "Later" are 64 px buttons and are shown only when the chart scrolls. At 1280 Calm keeps a single column (legend under the chart, details in a dialog).

## Zoom, motion, colour
- 200% zoom: a 1280 window becomes about 640 px: the 360 layout; the chart region scrolls horizontally inside itself (the allowed exception for charts, labelled "Chart, scrolls sideways" with the Earlier and Later buttons); no page-level horizontal scroll. Text on the chart scales with the browser (it is real text in rem-based SVG).
- Reduced motion: nothing animates; tooltips appear without fade.
- Dark mode and forced-colors: series colours per tokens (checked against `color.surface` and the band); in forced-colors mode lines use `CanvasText` with the patterns and shapes carrying identity.
- Print: charts print black on white with patterns; not part of the visit summary page except the small key-trend lines (see `visit-summary.md`).

## Token change proposals from this file
- T-5: a chart size token set for web: `chart.height.sm` 280, `md` 360, `lg` 420 (Calm 320, 360, 360), `chart.yearSlot.min` 56 (already stated in the mobile spec, not a token yet).

## Open points
- D1 to D4 as mobile. Web adds: the arrow-key model inside the chart is my proposal; design-manager and web-qa to try it with a screen reader.
