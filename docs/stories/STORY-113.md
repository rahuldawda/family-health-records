# STORY-113: Every correction, and later every deletion, is recorded with its reason

- **Role:** a caregiver or parent who, months later, asks "who changed this value, and why?"
- **Goal:** each change to a reading or a report is stored with who, when, the old and the new value, and the reason, and nobody can edit or remove that record.
- **Reason:** OD-037, owner, 23 Dec 2026: "they should enter a reason for making any change and that be logged so it can retrieved and reviewing in the future if required."
- **Linked:** OD-039, OD-037, OD-038, OD-036; REQ-023, REQ-026, REQ-032; STORY-059, 060, 061, 070, 083, 088, 101. Database design: ADR-012 (draft). Screens: `docs/design/contracts/CORRECTIONS.md`, built in STORY-114 (correct, v1) and, in v1.1, 115 (delete a reading), 081 (delete a report) and 116 (look it up).
- **Slice:** 5, first of the OD-037 group; the team lead assigns the plan row and the migration number. Needs nothing. **Release:** v1 for what a correction needs; v1.1 for deleting and restoring (OD-039, see the split below).
- **Size:** two PRs, backend only, each one migration and its tests: the v1 part first; the v1.1 part comes with or before STORY-081. Deleting one reading is added on top by STORY-115.

"Change history" is the new record. It is not the Activity list: Activity holds ids only (STORY-070 AC8) and is kept 12 months (OD-021), so it cannot hold a value or a reason. Activity goes on as it is.

## What is v1 and what is v1.1 (OD-039, owner, 23 Dec 2026)
In v1 a value can be corrected; a report or a reading cannot be deleted in the app, and there is no screen that shows the changes. They can be looked up in "Download my data" (STORY-087 AC10).

| Release | Part |
| --- | --- |
| v1 | R1, R4 and R5. AC1, 2, 4, 5, 7, 9 to 14. AC3 for R1 and "never back to `pending`". AC6 for two people correcting. AC8, the row "Correct" |
| v1.1 | R2, R3 and R6. AC3 for R3 and the exception for a restore. AC6 when A moved the report to Trash. AC8, the row "Move to Trash" |

- The v1 table must have room for the kinds of change of v1.1, so that no stored entry has to be changed later.
- AC9 to AC14 are v1 although no screen shows the entries yet: they decide who can read them, also for the download (STORY-087 AC10), and that they end with the person.

## The reason rule
"Reading" here is "value" on the screens. Every row is one line that the tests read as a table. The answer to CD-Q2 changes only the "Reason" cell of R6.

| # | Change | Reason | Decided by |
| --- | --- | --- | --- |
| R1 | Correct a value that is in the charts (`confirmed` or `auto_accepted`) | required | OD-037 |
| R2 (v1.1) | Delete one reading (STORY-115) | required | OD-037 |
| R3 (v1.1) | Move a report to Trash (STORY-081) | required | OD-037 |
| R4 | Change a value inside "Values to check" (`pending`) | not required | OD-038 |
| R5 | "Not a test result" inside "Values to check" (`pending` to `rejected`) | not required | OD-038 ("a change made in Values to check") |
| R6 (v1.1) | Undo, restore a reading, restore a report | not required | **open, with the owner (CD-Q2)** |

R1 to R6 all write a history entry, also where no reason is required. "Yes, it matches" changes no value: it writes no history entry, and Activity records it as today.

## Acceptance criteria
pgTAP: `backend/supabase/tests/STORY-113_change_history.test.sql` (AC1 to 7, 10, 12 to 14), `backend/supabase/tests/STORY-113_history_rls.test.sql` (AC8, 9, 11) and `backend/supabase/tests/STORY-113_history_backend.test.sql` (AC3: direct writes, `rejected`, the server's own role).
1. **What is stored. Given** a value of 1820 mg/dL in the charts, **when** a caregiver corrects it to 182 with a reason, **then** one entry holds: the caregiver's account, the server's time, the person, the reading, its report, the kind of change, the old and the new content of every field that changed (also a High or Low mark that was dropped, STORY-114 AC14), and the reason.
2. **No reason, no change. Given** a row above marked "required" (R2 is tested in STORY-115), **when** no reason is given, or it is not one of the fixed choices for that change (contract, section 4), or it is "Something else" with a text that is empty, only spaces or invisible characters, or not 3 to 200 characters long (one constant), **then** the change is refused with a fixed word, and the reading, the report and the history are as before.
3. **No way around it. Given** a signed-in client that writes to the tables directly instead of using the app's route, **then** AC2 holds in the same way for R1 and, from v1.1, R3. A reading that has been in a chart (`confirmed` or `auto_accepted`) can never be set back to `pending`, by any role, so R4 is no way around R1. Setting it to `rejected` by a direct write is refused, by any role, and it stays in the charts with no entry (team lead, 23 Dec 2026). From v1.1 the restore of STORY-115 is the only exception, and only for a value that was still `pending` when it was deleted.
4. **Both or neither. Given** the history entry cannot be stored, **then** the change does not happen; **given** the change is refused, **then** there is no entry.
5. **Append-only. Given** any signed-in role, the owner included, **then** adding, changing or deleting an entry directly is refused. Who, when and the old content come from the server; a client that sends its own is refused or ignored.
6. **Two people at once. Given** A and B both opened the value 1820, **when** A saves 182 and then B saves 128, **then** B's save is refused with its own fixed word, the value stays 182, and there is one entry. B can read the new value and save again; then there are two entries. *(v1.1:)* The same holds when A moved the report to Trash.
7. **Nothing is overwritten. Given** a value corrected twice, **then** two entries exist, the first still with the first old value. The text the app read from the page (`raw_text`) never changes.
8. **Who may change. Given** the role matrix, **then** each cell below is tested both ways; a refused change leaves no entry.

| Change | Owner | Caregiver | Member | Viewer | Cells |
| --- | --- | --- | --- | --- | --- |
| Correct (R1, R4) | any person | any person | own profile only, also when someone else uploaded the report | nobody | as STORY-059 #9-17, #19, #21 |
| Move to Trash with a reason (R3), v1.1 | any person | any person | own profile only | nobody | as STORY-060 #9-16, #18 |

9. **Who may read the history.** Every member of the family who can see the person, viewers included (team lead, 23 Dec 2026; REQ-026). **Given** another family, a removed member or nobody signed in, **then** no entry and no count is returned. **Given** a person whose consent was withdrawn, **then** the history is hidden from the same people as the readings.
10. **Nowhere else. Given** made-up values and a made-up reason as markers, **when** changes succeed and fail, **then** neither text is in `activity_log`, the database log or an error message. Activity still gets its ids-only entry (STORY-070 AC4, AC5).
11. **It goes with the person. Given** a person's records are deleted (STORY-088, STORY-101), **then** their history is deleted too. **Given** the person leaves the family with their records (STORY-068), **then** the history goes with them and the family can no longer read it. **Given** instead the account that made a change on someone else is deleted, **then** the entry stays, without the account id.
12. **It outlives the report. Given** a report was purged after 30 days, **then** its entries remain, still with the report's type and date and the person (as long as the person's records exist, not 12 months; it ends only with the person, AC11, or by the erase route, AC14; team lead, 23 Dec 2026).
13. **Only what people did. Given** the app itself changes a reading (the "source deleted" mark, the page link removed at purge, a chart date that follows the report's date), **then** no entry is written.
14. **Another person's result by mistake. Given** an entry that holds a result of someone else (a report added for the wrong person), **when** the administrator erases it with the service role, **then** the old and new content and the reason are gone, and who, when and what kind of change stay. No signed-in role can do this, and there is no screen for it (compliance, ADR-012 section 1).

## Edge cases
- Empty: a reading that was never changed has no entries. Changes made before this story have none either; nothing is made up for them.
- Error: a lost connection after the server saved: sending the same change again does not write a second entry.
- Offline: no changes offline (ADR-006).
- Permissions: AC8, AC9. A role change counts from the next request (STORY-059 #21).
- Older user, doctor: no screen here.
- Limits: the existing limits (600 edits and 30 trash or restore actions an hour) stay.

## Notes for the builders
- **Existing tests.** Protected pgTAP tests correct a `confirmed` or `auto_accepted` value, or move a report to Trash, with a plain UPDATE and no reason (STORY-059, 060, 061, 070, 083 and others). R1 makes the first kind fail by design in v1; R3 the second kind in v1.1, so the tests for moving to Trash stay as they are until then. The qa-lead decides how the tests give a reason; the criteria they check do not change.
- **Until v1.1** the database still accepts one change without a reason and without a history entry that no app offers: moving a report to Trash, sent directly to the API by someone who may edit. Setting a value in the charts (`auto_accepted` or `confirmed`) to `rejected` by a direct write is refused (AC3); a value in "Values to check" can still be set aside with no reason (R5).
- **PR #125** (S5-A11) sends R4 and R5 as a plain update. No reason is needed there (OD-038), so it goes on working unchanged; the database adds the history entry.
- **Compliance** has the inventory row and the privacy wording in `docs/compliance-corrections`; the texts must be published before the first release and must fit v1: corrections are recorded, nothing can be deleted one by one in the app, and the record is seen in the download, not on a screen (OD-039).
- The longest reason is 200 characters (team lead, 23 Dec 2026), in ADR-012 and in the contract. A fixed choice is stored as its code, with no text needed.
- **Fixed words** (ADR-012 section 5): AC2 `reason_required` or `invalid_reason`; AC6 `changed_meanwhile`; AC8 `not_allowed`.

## Out of scope
Any screen; deleting one reading (STORY-115); a history of confirmations; a history for medicines, policies, emergency cards and profile details (CD-Q6).

## Questions for the team lead
Closed: CD-Q1 (no reason inside "Values to check", OD-038). By the team lead, 23 Dec 2026: CD-Q3 (a fixed list of reasons plus "Something else" with text), CD-Q4 (everyone who can see the person reads the history) and CD-Q5 (kept as long as the person's records).
- **CD-Q2 (with the owner; needed for v1.1 only, since OD-039) Does restoring a deleted report need a reason?** I apply the answer to restoring a reading too. The owner's words are "any change". A) no: they return things to how they were, and are recorded. B) yes for restoring later, never for the 8-second Undo. C) yes for all. Changes R6. Recommendation: A.
- **CD-Q6 (asked, owner to confirm) Do other things need a reason too?** Written as **no**: OD-037 names values, readings and reports. Yes would add the emergency card, the profile details and, later, medicines and policies. A report's date is STORY-119.
