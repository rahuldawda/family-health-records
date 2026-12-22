# STORY-107: A range line on each value, and value rows that read at a glance

- **Role:** a parent who wants to see, without reading numbers twice, whether a result sits inside the range printed on that report; a caregiver checking values; a doctor with 30 seconds looking at the Home summary.
- **Goal:** each value row shows the name, the value, its status pill, a small line that places the value against that report's own printed range, the range in words, and the change since last time, laid out the same way everywhere.
- **Reason:** OD-034 (22 Dec 2026): direction C, "Clear range", "a range line on each value". Spec: `docs/design/tokens.md` 4.3 (range line, position rule, when no line is drawn) and 4.2; `docs/design/c-layout-components.md` rows 13, 14 and 15.
- **Linked:** OD-034, REQ-015 (the report's own range), REQ-016 (health summary, readable at arm's length), REQ-028, REQ-032 (source deleted), REQ-027 (Calm sizes); STORY-026, 027 (trends), STORY-028 (summary), STORY-014 (VR-2 review), STORY-025 and S5-B9 (DF-3 report values), STORY-084 (source deleted), STORY-106 (pills). Principle in PRD: "no interpretation of anyone's values".
- **Slice:** not placed yet; the team lead places it. PR C6 in `docs/design/c-layout-components.md` section 2. Needs STORY-104 (C3), STORY-106 (C5) and the slice 5 screens that show values (S5-A11, S5-B7, S5-B8, S5-B9) merged. **Release:** v1. Pending C-Q2 (clinical sign-off of the range line) and C-Q4.
- **Size:** one PR (C6): `rangeLineLayout` in `packages/core`, one `RangeLine.tsx` per app, and the value rows on Home, Trends (TR-1, TR-2 layout), VR-2 and DF-3.

## Acceptance criteria
1. **Position, both limits. Given** a printed range with numeric `low < high`, `w = high - low`, and a numeric value, **then** `rangeLineLayout` returns an axis from `low - w` to `high + w`, extended on the value's side to the value plus `0.1 w` when the value lies outside it, with linear positions for the range segment and the marker. **Given** a value exactly on `low` or `high`, **then** the marker is inside the segment. *(unit: `packages/core/test/STORY-107.range-line-layout.test.ts`)*
2. **Position, one limit. Given** an upper limit only ("Under 200"), **then** with `s = max(0.5 x |high|, 1.25 x |value - high|)` the axis runs from `high - 2s` to `high + s` and the segment starts open at the left end (no left edge). **Given** a lower limit only ("Above 40"), **then** the mirror: axis `low - s` to `low + 2s`, segment open on the right. *(unit: same file)*
3. **No line when it could mislead. Given** any of these, **then** `rangeLineLayout` returns "no line" and the row shows only the words ("Range on report ..." or "No range on report"): no printed range; the value or a limit is not a plain number (for example "<0.5" or "Positive"); `low >= high`; the range's unit differs from the value's unit; the status is No range; the status and the position disagree (for example a printed flag "High" with the number inside the printed range). *(unit: same file, one case per condition)*
4. **Never contradicts the word. Given** generated combinations of value, range and status (at least 1,000 cases, fixed seed), **whenever** a line is returned, **then** the marker lies inside the segment for In range, above it for High and below it for Low. *(unit: same file, property test)*
5. **How it looks. Given** a drawn line, **then** it is 24 tall (Calm 32) and does not scale with the font size; the track is `outline` (2 dp, Calm 3 dp) across the row; the segment is `chartBandFill` with an `outline` edge; the marker is a circle for In range, a triangle up for High and a triangle down for Low, in the status `fg` with a 2 dp `surfaceContainer` ring; an Unverified value's marker is hollow (2.5 dp outline). *(UI-web: `apps/web/test/STORY-107.range-line.test.tsx`; UI-mobile: `apps/mobile/test/STORY-107.range-line.test.tsx`)*
6. **Hidden and not a target. Given** a drawn line, **then** it is hidden from screen readers (the row's label already reads value, status and range, STORY-074 AC3) and cannot be focused or tapped on its own; the row is the target. *(UI-web and UI-mobile: same files)*
7. **Where it shows. Given** Home value rows, TR-1 test rows, the VR-2 "Read as" block and DF-3 value rows, **then** each value row shows, in order: name, value (tabular figures), status pill, range line (when AC3 allows), range text, and change since the last result (no words such as "better" or "worse", STORY-028 AC2). **Given** Doctor Mode, print, the emergency card or the TR-2 chart, **then** no range line is drawn. *(UI-web: `apps/web/test/STORY-107.value-rows.test.tsx`; UI-mobile: `apps/mobile/test/STORY-107.value-rows.test.tsx`)*
8. **Trend and Values to check. Given** TR-2 and the Values to check screen (S5-A11), **then** the latest value uses `type.hero` (Calm `type.calm.hero`), the chart sits in a group (STORY-104 AC2), and the VR-2 layout matches tokens.md and c-layout-components.md row 15; existing STORY-026, 027 and 014 tests pass unchanged. *(UI-web and UI-mobile: value-rows files above; existing suites)*
9. **Source deleted. Given** a confirmed value whose source was deleted (REQ-032), **then** its row still shows its range line by its range state and shows "Source deleted" as STORY-084 requires; how the two statuses appear together in the row is pending C-Q4. *(UI-web and UI-mobile: value-rows files above)*
10. **Readable at 200% and in every set. Given** Home with seeded, fictional values (in range, high, low, unverified, no range, source deleted) at 200% text on a 360-wide screen, in each of the four sets, Standard and Calm, **then** no value, word or range is truncated, the pill moves to its own line when needed, and axe reports no violations (web). *(e2e: `e2e/web/STORY-107-value-rows.spec.ts`; UI-mobile: `e2e/mobile/STORY-107-value-rows.yaml`)*

## Edge cases
- Empty: no values yet shows today's empty text; there is no line without a value.
- Error: a value whose range cannot be read follows AC3 (words only).
- Offline: the rows use whatever values are already shown; the line needs no data beyond the row's own value and range.
- Permissions: every role sees the same rows for the profiles it can view.
- Older user: the Calm line is taller with a larger marker (AC5); the words still carry the meaning.
- Doctor: Doctor Mode has no range line (AC7) and is v1.1; on Home the line agrees with the word (AC4).
- A report's range changed between reports: each row uses its own report's range, never another report's or a textbook range (REQ-015, A-Q11).
- Right-to-left layouts: none in v1; the line would mirror if one is added (tokens.md 4.3).

## Out of scope
- Any range that is not printed on the report, any "how far out of range" wording, and any advice.
- The chart's reference band (STORY-026) and Doctor Mode (v1.1).
- New value screens: this story changes the layout of screens built by the slice 5 stories.
