# STORY-011: Suggest date, person, lab or hospital, and doctor for the user to confirm

- Requirements: REQ-007
- Platforms: Android app, web app (extraction on device)
- Role: caregiver saving a report for a parent
- Goal: the app reads the report date, patient, lab or hospital and doctor and offers them; the user confirms or corrects
- Reason: these fields drive the timeline, filters and duplicate checks; typing them is slow and error-prone

## Acceptance criteria
"Done when" (PRD): **Suggestions shown for the user to confirm.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | golden | Given every fixture with `expected.json.meta` (date, patientName, lab, doctor), When metadata extraction runs, Then each field equals the expected value or is empty; a wrong non-empty value counts as a failure, and the per-field accuracy meets the target in the config (set from golden tests) | `packages/core/test/golden/STORY-011.metadata.test.ts` |
| AC-2 | unit | Given dates printed as "05/03/2019", "05-Mar-2019", "5 March 2019" and "2019-03-05", When parsed, Then all give 5 March 2019 (day-first, Indian convention); "13/13/2019" gives no date | `packages/core/test/STORY-011.date-parse.test.ts` |
| AC-3 | unit | Given a report with collection, reporting and printing dates, When parsed, Then the suggested report date is the collection (sample) date when present, otherwise the reporting date (working interpretation, see Q12; clinical-data-specialist to confirm) | `packages/core/test/STORY-011.date-parse.test.ts` |
| AC-4 | unit | Given group profiles "Fixture Parent" and "Fixture Child", When the report's patient name is "Mr. FIXTURE PARENT", Then Fixture Parent is suggested; when no profile matches, no person is suggested and the user must pick | `packages/core/test/STORY-011.person-match.test.ts` |
| AC-5 | UI-mobile | Given a fixture is uploaded, When the confirm step shows, Then date, lab and doctor appear prefilled and marked "Suggested"; the person line shows the person chosen before reading (UP-2), with no "Suggested" mark (a different name on the report is AC-7); the user can edit each; nothing is saved until "Save report" is tapped; the saved document holds the edited values | `e2e/mobile/STORY-011-metadata-confirm.yaml` |
| AC-6 | UI-web | Same as AC-5 on the web | `e2e/web/STORY-011-metadata-confirm.spec.ts` |
| AC-7 | UI-mobile | Given the person was already chosen in the share flow (STORY-003) and the report names someone else, When the confirm step shows, Then the chosen person stays selected and a notice says the name on the report differs | `e2e/mobile/STORY-011-metadata-confirm.yaml` |

## Edge cases
- Empty: nothing found - fields empty; the user may still save, and an undated document goes to the "Undated" group of the timeline (STORY-025; working interpretation, see Q12).
- Error: extraction fails - fields empty, user fills them.
- Offline: extraction runs on device.
- Permissions: the person list contains only profiles the user may upload to; edits later follow edit rights (owner/caregiver any, member own, viewer none).
- Older user in Calm Mode: one field per line, large type; one main button, "Save report", with the same words and id (`upload-save`) as Standard; no "Looks right" button.
- Doctor: metadata shown read-only.
- Privacy: patient-name matching happens on the device; names are never logged.

## Out of scope
Creating a doctor or lab directory; matching ABHA IDs (REQ-205).

## Change notes
- 21 Dec 2026 (requirements-analyst, for S5-A8): AC-5 no longer marks the person "Suggested" (the person is chosen on UP-2 before reading; a different name on the report is the AC-7 banner) and names the button "Save report". The Calm edge line now keeps "Save report" as the one main button instead of "Looks right". Both follow the reviewed interim upload spec and `docs/design/contracts/S5-A8.md` Decisions OPEN-3 and OPEN-4 (team lead, 21 Dec 2026); design sign-off finding S5-A8 item 7. Criteria IDs, levels and planned tests are unchanged.
