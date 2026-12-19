# STORY-026: Trend chart for one marker with the report's own reference band

- Requirements: REQ-015 (trend chart per marker with the report's own reference band; out-of-range marked; several tests on one day; unverified distinct)
- Platforms: Android app, web app
- Role: parent and caregiver watching cholesterol or HbA1c over years
- Goal: one marker's values over time, with each report's printed range, out-of-range points clearly marked
- Reason: trends across years are invisible on paper; the printed range keeps the app from interpreting values

## Acceptance criteria
"Done when" (PRD, part): **out-of-range points marked; several tests on one day all shown; unverified values visibly distinct.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given values with printed ranges 0-150 (2016) and 0-160 (2022), When the chart series is built, Then each point carries its own report's band, and the band drawn changes at 2022; no band is drawn for a point whose report printed no range | `packages/core/test/STORY-026.trend-series.test.ts` |
| AC-2 | unit | Given a point flagged out of range (rule pending Q11), When the series is built, Then it is marked high or low, and the mark is carried by shape/icon and text label as well as colour | `packages/core/test/STORY-026.trend-series.test.ts` |
| AC-3 | unit | Given two values of the same marker on the same day (from two reports or the same report), When the series is built, Then both points are present, neither is averaged or dropped | `packages/core/test/STORY-026.trend-series.test.ts` |
| AC-4 | UI-mobile | Given seeded data with two same-day glucose values, When the chart is shown and the user taps that day, Then both values are listed with their sources | `e2e/mobile/STORY-026-trend-chart.yaml` |
| AC-5 | unit | Given points that are chart-eligible but with verification_status = `auto_accepted` (not confirmed by a person), When the series is built, Then they carry an "unverified" style distinct from confirmed points (different marker shape and a legend entry), not colour alone | `packages/core/test/STORY-026.trend-series.test.ts` |
| AC-6 | UI-web | Given seeded data, When the trend for triglycerides is opened, Then confirmed, unverified and out-of-range points are visibly distinct and the legend explains each in words | `e2e/web/STORY-026-trend-chart.spec.ts` |
| AC-7 | unit | Given values in different original units, When charted, Then the normalised values and the default unit (mg/dL where applicable) are used (STORY-017) | `packages/core/test/STORY-026.trend-series.test.ts` |
| AC-8 | UI-mobile | Given a chart, When read with the screen reader, Then a text alternative lists each point's date, value, unit and range status in words | `e2e/mobile/STORY-026-trend-chart.yaml` |

## Edge cases
- Empty: no values for this marker - "No results for <marker> yet".
- One value only: single point with its band; no line.
- Error: load fails - message, "Try again".
- Offline: own profile's trends from the cache; others need a connection.
- Permissions: every role views every profile's trends.
- Source deleted values (REQ-032, other analyst): shown with that label.
- Older user in Calm Mode: this is the Trends tab; large points, words "High"/"Low"/"In range".
- Doctor: same chart in Doctor Mode, large type, read-only (STORY-030).
- No interpretation: no text such as "improving" or "worse" anywhere on the chart.

## Out of scope
Several markers on one chart (STORY-027); population or lab-independent ranges (never).
