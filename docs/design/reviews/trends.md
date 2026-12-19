# Design review: Trends (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/trends.md` and `docs/design/web/trends.md`, against REQ-015, REQ-028 and REQ-032, tokens sections 3 and 4,
and STORY-026, 027, 084 and 094.

## Verdict: APPROVE (0 blocking, 8 non-blocking)

## Walkthrough: a 70-year-old looking at cholesterol since 2014 (Android, Calm)
1. Trends tab: large preset cards "Cholesterol", "Sugar", "Thyroid". She taps "Cholesterol".
2. TR-2: the summary line in words; the chart opens at the latest results; four lines, each with its name at the end of the line, a different pattern, and a shaded range with dashed edges and the label "Report range ...". High points are up triangles, Low points down triangles, unverified points hollow.
3. "Earlier" and "Later" (64 dp) move back through the years. No swipe is needed.
4. She taps a point: a sheet with the date, value, "High", the range, and "See on report". She can follow it to the page.
5. Nothing on the screen says "better" or "worse". The disclaimer is at the bottom.
She can do this alone. Four lines are a lot for her, but each one is named on the line itself.

## Findings (all non-blocking)
1. **Both platforms, points with no range on the report.** The spec says "no band, text 'No range on report' beside that point", but the token table gives no marker shape for that state. A circle would read as "In range", which misleads. This follows from tokens-and-navigation, finding 1 (blocking there): once the token is defined, use it here.
2. **Both platforms, multi-test chart band.** With four series, which band is shown by default? "Legend entry is a button that selects the series (its band is shown)" leaves the default undefined. State it, for example "the first series is selected; the band label names the test". Hurts: anyone reading which range applies.
3. **Both platforms, "Sugar" preset.** It "opens TR-2 with those tests" but glucose and HbA1c "are shown as two charts". The two-chart layout of TR-2 (stacked, each with its own heading and summary) is not drawn. Draw it before build.
4. **Both platforms, converted units (STORY-094).** Points are drawn in the normalised unit with "Reported as 3.7 mmol/L". The band and its label "Report range ... mg/dL" must say whether the band is converted too and how the label shows the printed range. The rule says "as printed, never ours", so show the printed range in the tooltip as well.
5. **Both platforms, D4 (scrolling at 56 dp per year vs labelling every second year).** Scrolling is approved: it meets STORY-027 AC-4 and has the button alternative.
6. **Web, keyboard model inside the chart (roving tabindex, arrows within and across series).** Approved as a proposal, subject to the screen-reader trial the spec asks for. The "Show as list" table remains the guaranteed path.
7. **Web, T-5 chart size tokens.** Approved. The mobile-designer adds them to the tokens.
8. **Both platforms, more than four series.** The limit of eight is fine. A ninth is refused with a plain message. Approved.

## Consistency check
The encodings are the same on both platforms (shape, hollow, badge, pattern, direct label, words). The keys match. The web draws more years without scrolling at 1280, which adds room, not features. Calm keeps the same encodings at larger sizes.

## Accessibility check
"Show as list" is a real table, the summary line is the accessible description, colour is never the only cue, series contrast is at least 4.5:1 on the surface and at least 3:1 on the band (I recomputed series1 on the band at 3.92 and series2 at 4.21), the web uses SVG with real text, and there is no animation. Pass.
