# STORY-115: Delete one reading

- **Role:** a caregiver who finds a number in the chart that is not a test result, or belongs to someone else.
- **Goal:** remove that one reading at any time, with a reason, without losing the report or the other readings.
- **Reason:** OD-037, owner, 23 Dec 2026: "So should the capability to delete a report or for that matter a specific reading at any point."
- **Linked:** OD-039, OD-037; `docs/design/contracts/CORRECTIONS.md` (sections 4, 5 and 9); REQ-008, REQ-023, REQ-026, REQ-032; STORY-113 (R2, R6), 114 (same place, same reason step), 081 (Trash), 026, 028, 082, 083, 087.
- **Slice:** 6, after STORY-114, the v1.1 part of STORY-113 and STORY-081. **Release:** v1.1, web and Android (owner, 23 Dec 2026, OD-039).
- **Size:** one PR: a small migration on top of STORY-113, shared logic, and the action on both apps.

Today a `confirmed` value cannot be removed at all, and an `auto_accepted` one can only become `rejected`, without a reason (migration 20261222050000), until STORY-113 refuses that too. "Not a test result" inside "Values to check" stays as it is (STORY-113 R5).

On the screens this is "Move value to Trash".

## Acceptance criteria
Tests: database = `backend/supabase/tests/STORY-115_delete_reading.test.sql` (pgTAP); core = `packages/core/test/STORY-115.delete-reading.test.ts` (unit); web, Android = `apps/web/test/STORY-115.delete-reading.test.tsx`, `apps/mobile/test/STORY-115.delete-reading.test.tsx`; flows = `e2e/web/STORY-115-delete-reading.spec.ts`, `e2e/mobile/STORY-115-delete-reading.yaml`.
1. **Where it starts. Given** a person who may delete, **when** they open the page of a value (STORY-114 AC1), **then** the button to delete it is there, set apart from "Correct this value" so that it is not tapped by mistake. *(web, Android)*
2. **The reason. Given** that button, **then** the next step names the reading (test, value, date, person), says that the report stays and that the change is kept in the history, and asks for a reason from the fixed list or "Something else" with text. Without one nothing is sent. "Cancel" changes nothing. *(core; web, Android)*
3. **The server asks too. Given** a `confirmed` or an `auto_accepted` reading, **then** it can be deleted with a reason, and is refused without one, also by a direct write. The history entry holds the reading as it was, and the reason (STORY-113 AC1 to AC6). *(database)*
4. **Gone everywhere. Given** a deleted reading, **then** without reloading it is in no chart, latest value, Home summary, count or report list. The report, its file and its other readings are unchanged. *(database: `chart_values`, `trends_counts`; core; flows)*
5. **Undo and Trash. Given** a deleted reading and a person who may restore it (AC6 to AC9), **then** an "Undo" (8 seconds or more, contract section 5) brings it back exactly as it was when it was deleted: same value, unit, test, date and High or Low mark, and still "Unverified" if it was. All of it comes from the history on the server; a client that sends its own content is refused or ignored. After that, Trash lists it with its reason, and it can be restored for 30 days, without a reason (STORY-113 R6). Later it is no longer in Trash, the server refuses to restore it (`restore_expired`), and its history stays. *(database, with the date set by the test; web, Android; flows)*
6. **Restore: owner. Given** the owner, **then** they can restore any deleted reading of the family. *(database; web, Android)*
7. **Restore: caregiver. Given** a caregiver, **then** they can restore a reading only if they added its report, whoever it is about and whoever deleted it; any other is refused. *(database; web, Android)*
8. **Restore: member. Given** a member, **then** they can restore a reading only if it is on their own profile and they added its report. Refused are a reading of their own profile from a report that someone else added, although they may delete it, and a reading of another person, also from a report they added. *(database; web, Android)*
9. **Restore: viewer. Given** a viewer, **then** every restore is refused and no "Restore" is shown. *(database; web, Android)*
10. **Told before and after. Given** a person who may delete but not restore, **then** the reason step says who can restore the reading ("Only Ravi or the owner"), and afterwards there is no "Undo". **Given** the report was purged, **then** the person who added it can still restore, as in AC7 and AC8. **Given** it is not known who added the report (that account is gone, or the report was purged before this was built), **then** only the owner can restore, and the words say so. *(database; core; web, Android)*
11. **Who may delete. Given** the role matrix, **then** the owner and a caregiver can delete a reading of any person, a member only of their own profile (also when someone else added the report), a viewer never, and nobody outside the family deletes or restores; tested both ways. A person who may not sees no button. *(database, one test per cell as STORY-060 #9-16 and #18; web, Android)*
12. **The report is gone. Given** a reading marked "Source deleted", **then** it can be deleted in the same way (team lead, 23 Dec 2026). *(database)*
13. **It stays deleted. Given** a deleted reading, **when** its report goes to Trash and is restored, **then** the reading does not come back. **When** the report is purged first, **then** those who may restore the reading (AC6 to AC10) still can until its own 30 days end, and it comes back marked "Source deleted". After those 30 days the daily purge removes the reading; its history stays. *(database)*
14. **Two people at once. Given** someone corrected the reading after it was opened, **then** the deletion is refused and the current value is shown. **Given** someone already deleted it, **then** the screen says so. *(database; core)*
15. **Easy to use. Given** 320x640 with 200% text, and Calm, **then** the reason and both buttons can be reached, nothing is cut off, and the words say what happens without relying on colour. *(web, Android; flows)*

## Edge cases
- Empty: the last reading of a test: the test disappears from the list of tests, and Trends shows its usual empty state.
- Error: a failed deletion leaves the reading in the chart and keeps the typed reason. A retry makes no second entry.
- Offline: "Needs a connection"; nothing is queued.
- Permissions: AC6 to AC11. The matrix has no line of its own for readings: deleting follows "delete to trash", restoring follows "Restore from trash" (team lead, 23 Dec 2026).
- Rejected before this was built, or "Not a test result" in "Values to check": not in Trash and cannot be restored.
- Older user (Calm): same action, 64 dp buttons, "Undo" of the same size.
- Doctor: no "Delete" in Doctor Mode (v1.1); S6-B1 checks it.
- The same report added again: "already saved" (STORY-009); a deleted reading does not come back that way.

## Out of scope
Deleting all readings of a report at once (STORY-118, waits for the owner); changing what happens to "Not a test result" in "Values to check".

## Notes for the builders
- ADR-012 (e78f0fec), section 4, has the restore, the purge that keeps a value deleted less than 30 days ago, and who added the report after its purge (`lab_values.report_added_by`: an account id and nothing else, written only by the purge).
- CD-Q11 (how long, and by whom) is closed: 30 days, by the matrix (team lead, 23 Dec 2026).
