# STORY-018: Context-aware marker matching by panel and specimen

- Requirements: REQ-009 (context-aware matching: panel, specimen)
- Platforms: shared core
- Role: caregiver uploading reports that contain both blood and urine sections
- Goal: a name like "Glucose" or "Protein" is matched to the right marker using the section and specimen it sits under
- Reason: urine glucose and blood glucose are different tests; charting them together is wrong

## Acceptance criteria
| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given a row "Glucose" under a section headed "URINE ROUTINE" (or specimen "Urine"), When matched, Then it maps to the urine glucose marker; under "FASTING BLOOD SUGAR" / specimen "Serum/Plasma", it maps to the blood glucose (fasting) marker as the dictionary's context rules state | `packages/core/test/STORY-018.context-matching.test.ts` |
| AC-2 | unit | Given a row "Protein" under "LIVER FUNCTION TEST", When matched, Then it maps to serum total protein; under "URINE ROUTINE", to urine protein | `packages/core/test/STORY-018.context-matching.test.ts` |
| AC-3 | unit | Given an ambiguous name with no section or specimen found, When matched, Then marker_code is null and the value goes to review (never guessed) | `packages/core/test/STORY-018.context-matching.test.ts` |
| AC-4 | unit | Given every context rule in the dictionary, When the rule set is validated, Then each rule names its panel/specimen triggers, its target marker, and a citation | `packages/core/test/STORY-018.context-rules-schema.test.ts` |
| AC-5 | golden | Given fixtures that combine blood and urine sections (from the clinical fixtures set), When extracted, Then every value matches its expected marker_code | `packages/core/test/golden/STORY-018.context-matching.test.ts` |
| AC-6 | unit | Given a section header continues onto the next page without being repeated, When matched, Then the context carries over until a new section header appears | `packages/core/test/STORY-018.context-matching.test.ts` |

## Edge cases
- Empty: report with no headers - only unambiguous names are matched.
- Error: conflicting cues (section says urine, row says serum) - unmatched, to review.
- Offline / permissions: not applicable (shared logic on device).
- Older user / doctor: marker display names make the specimen visible (e.g. "Glucose (urine)").

## Out of scope
Dictionary content and rule wording (clinical-data-specialist).
