# STORY-116: Look up what was changed, by whom and why

- **Role:** a daughter who sees that a value differs from last month; an owner checking what happened to a report.
- **Goal:** find every correction and deletion of a person's readings and reports, with the old value and the reason.
- **Reason:** OD-037, owner, 23 Dec 2026: changes must "be logged so it can retrieved and reviewing in the future if required."
- **Linked:** OD-037, OD-038; `docs/design/contracts/CORRECTIONS.md` section 6 (HC-1); REQ-026, REQ-035; STORY-113 (the record), 114, 115, 081, 071 (Activity), 087 (Download my data).
- **Slice:** 5, after STORY-115. **Release:** v1, web and Android.
- **Size:** one PR: one read-only list, the links to it, and the export file.

## Acceptance criteria
Tests: core = `packages/core/test/STORY-116.changes.test.ts` (unit); web, Android = `apps/web/test/STORY-116.changes-screen.test.tsx`, `apps/mobile/test/STORY-116.changes-screen.test.tsx`; flows = `e2e/web/STORY-116-changes.spec.ts`, `e2e/mobile/STORY-116-changes.yaml`; export = `packages/core/test/STORY-116.export-changes.test.ts` (integration).
1. **One entry. Given** a corrected value, **then** its entry shows the test name, the report's type and date, the old and the new value with their units ("1820 mg/dL changed to 182 mg/dL", in words, not only an arrow), who did it, when (date and time of the device), and the reason. *(core; web, Android)*
2. **Each kind in words. Given** the changes R1 to R6 of STORY-113, **then** each has its own plain sentence, for example "Reading deleted" or "Report restored". A change that needed no reason says "No reason was asked". *(core; web, Android)*
3. **From the reading or the report. Given** a reading or report with changes, **then** its details say that it was changed, with a link to its entries. One that was never changed says nothing. *(web, Android; flows)*
4. **Also for what is gone. Given** the list of all changes of a person, opened from Activity, **then** it holds every entry, newest first, including those of deleted readings and of deleted and purged reports, also after Activity has dropped its own entry (12 months). *(web, Android; flows)*
5. **Where it began. Given** a reading with changes, **then** the last line of its history says what was first read from the report or typed in. *(core; web, Android)*
6. **Read only. Given** any role, **then** there is no way to edit or delete an entry. *(web, Android; the database rule is STORY-113 AC5)*
7. **Who sees it.** As STORY-113 AC9 (follows CD-Q4). **Given** a change by someone who left or deleted their account, **then** it says "a former member". *(core; web, Android)*
8. **A long list. Given** 200 entries, **then** the newest are shown first and "Show older changes" loads more until all are shown. *(core; web)*
9. **In the download. Given** "Download my data" (STORY-087), **then** the archive has a file with the person's changes, described in README.txt; the owner's family export has everyone's. A deleted reading is marked as deleted there, not listed as a normal result. *(export)*
10. **No traces. Given** the list is opened, **then** no value or reason is in an address, a log or browser storage. *(core; web flow)*

## Edge cases
- Empty: "Nothing was changed."
- Error: "We could not load this. Try again."
- Offline: "Needs a connection"; the list is not saved on the device.
- Permissions: AC7; nobody outside the family.
- An entry that the administrator erased (STORY-113 AC14) says so and shows who and when.
- Older user (Calm): AC3 works in Calm, in Calm sizes, with nothing cut off at 320x640 and 200% text. The list for a whole person is in Standard only, like Activity.
- Doctor: Doctor Mode never shows changes or reasons (v1.1); S6-B1 checks it.

## Out of scope
Restoring (Trash: STORY-081, 115); search, filters and printing of changes; notifications about changes; showing confirmations; changes to Activity.
