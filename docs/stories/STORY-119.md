# STORY-119: Correct the date of a report

**Status: waits for the owner.** Not in v1 and not to be built until the owner says yes. Asked by the team lead, 23 Dec 2026.

- **Role:** a caregiver who sees a point in 2012 that belongs to 2021.
- **Goal:** put the report's date right, so that all its values move to the right place in the charts.
- **Reason:** the date of a value in the charts is its report's date (migration 20261222050000). A wrong date puts every right value in the wrong year. OD-037 names values and reports, not their dates.
- **Linked:** OD-037; REQ-005, REQ-014, REQ-015, REQ-023; STORY-113, 025, 026, 059; DF-5 "Edit details" (`docs/design/mobile/documents-filters-search.md`), of which this is only the date.
- **Slice:** after STORY-113 and the report screen of S5-B9. **Release:** the owner's answer decides; without it, the date stays in S5-B10 (v1.1).
- **Size:** one PR: the reason rule for this change, one field and the reason step on both apps.

## Acceptance criteria
Tests: database = `backend/supabase/tests/STORY-119_correct_report_date.test.sql` (pgTAP); core = `packages/core/test/STORY-119.correct-report-date.test.ts` (unit); web, Android = `apps/web/test/STORY-119.correct-report-date.test.tsx`, `apps/mobile/test/STORY-119.correct-report-date.test.tsx`; flow = `e2e/web/STORY-119-correct-report-date.spec.ts`.
1. **Everything moves. Given** a report dated 14 Jun 2012 with five values, **when** its date is corrected to 14 Jun 2021, **then** without reloading the report is under 2021 in the Reports list, and all five values are at the new date in the charts, the latest values and the Home summary. *(database; core; flow)*
2. **The reason. Given** no reason, **then** the date does not change, also by a direct write. With one, the history has one entry for the report with the old and the new date and the reason, and none for each value. *(database; core)*
3. **Said before saving. Given** a new date, **then** the step says that the report and its values move. *(web, Android)*
4. **A real date. Given** a date after today, or before 1900, **then** it is refused with a message next to the field; the server allows one day after its own date because of time zones, as today. *(core; database)*
5. **Who may.** As STORY-059 #9-17, #19 and #21, tested both ways; others see no control. *(database; web, Android)*
6. **Two people at once. Given** someone else changed the date after it was opened, **then** nothing is overwritten, and the date as it is now is shown. *(database; core)*
7. **Paper beside it. Given** the date field, **then** the report's pages can be opened from the same screen. *(web, Android)*

## Edge cases
- Empty: a report without a date ("Undated") can get one in the same way.
- Error, offline: what was chosen stays; "Try again" or "Needs a connection".
- Report in Trash: restore it first. Report purged: its values keep their date; only deleting them is possible.
- Older user (Calm): the same step in Calm sizes.
- Doctor: not in Doctor Mode.

## Out of scope
Type, lab and doctor (S5-B10, v1.1); removing a date; a different date for one value; choosing which date on the paper counts.

## Question for the owner (through the team lead)
- **CD-Q9 Can a report's date be corrected in v1?** A) yes, with a reason, as above. B) v1.1, with the other details; until then a wrong date stays, because a report cannot be deleted in v1 either (OD-039). Recommendation: A, because a wrong date is as misleading in a chart as a wrong value.
