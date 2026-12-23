# STORY-113: Every correction and deletion is recorded with its reason

- **Role:** a caregiver or parent who, months later, asks "who changed this value, and why?"
- **Goal:** each change to a reading or a report is stored with who, when, the old and the new value, and the reason, and nobody can edit or remove that record.
- **Reason:** OD-037, owner, 23 Dec 2026: "they should enter a reason for making any change and that be logged so it can retrieved and reviewing in the future if required."
- **Linked:** OD-037, OD-036; REQ-023, REQ-026, REQ-032; STORY-059, 060, 061, 070, 083, 088, 101. The screens are STORY-114 (correct), 115 (delete a reading), 081 (delete a report) and 116 (look it up).
- **Slice:** 5, first of the OD-037 group; the team lead assigns the plan row and the migration number. Needs nothing. **Release:** v1.
- **Size:** one PR, backend only: one migration and its tests. Deleting one reading is added on top by STORY-115.

"Change history" is the new record. It is not the Activity list: Activity holds ids only (STORY-070 AC8) and is kept 12 months (OD-021), so it cannot hold a value or a reason. Activity goes on as it is.

## The reason rule
Every row is one line that the tests read as a table. An answer to an open question changes only the "Reason" cell of its row.

| # | Change | Reason | Decided by |
| --- | --- | --- | --- |
| R1 | Correct a value that is in the charts (`confirmed` or `auto_accepted`) | required | OD-037 |
| R2 | Delete one reading (STORY-115) | required | OD-037 |
| R3 | Move a report to Trash (STORY-081) | required | OD-037 |
| R4 | Change a value inside "Values to check" (`pending`) | not required | **open, with the owner (CD-Q1)**; as S5-A11 is built today |
| R5 | "Not a test result" inside "Values to check" (`pending` to `rejected`) | not required | follows R4 |
| R6 | Undo, put a reading back, restore a report | not required | **open (CD-Q2)** |

R1 to R6 all write a history entry, also where no reason is required. "Yes, it matches" changes no value: it writes no history entry, and Activity records it as today.

## Acceptance criteria
pgTAP: `backend/supabase/tests/STORY-113_change_history.test.sql` (AC1 to 7, 10, 12, 13) and `backend/supabase/tests/STORY-113_history_rls.test.sql` (AC8, 9, 11).
1. **What is stored. Given** a value of 1820 mg/dL in the charts, **when** a caregiver corrects it to 182 with a reason, **then** one entry holds: the caregiver's account, the server's time, the person, the reading, its report, the kind of change, the old and the new content of every field that changed, and the reason.
2. **No reason, no change. Given** a row above marked "required", **when** the reason is missing, empty, or only spaces or invisible characters, or longer than the limit (CD-Q3), **then** the change is refused with a fixed word, and the reading, the report and the history are as before.
3. **No way around it. Given** a signed-in client that writes to the tables directly instead of using the app's route, **then** AC2 holds in the same way for R1 and R3.
4. **Both or neither. Given** the history entry cannot be stored, **then** the change does not happen; **given** the change is refused, **then** there is no entry.
5. **Append-only. Given** any signed-in role, the owner included, **then** adding, changing or deleting an entry directly is refused. Who, when and the old content come from the server; a client that sends its own is refused or ignored.
6. **Two people at once. Given** A and B both opened the value 1820, **when** A saves 182 and then B saves 128, **then** B's save is refused with its own fixed word, the value stays 182, and there is one entry. B can read the new value and save again; then there are two entries. The same holds when A deleted the reading or moved the report to Trash.
7. **Nothing is overwritten. Given** a value corrected twice, **then** two entries exist, the first still with the first old value. The text the app read from the page (`raw_text`) never changes.
8. **Who may change. Given** the role matrix, **then** each cell below is tested both ways; a refused change leaves no entry.

| Change | Owner | Caregiver | Member | Viewer | Cells |
| --- | --- | --- | --- | --- | --- |
| Correct (R1, R4) | any person | any person | own profile only, also when someone else uploaded the report | nobody | as STORY-059 #9-17, #19, #21 |
| Move to Trash with a reason (R3) | any person | any person | own profile only | nobody | as STORY-060 #9-16, #18 |

9. **Who may read the history.** Every member of the family who can see the person, viewers included (**open, CD-Q4: this line**). **Given** another family, a removed member or nobody signed in, **then** no entry and no count is returned. **Given** a person whose consent was withdrawn, **then** the history is hidden from the same people as the readings.
10. **Nowhere else. Given** made-up values and a made-up reason as markers, **when** changes succeed and fail, **then** neither text is in `activity_log`, the database log or an error message. Activity still gets its ids-only entry (STORY-070 AC4, AC5).
11. **It goes with the person. Given** a person's records are deleted (STORY-088, STORY-101) or the person leaves the family (STORY-068), **then** their history is deleted or moves with them. **Given** instead the account that made a change on someone else is deleted, **then** the entry stays, without the account id.
12. **It outlives the report. Given** a report was purged after 30 days, **then** its entries remain, still with the report's type and date and the person (**how long: open, CD-Q5: this line**).
13. **Only what people did. Given** the app itself changes a reading (the "source deleted" mark, the page link removed at purge, a chart date that follows the report's date), **then** no entry is written.

## Edge cases
- Empty: a reading that was never changed has no entries. Changes made before this story have none either; nothing is made up for them.
- Error: a lost connection after the server saved: sending the same change again does not write a second entry.
- Offline: no changes offline (ADR-006).
- Permissions: AC8, AC9. A role change counts from the next request (STORY-059 #21).
- Older user, doctor: no screen here.
- Limits: the existing limits (600 edits and 30 trash or restore actions an hour) stay.

## Notes for the builders
- **Existing tests.** Protected pgTAP tests correct a `confirmed` or `auto_accepted` value, or move a report to Trash, with a plain UPDATE and no reason (STORY-059, 060, 061, 070, 083 and others). R1 and R3 make these fail by design. The qa-lead decides how the tests give a reason; the criteria they check do not change.
- **PR #125** (S5-A11) sends R4 and R5 as a plain update. With R4 "not required" it goes on working unchanged.
- **Compliance** must add the history to DATA_INVENTORY and check the privacy text: it is health data about the person, plus free text about them, and it is in the nightly backup.

## Out of scope
Any screen; deleting one reading (STORY-115); a history of confirmations; a history for medicines, policies, emergency cards and profile details (CD-Q6).

## Questions for the team lead
- **CD-Q1 (already with the owner) Does a change inside "Values to check" need a reason?** A) no. B) yes. Changes R4 and R5. Recommendation: A, because the app itself asked the person to check the value, and it is in no chart yet; the change is recorded either way.
- **CD-Q2 Do undo, putting back and restoring need a reason?** The owner's words are "any change". A) no: they return things to how they were, and are recorded. B) yes for putting back and restoring later, never for the 8-second Undo. C) yes for all. Changes R6. Recommendation: A.
- **CD-Q3 What does the reason look like?** A) free text. B) a short list to tap, for example "The app read it wrong", "Not a test result", "Wrong person", "Added twice", and "Other" with text. C) list plus optional text. The exact words are design's. Recommendation: C, because typing is hard for an older person. The length limit is not decided either; I propose 300 characters.
- **CD-Q4 Who may read the history?** A) everyone who can see the person, as with readings and Activity. B) only those who may change that person's readings. Recommendation: A; a viewer who sees a value should be able to see that it was corrected.
- **CD-Q5 How long is the history kept?** A) as long as the person's records exist. B) 12 months, like Activity. C) for a deleted reading or report, a set time after the deletion. Recommendation: A, because the owner wants to look it up "in the future". It means that a deleted reading's value stays readable in the history, so compliance must agree, and the delete screen must say so.
- **CD-Q6 What does "any change" cover?** A) readings and reports, which is what the owner's text is about. B) also report details (see CD-Q9 in STORY-114). C) also medicines, policies, emergency cards and profile details. Recommendation: A, plus B for whatever part of the details becomes editable in v1.
