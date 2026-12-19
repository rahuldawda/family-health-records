# STORY-031: Build the one-page visit summary content

- Requirements: REQ-018 (identifiers, allergies, medicines, out-of-range values, key trends)
- Platforms: shared core (content), used by Android and web
- Role: caregiver preparing for a parent's doctor visit
- Goal: one summary with who the person is, allergies, current medicines, out-of-range values and key trends
- Reason: the doctor gets the essentials on paper to keep, without needing the app

## Acceptance criteria
| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given a person's data, When the visit summary model is built, Then it has sections in this order: identifiers, allergies, medicines, out-of-range values, key trends; and a footer with the generated date and the disclaimer "not a medical device; consult a doctor" | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-2 | unit | Given profile fields (identifier list pending Q15), When built, Then identifiers show name, date of birth or age, and sex as stored, and no field the profile does not hold is invented | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-3 | unit | Given allergies recorded (source pending Q15: the emergency card, REQ-019), When built, Then they are listed; with none recorded the section says "None recorded" (not "No allergies") | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-4 | unit | Given current medicines (REQ-020 data, Indian dosing such as "1-0-1, after food"), When built, Then each is listed with dose pattern as recorded | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-5 | unit | Given the latest chart-eligible values, When built, Then out-of-range values are listed with value, unit, date, printed range and "High"/"Low" in words; pending values are excluded | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-6 | unit | Given the key-marker list (pending Q14), When built, Then each key trend shows the last N values with dates (N from config) as a small table or sparkline with the same values in text | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-7 | unit | Given more out-of-range values or medicines than fit (limits in config), When built, Then the most recent are kept and a line "and N more in the app" is added, so the summary always fits one page (working interpretation, see Q15) | `packages/core/test/STORY-031.visit-summary-model.test.ts` |
| AC-8 | unit | Given any section, When built, Then no interpretation or advice text appears (test checks the model contains only data fields and fixed i18n labels) | `packages/core/test/STORY-031.visit-summary-model.test.ts` |

## Edge cases
- Empty: no data - each section says "None recorded"; still one page.
- Error: a section's data fails to load - the summary is not produced; message names the missing section.
- Offline: own profile from the cache; others need a connection.
- Permissions: every role may produce the summary for any profile (read-only).
- Older user in Calm Mode: reachable from Doctor Mode or the person's Home as "Print visit summary" (placement per design).
- Doctor: the summary is readable without the app.

## Out of scope
Printing and A4 layout (STORY-032); vaccinations and chronic conditions (REQ-104, v1.1).
