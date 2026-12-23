# S5-B7 plan-stage security requirements: Trends

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-B7 (STORY-026 AC4, 6, 8; STORY-027 AC1, 2; STORY-094 AC2; STORY-084
AC1, 3, 5). Needs S5-B6 (`chart_values`), S5-B4 (the person choice), S5-B1 (the disclaimer footer) and `chore/s5-deps-chart`. Builds on the
**ADR-011 draft** (`docs/adr/ADR-011-charts.md`, Proposed: our own SVG renderer, `react-native-svg` 15.16.0 on Android, nothing new on the web), the
S5-B6 note, and the slice 5-6 plan review (row S5-B7). Code read on `main` at `5a9b303`.

Every MUST is testable and blocks the merge. Risk: Medium. This is a read-only screen, but it shows health data for one chosen person and adds the first
chart dependency.

## 1. Assets and trust boundaries
Assets: the chart rows of one person (values, ranges, dates, statuses, "unverified" and "source deleted"); which markers are being looked at.
Boundaries:
- `chart_values` through PostgREST (RLS, POST body);
- the person choice (S5-B4: a hint, checked against the RLS list);
- the third-party draw layer on Android (`react-native-svg`, native code);
- the screen (screenshots, the recent-apps thumbnail, screen readers);
- on the web, the shared PC (memory only).

## 2. MUST rules
1. **One read path.** Trends reads values only through `rpc/chart_values` with POST and the marker list in the body (S5-B6 rule 2.2). Never
   `lab_values?...` with marker codes in a URL. No `raw_text`, `source_summary` or `bbox` reaches Trends.
2. **One person per chart.** The person comes from the S5-B4 controller's `resolve('trends')`. The request names that `profile_id` only, and the chart
   draws only rows whose `profile_id` equals it (defence in depth: a row for another id is dropped and logged as a registered code). Changing the person
   clears the old person's series from memory before the new request starts, so two people's values are never mixed on one axis, even for one render.
3. **Text, not HTML.** Every label, tooltip, legend and table cell is React text (`<text>`, `<Text>`, a table cell). Never `dangerouslySetInnerHTML`,
   `innerHTML`, `SvgXml` or an SVG string built from data. Marker names come from the dictionary and the catalogue, never from report text. Values are
   formatted numbers.
4. **ADR-011 rules 3 to 5:** the allowed `react-native-svg` imports only (the lint rule and the import-scan test), no network from the draw layer, no
   `<style>` element and no `'unsafe-inline'`. The web CSP stays as it is on `main`; any change to `_headers` is a review stop.
5. **Dependency pins:** `react-native-svg` exactly `15.16.0` (the version Expo 58.1.4 bundles), added in `chore/s5-deps-chart` with the licence list,
   `pnpm audit` and the APK size diff pasted. No other chart, Skia, Reanimated or gesture dependency arrives with S5-B7. If ADR-011 is accepted as
   option B, `d3-scale` and `d3-shape` come with exact pins and their licence list.
6. **No storage.** The web keeps series in memory only. No storage API, no `cache:` other than `no-store` for the RPC, no Blob or object URL for a chart
   image, and no "download chart" or "share chart" in this PR. Android caches nothing (OD-007's own-profile cache is slice 7).
7. **Screens:** the Trends screen and its "Show as table" view are in `SECURE_SCREENS` (FLAG_SECURE), in Standard, Calm and the Calm Trends tab. The
   S5-0b window check also covers the marker-details sheet.
8. **Logs:** registered codes and counts only. No marker code, value, unit, date, person id or point count per marker in any log, error, crash report
   or analytics. The error boundary shows a generic message (S5-0b).
9. **Disclaimer:** the `DisclaimerFooter` (S5-B1) is on Trends and on the table view (STORY-090 AC3).
10. **Unverified and source deleted** are always shown in shape and words, on the chart and in the table (STORY-026 AC5, STORY-084 AC1, 3, 5). A point
    that is both is drawn as unverified and labelled "Source deleted". A "source deleted" point has no "Open page" link (STORY-084 AC2, in S5-B10).

## 3. Tests the qa-lead writes
- **Unit (`packages/core`):** chart-geometry is pure (no `fetch`, timers or globals, with the stubbed globals), and drops a row whose `profile_id`
  differs from the requested one. Accessible names include "unverified" and "source deleted" where they apply.
- **Web unit:** a source scan of `apps/web/src/trends/**` finds no storage API, no `dangerouslySetInnerHTML` or `innerHTML`, no `console`, and no
  `rest/v1/lab_values`. A marker label holding `<img src=x onerror=...>` renders as text.
- **Mobile unit:** an import scan of `apps/mobile/src/trends/**` (and `packages/ui` if the draw layer lives there) finds only the allowed
  `react-native-svg` names (ADR-011 rule 4).
- **e2e web (`STORY-026-trend-chart.spec.ts`, `STORY-027-multi-marker.spec.ts`):**
  - Playwright records every request while the trend is open, and with a marker added. Only `rpc/chart_values` POSTs carry values, and no request URL
    holds a marker code;
  - no `securitypolicyviolation` event;
  - after the flow, the four storages hold nothing new;
  - switching the person from P_M to P_X never shows a P_M point after the switch (assert on the table view).
- **Mobile:** the FLAG_SECURE window check on Trends with the details sheet open; the Maestro flow for STORY-026 AC4 and STORY-027 AC1.
- **Log capture:** the trend flow on both apps with console spies finds no fixture marker name, value or date.

## 4. What I check at review
The ADR-011 decision as accepted, and that the code matches it: imports, pins, the licence list and audit output in the chore PR. The one read path, and
POST. Text-only rendering. The person filter and the clear on switch. `SECURE_SCREENS`. Logs. And that the web CSP is unchanged.
