# STORY-115: Delete one reading

- **Role:** a caregiver who finds a number in the chart that is not a test result, or belongs to someone else.
- **Goal:** remove that one reading at any time, with a reason, without losing the report or the other readings.
- **Reason:** OD-037, owner, 23 Dec 2026: "So should the capability to delete a report or for that matter a specific reading at any point."
- **Linked:** OD-037; REQ-008, REQ-023, REQ-026, REQ-032; STORY-113 (R2, R6), 114 (same place, same reason step), 026, 028, 082, 083, 087.
- **Slice:** 5, after STORY-114. **Release:** v1, web and Android.
- **Size:** one PR: a small migration on top of STORY-113, shared logic, and the action on both apps.

Today a `confirmed` value cannot be removed at all, and an `auto_accepted` one only becomes `rejected`, without a reason (migration 20261222050000). "Not a test result" inside "Values to check" stays as it is (STORY-113 R5).

## Acceptance criteria
Tests: database = `backend/supabase/tests/STORY-115_delete_reading.test.sql` (pgTAP); core = `packages/core/test/STORY-115.delete-reading.test.ts` (unit); web, Android = `apps/web/test/STORY-115.delete-reading.test.tsx`, `apps/mobile/test/STORY-115.delete-reading.test.tsx`; flows = `e2e/web/STORY-115-delete-reading.spec.ts`, `e2e/mobile/STORY-115-delete-reading.yaml`.
1. **Where it starts. Given** a person who may delete, **when** they open the details of a chart point or a value in a report's list, **then** "Delete this reading" is there, apart from "Correct this value" so that it is not tapped by mistake. *(web, Android)*
2. **The reason. Given** "Delete this reading", **then** the screen names the reading (test, value, date, person), says that the report stays and that the change is kept in the history, and asks for the reason. Without one nothing is sent. "Cancel" changes nothing. *(core; web, Android)*
3. **The server asks too. Given** a `confirmed` or an `auto_accepted` reading, **then** it can be deleted with a reason, and is refused without one, also by a direct write. The history entry holds the reading as it was, and the reason (STORY-113 AC1 to AC6). *(database)*
4. **Gone everywhere. Given** a deleted reading, **then** without reloading it is in no chart, latest value, Home summary, count or report list. The report, its file and its other readings are unchanged. *(database: `chart_values`, `trends_counts`; core; flows)*
5. **Undo. Given** the deletion, **then** an 8-second "Undo" brings the reading back exactly as it was: same value, same date, and still "Unverified" if it was. *(database; web, Android; flows)*
6. **Put back later.** It can be put back from the history for 30 days, by anyone who may delete it (**open, CD-Q11: this line**). After that it is removed for good and "Put back" is gone. *(database, with the date set by the test; core)*
7. **Who may. Given** the role matrix, **then** the owner and a caregiver can delete a reading of any person, a member only of their own profile (also when someone else uploaded the report), a viewer never, and nobody outside the family; tested both ways. A person who may not sees no button. *(database, one test per cell as STORY-060 #9-16 and #18; web, Android)*
8. **The report is gone. Given** a reading marked "Source deleted", **then** it can be deleted in the same way (**open, CD-Q8 in STORY-114: this line**). *(database)*
9. **It stays deleted. Given** a deleted reading, **when** its report goes to Trash and is restored, **then** the reading does not come back. **When** the report is purged first, **then** "Put back" still works until its own time ends, and the reading comes back marked "Source deleted". *(database)*
10. **Two people at once. Given** someone corrected the reading after it was opened, **then** the deletion is refused and the current value is shown. **Given** someone already deleted it, **then** the screen says so. *(database; core)*
11. **Easy to use. Given** 320x640 with 200% text, and Calm, **then** the reason, "Delete" and "Cancel" can be reached, nothing is cut off, and the words say what happens without relying on colour. *(web, Android; flows)*

## Edge cases
- Empty: the last reading of a test: the test disappears from the list of tests, and Trends shows its usual empty state.
- Error: a failed deletion leaves the reading in the chart and keeps the typed reason. A retry makes no second entry.
- Offline: "Needs a connection"; nothing is queued.
- Permissions: AC7. The matrix has no line of its own for readings; "edit" and "delete to trash" give the same answer for every role.
- Older user (Calm): same action, 64 dp buttons, "Undo" of the same size.
- Doctor: no "Delete" in Doctor Mode (v1.1); S6-B1 checks it.
- The same report added again: "already saved" (STORY-009); a deleted reading does not come back that way.

## Out of scope
Deleting several readings at once; a list of deleted readings in Trash (they are found in the history, STORY-116).

## Question for the team lead
- **CD-Q11 How long can a deleted reading be put back, and by whom?** How long: A) 30 days, like a report. B) only the 8-second "Undo". C) at any time. By whom: 1) anyone who may delete it. 2) as the matrix says for restoring from Trash: the owner always, others only for reports they uploaded. Recommendation: A1. A keeps one rule for the family; with 1, the person who can make the mistake can also repair it. The matrix speaks of Trash, which holds reports, so it does not settle this.
