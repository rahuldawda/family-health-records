# STORY-016: Match marker names, synonyms and misspellings without merging different markers

- Requirements: REQ-009 (synonyms, misspellings)
- Platforms: shared core (`packages/core/src/markers/`, content from `docs/clinical/dictionary-v0.json`)
- Role: caregiver comparing reports from different labs over 12 years
- Goal: the same test printed under different names becomes one marker; different tests never become one
- Reason: labs name tests differently; a merged HDL and LDL line would be dangerously wrong

## Acceptance criteria
"Done when" (PRD): **"TG" and "Triglyceride" chart as one marker; HDL/LDL/total cholesterol never merge; vitamin D2/D3 and free T3/T4 stay apart.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given raw names "TG", "Triglyceride", "Triglycerides", "TRIGLYCERIDES, SERUM", When matched, Then all map to the same marker_code | `packages/core/test/STORY-016.marker-matching.test.ts` |
| AC-2 | unit | Given "HDL Cholesterol", "LDL Cholesterol", "Total Cholesterol", "Cholesterol", "VLDL", "Non-HDL Cholesterol", When matched, Then HDL, LDL and total cholesterol get three different marker_codes, and no fuzzy match moves a name from one to another (e.g. "HDL Cholestrol" stays HDL, never total) | `packages/core/test/STORY-016.marker-matching.test.ts` |
| AC-3 | unit | Given "Vitamin D2", "Vitamin D3", "25-OH Vitamin D (Total)", When matched, Then D2 and D3 get different marker_codes from each other and from total 25-OH vitamin D | `packages/core/test/STORY-016.marker-matching.test.ts` |
| AC-4 | unit | Given "Free T3", "FT3", "Free T4", "FT4", "T3 Total", "T4 Total", When matched, Then free T3, free T4, total T3 and total T4 are four different marker_codes | `packages/core/test/STORY-016.marker-matching.test.ts` |
| AC-5 | unit | Given every misspelling listed in the dictionary (e.g. "Triglycride"), When matched, Then it maps to its marker; given a name within edit distance of two different markers, Then it is unmatched (marker_code null) rather than guessed | `packages/core/test/STORY-016.marker-matching.test.ts` |
| AC-6 | unit | Given the dictionary file, When validated against its schema, Then every marker has a unique code, every synonym belongs to exactly one marker, and every fact has a citation | `packages/core/test/STORY-016.dictionary-schema.test.ts` |
| AC-7 | golden | Given every fixture, When extracted, Then every expected marker_code in `expected.json` is matched, and no value is matched to a code listed in the fixture's "must not merge" pairs | `packages/core/test/golden/STORY-016.marker-matching.test.ts` |
| AC-8 | integration | Given a "TG" value from 2016 and a "Triglyceride" value from 2024 for one person, When the trend data is built, Then both are points on one series | `packages/core/test/STORY-016.series-merge.test.ts` |

## Edge cases
- Empty: unknown name - kept, unmatched, goes to review (STORY-013).
- Error: dictionary fails to load - extraction marks all values unmatched (fail safe).
- Offline: dictionary ships with the app.
- Permissions: not applicable (shared logic).
- Older user / doctor: marker names shown use the dictionary's display name, one name per marker everywhere.

## Out of scope
Units (STORY-017), context rules (STORY-018), Hindi names (REQ-102), plain-language explanations (REQ-106).
