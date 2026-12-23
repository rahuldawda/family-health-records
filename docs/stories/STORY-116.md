# STORY-116: Look up what was changed, by whom and why

- **Role:** a daughter who sees that a value differs from last month; an owner checking what happened to a report.
- **Goal:** find every correction and deletion of a person's readings and reports, with the old value and the reason, and restore a deleted value from there while that is possible.
- **Reason:** OD-037, owner, 23 Dec 2026: changes must "be logged so it can retrieved and reviewing in the future if required."
- **Linked:** OD-039, OD-037, OD-038; `docs/design/contracts/CORRECTIONS.md` section 6 (HC-1); REQ-026, REQ-035; STORY-113 (the record), 114, 115 (restore), 081 (Trash), 071 (Activity), 087 (Download my data).
- **Slice:** 6, after STORY-115. **Release:** v1.1, web and Android (owner, 23 Dec 2026, OD-039). The entries of corrections made in v1 are stored from the start (STORY-113) and appear here once this is built.
- **Size:** one PR: one list, "Restore" on it through STORY-115's route, the links to it, and the export file.

## Question for the team lead
- **OD039-Q1 Can anybody see the recorded corrections in v1?** The owner moved the screen; the file with the changes in "Download my data" (AC9) was not named. ADR-012 section 6 says the history is not done without that file, and compliance's words for v1 (`docs/compliance-corrections` f9dfdc57, rows 32 and 36) say that the family can see the history and download it. A) all of this story in v1.1: rows 32 and 36 must then say to ask the administrator. B) AC9 alone in v1, after STORY-114: row 36 is then true, and row 32 must say "in the download". Written as A until decided. Recommendation: B; it is small, needs no screen, and gives people the reason and the old value.

## Acceptance criteria
Tests: core = `packages/core/test/STORY-116.changes.test.ts` (unit); web, Android = `apps/web/test/STORY-116.changes-screen.test.tsx`, `apps/mobile/test/STORY-116.changes-screen.test.tsx`; flows = `e2e/web/STORY-116-changes.spec.ts`, `e2e/mobile/STORY-116-changes.yaml`; export = `packages/core/test/STORY-116.export-changes.test.ts` (integration).
1. **One entry. Given** a corrected value, **then** its entry shows the test name, the report's type and date, the old and the new value with their units ("From 1820 mg/dL to 182 mg/dL", in words, not only an arrow), a High or Low mark that was dropped ("It was marked High"), who did it, when (date and time of the device), and the reason. *(core; web, Android)*
2. **Each kind in words. Given** the changes R1 to R6 of STORY-113, **then** each has its own plain sentence, for example "Ravi moved this value to Trash" or "Ravi restored this report" (contract, section 6). Undo reads as "restored". A change that needed no reason says "No reason was asked". *(core; web, Android)*
3. **From the reading or the report. Given** a reading or report with changes, **then** its details say that it was changed, with a link to its entries. One that was never changed says nothing. *(web, Android; flows)*
4. **Also for what is gone. Given** the list of all changes of a person, **then** it holds every entry, newest first, including those of deleted readings and of deleted and purged reports, also after Activity has dropped its own entry (12 months). *(web, Android; flows)*
5. **Where it began. Given** a reading with changes, **then** the last line of its history says what was first read from the report or typed in. *(core; web, Android)*
6. **An entry never changes. Given** any role, **then** there is no way to edit or delete an entry. "Restore" (AC12) adds a new one. *(web, Android; the database rule is STORY-113 AC5)*
7. **Who sees it.** Everyone who can see the person, viewers included (STORY-113 AC9). **Given** a change by someone who left or deleted their account, **then** it says "a former member". *(core; web, Android)*
8. **A long list. Given** 200 entries, **then** the newest are shown first and "Show older changes" loads more until all are shown. *(core; web)*
9. **In the download. Given** "Download my data" (STORY-087), **then** the archive has a file with the person's changes, described in README.txt; the owner's family export has everyone's. A deleted reading is marked as deleted there, not listed as a normal result. *(export)*
10. **No traces. Given** the list is opened, **then** no value or reason is in an address, a log or browser storage. *(core; web flow)*
11. **Where to find it. Given** Standard, **then** "Changes" is a row in More; **given** Calm, **then** it is a row in Calm Settings; both open the list for the chosen person. Activity has a link to it too. It is not in Standard only: Calm shows the same entries. *(web, Android; flows)*
12. **Restore from here. Given** a value that is still in Trash, **then** its newest entry shows until which date it can be restored and, for a person who may restore it (STORY-115 AC6 to AC10), the button "Restore". It does the same as "Restore" in Trash: no reason (STORY-113 R6), the value is back in the charts, and a new entry stands on top. **Given** a person who may not restore it, **then** they see the date and no button. **Given** the 30 days are over or someone already restored it, **then** neither is shown; if it happens while the list is open, "Restore" changes nothing and the screen says so. *(core; web, Android; flows)*

## Edge cases
- Empty: "Nothing was changed."
- Error: "We could not load this. Try again."
- Offline: "Needs a connection", also for "Restore"; the list is not saved on the device.
- Permissions: AC7 and AC12; nobody outside the family.
- An entry that the administrator erased (STORY-113 AC14) says so and shows who and when.
- Older user (Calm): AC3, AC11 and AC12 work in Calm, in Calm sizes ("Restore" at least 64 dp), with nothing cut off at 320x640 and 200% text.
- Doctor: Doctor Mode never shows changes or reasons (v1.1); S6-B1 checks it.

## Out of scope
Restoring a deleted report from this list (it is in Trash, STORY-081); search, filters and printing of changes; notifications about changes; showing confirmations; changes to Activity.
