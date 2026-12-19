# STORY-017: Convert units (mg/dL by default) and attach LOINC codes

- Requirements: REQ-009 (unit conversion, LOINC codes); cross-cutting "mg/dL default"
- Platforms: shared core
- Role: caregiver whose older reports from another lab use mmol/L
- Goal: values in different units chart together in the family's default units, with the original kept
- Reason: a trend line is meaningless if one point is mmol/L and the next is mg/dL

## Acceptance criteria
| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given each conversion in the dictionary (e.g. total cholesterol mmol/L to mg/dL, glucose mmol/L to mg/dL), When a value is converted, Then the result equals the dictionary's cited factor applied, rounded as the dictionary states; conversion factors exist only in the dictionary file | `packages/core/test/STORY-017.unit-conversion.test.ts` |
| AC-2 | unit | Given a value in a unit with no conversion to the marker's canonical unit, When normalised, Then normalised value is null, the original is kept, and the value is routed to review | `packages/core/test/STORY-017.unit-conversion.test.ts` |
| AC-3 | unit | Given a value converted from mmol/L, When stored, Then original value and unit are kept unchanged and the normalised value and unit are added | `packages/core/test/STORY-017.unit-conversion.test.ts` |
| AC-4 | unit | Given unit spellings "mg/dl", "mg/dL", "mg %", "mg per dl", When parsed, Then all are recognised as the same unit only where the dictionary lists them as equivalent | `packages/core/test/STORY-017.unit-parse.test.ts` |
| AC-5 | unit | Given every marker in the dictionary that has a LOINC code, When its values are produced, Then the LOINC code from the dictionary is attached; markers without a cited code carry none (never invented) | `packages/core/test/STORY-017.loinc.test.ts` |
| AC-6 | unit | Given a reference range printed in mmol/L, When normalised, Then the range is converted with the same factor so the band and value stay consistent on charts | `packages/core/test/STORY-017.unit-conversion.test.ts` |
| AC-7 | golden | Given fixtures with SI units, When extracted, Then normalised values equal `expected.json` normalised values | `packages/core/test/golden/STORY-017.units.test.ts` |

## Edge cases
- Empty: unitless results (e.g. "Nil", ratios) - no conversion; kept as printed.
- Error: ambiguous unit text - unrecognised, value to review.
- Offline: conversions ship with the app.
- Permissions: not applicable.
- Older user / doctor: charts and summary show the default unit; the original unit is visible on the value detail and source page.

## Out of scope
User-selectable unit preference (only mg/dL default is in scope); dictionary content (clinical-data-specialist).
