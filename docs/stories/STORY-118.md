# STORY-118: Delete all values of one report at once

**Status: waits for the owner.** Not in v1 and not to be built until the owner says yes. Asked by the team lead, 23 Dec 2026.

- **Role:** a caregiver who added a report for the wrong person, or added it twice.
- **Goal:** take all its values off the charts in one step, with one reason.
- **Reason:** values stay in the charts when their report is deleted (OD-038). Deleting 20 values one by one, each with a reason, is too much for an older person, and until it is done another person's results are in the wrong charts.
- **Linked:** OD-037, OD-038; REQ-023, REQ-032; STORY-113, 115 (the same rules for each value), 081; `docs/design/contracts/CORRECTIONS.md` section 14, point 1.
- **Slice:** after STORY-115. **Release:** the owner's answer decides, v1.1 at the earliest: it needs STORY-115 and 081, which are v1.1 (OD-039).
- **Size:** one PR: one database function, one step on both apps. No design yet.

## Acceptance criteria
Tests: database = `backend/supabase/tests/STORY-118_delete_report_values.test.sql` (pgTAP); core = `packages/core/test/STORY-118.delete-report-values.test.ts` (unit); web, Android = `apps/web/test/STORY-118.delete-report-values.test.tsx`, `apps/mobile/test/STORY-118.delete-report-values.test.tsx`; flow = `e2e/web/STORY-118-delete-report-values.spec.ts`.
1. **A choice, never automatic. Given** a report with values, **when** a person who may delete chooses this, **then** the step says how many values go and whose they are, and asks for one reason. Deleting a report without choosing this leaves its values in the charts (OD-038). *(core; web, Android)*
2. **All or none. Given** 20 values, **when** the reason is given, **then** all are deleted together; if one cannot be, none is. Without a reason nothing happens, also by a direct write. *(database)*
3. **Values still waiting too. Given** values of that report in "Values to check", **then** they are deleted in the same step, so that they cannot reach the charts later. *(database)*
4. **Each one is recorded. Given** the deletion, **then** the history has one entry for each value, with its old content and the same reason. *(database)*
5. **Undo and restore. Given** the deletion, **then** those who may restore get "Undo", which brings all of them back as they were, and later each one can be restored from Trash. Who may is STORY-115 AC6 to AC10; the others are told who can. *(database; core; flow)*
6. **Who may delete.** As STORY-115 AC11, tested per role both ways. *(database; web, Android)*
7. **Only this report. Given** the person's other reports, **then** their values do not change, also when they hold the same tests on the same date. *(database)*
8. **The report is in Trash. Given** a report in Trash, **then** its values can still be deleted together, starting from one of them. *(database; core)*
9. **Changed meanwhile. Given** someone changed, added or deleted a value of the report after the step was opened, **then** nothing is deleted and the step shows the new count. *(database; core)*

## Edge cases
- Empty: a report without values does not offer this.
- Report purged: the app no longer knows which values belong together; they are deleted one by one.
- Error, offline: as STORY-115; nothing is half done.
- Older user (Calm): one step, one filled button, 64 dp.
- Doctor: not in Doctor Mode.

## Out of scope
Moving a report and its values to the right person: it is added again for them. Deleting values of several reports at once.

## Question for the owner (through the team lead)
- **CD-Q13 Should this exist?** A) yes, in v1.1 with STORY-115. B) no: one by one, with the warning in the contract. (The choice "in v1" ended with OD-039.) Recommendation: A, because a report added for the wrong person puts one person's results in another's charts.
