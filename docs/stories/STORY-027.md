# STORY-027: Several markers on one trend chart, across many years

- Requirements: REQ-015 (several markers on one chart; cholesterol 2014-2026 on one chart)
- Platforms: Android app, web app
- Role: caregiver showing a doctor the whole lipid picture over 12 years
- Goal: put total cholesterol, HDL, LDL and triglycerides on one chart covering 2014 to 2026
- Reason: related markers are read together; flipping between charts loses the picture

## Acceptance criteria
"Done when" (PRD, part): **Cholesterol 2014-2026 on one chart.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given Fixture Parent has seeded total cholesterol, HDL and LDL values from 2014 to 2026, When the user opens the cholesterol trend and adds HDL and LDL, Then one chart shows three series spanning 2014 to 2026 with a legend naming each | `e2e/mobile/STORY-027-multi-marker.yaml` |
| AC-2 | UI-web | Same as AC-1 on the web | `e2e/web/STORY-027-multi-marker.spec.ts` |
| AC-3 | unit | Given three markers, When series are built, Then HDL, LDL and total cholesterol remain separate series (never merged, STORY-016) and each series keeps its own reference bands | `packages/core/test/STORY-027.multi-series.test.ts` |
| AC-4 | unit | Given a 12-year span, When the x-axis is built, Then every year from 2014 to 2026 is labelled and points are placed by date (uneven gaps preserved) | `packages/core/test/STORY-027.multi-series.test.ts` |
| AC-5 | unit | Given series are distinguished, When styled, Then each series differs by line pattern or point shape as well as colour | `packages/core/test/STORY-027.multi-series.test.ts` |
| AC-6 | unit | Given the user adds a marker whose canonical unit differs from the chart's (e.g. HbA1c % to a mg/dL chart), When added, Then behaviour follows Q13 (working interpretation: refused with a message, never plotted on a shared axis) | `packages/core/test/STORY-027.multi-series.test.ts` |
| AC-7 | unit | Given the maximum series count in the chart config, When the user tries to add one more, Then it is refused with a message | `packages/core/test/STORY-027.multi-series.test.ts` |

## Edge cases
- Empty: an added marker with no values - legend says "No results".
- Error: as STORY-026.
- Offline: own profile only.
- Permissions: all roles.
- Older user in Calm Mode: preset "Cholesterol" chart (lipids together) offered as one tap; adding markers is under "More".
- Doctor: Doctor Mode shows the preset multi-marker charts read-only.
- Reference bands of several series would overlap: bands shown for the series the user selects (tap legend) - working interpretation in Q13.

## Out of scope
Comparing two people on one chart (not in the PRD).
