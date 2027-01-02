# STORY-028: Health summary: latest key values, out of range, change since last test

- Requirements: REQ-016
- Platforms: Android app, web app
- Role: parent glancing at their own phone; caregiver checking a parent
- Goal: one screen with each key marker's latest value, whether it is outside the report's range, and the change since the previous test
- Reason: the summary answers "how are my numbers?" without reading reports, while making no interpretation

## Acceptance criteria
"Done when" (PRD): **Readable at arm's length.** (Numeric proxy pending Q14.)

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given the key-marker list in config (pending Q14) and a person's chart-eligible values, When the summary is built, Then for each key marker with values it shows the latest value, unit, date, and the printed range | `packages/core/test/STORY-028.summary-build.test.ts` |
| AC-2 | unit | Given latest LDL 130 mg/dL and previous 145 mg/dL, When the change is computed, Then it is shown as "-15 mg/dL since <previous date>" with a down arrow and no words such as "better" or "worse". On the web in Standard (STORY-133) the sentence is in what a screen reader hears of the row, and the chart beside the list shows the change; Calm shows it in words | `packages/core/test/STORY-028.summary-build.test.ts` |
| AC-3 | unit | Given a marker with only one value, When built, Then no change is shown ("First result") | `packages/core/test/STORY-028.summary-build.test.ts` |
| AC-4 | unit | Given latest values out of range, When the summary is built, Then an "Out of range" section lists them first, each with icon, colour and the word "High" or "Low" | `packages/core/test/STORY-028.summary-build.test.ts` |
| AC-5 | UI-mobile | Given seeded data, When the summary is shown on a 360 dp-wide screen, Then the value text uses the summary value type token (minimum size from `docs/design/tokens.md`, pending Q14) and no value text is truncated or ellipsised | `e2e/mobile/STORY-028-health-summary.yaml` |
| AC-6 | UI-web | Given seeded data, When the summary page is shown at 200% browser zoom, Then all values remain visible without horizontal scrolling and axe reports no contrast violations | `e2e/web/STORY-028-health-summary.spec.ts` |
| AC-7 | unit | Given pending (unreviewed) values, When the summary is built, Then they are excluded; `auto_accepted` values show the "unverified" mark | `packages/core/test/STORY-028.summary-build.test.ts` |
| AC-8 | UI-mobile | Given a summary value, When tapped, Then the trend (STORY-026) and the source page (STORY-015) are one tap away. On the web in Standard (STORY-133 AC31) the way to the page is the date, an underlined link spoken as "See on report: ...": on a laptop in the large part beside the list, one press; on a phone on the page of the test, two taps | `e2e/mobile/STORY-028-health-summary.yaml` |

## Edge cases
- Empty: no values - "No results yet" and, for users who may upload, "Add a report".
- Error: load fails - message.
- Offline: own profile from the cache.
- Permissions: every role sees every profile's summary.
- Different units between latest and previous: change computed on normalised values only; if either has no normalised value, no change shown.
- Older user in Calm Mode: this is the Home tab content; only the out-of-range section and key values, very large type.
- Doctor: Doctor Mode opens on this summary (STORY-030).
- No advice: no recommendations, no explanations of what a value means.

## Out of scope
Plain-language explanations (REQ-106); vitals (REQ-105).
