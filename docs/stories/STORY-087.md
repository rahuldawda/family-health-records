# STORY-087: Download all my data

- **Role:** a member who wants a copy of their records before leaving.
- **Goal:** download everything about me in one archive, from the app or the web.
- **Reason:** REQ-035 "download all my data"; DPDP rights (compliance-reviewer owns the legal wording).
- **Linked:** REQ-035, OD-003, OD-037 and OD-039 (AC10); STORY-113 (the record), STORY-116
- **Slice:** moved from slice 3 to slice 4 (team lead, 20 Dec 2026): the export is mostly documents and their files, which arrive with upload in slice 4. Release gate G25 still blocks the release until this story is done; it is not a slice gate. Built in PR S4-9, after the signed links of PR S4-7. The archive holds the tables that exist when it is built (slice 4: documents, pages and lab values; medicines, policies and emergency cards join with their stories, S4-Q1 = A, team lead, 20 Dec 2026); the README in the archive lists what is included.
- **Size:** one PR (export built on the device from data the user can read; archive format; UI on mobile and web). AC10 is a second, small PR after the v1 part of STORY-113.

## Acceptance criteria
1. **Given** account M, **when** M asks for "Download my data", **then** an archive is produced containing: M's account details, membership and role, M's own profile, every document on P_M as its stored file, every lab value, medicine, policy and emergency card of P_M as JSON with a README explaining fields, and activity log entries where M is the actor. *(integration: `packages/core/test/STORY-087.export-contents.test.ts`)*
2. **Given** the archive, **then** it contains no rows or files from other profiles, except metadata of documents M uploaded for others (type, date, profile name) without their files - working assumption, to confirm with compliance-reviewer. *(integration: same file)*
3. **Given** an export on Android, **then** the archive is saved through the system file picker chosen by the user, not to a shared folder by default. *(UI-mobile: `e2e/mobile/STORY-087-export.yaml`)*
4. **Given** an export on web, **then** the archive downloads in the browser. *(UI-web: `e2e/web/STORY-087-export.spec.ts`)*
5. **Given** the archive is built, **then** it is built on the device from signed links and data the user can already read; no server stores the archive. *(integration: same core test file)*
6. **Given** a large export (synthetic fixture with 200 documents), **then** progress is shown and the export completes without running out of memory (files streamed into the archive one at a time). *(integration: same core test file)*

7. **Given** the owner (OD-003, decided 19 Dec 2026), **when** they choose "Export everything I can see", **then** the archive holds every person in the family with their reports, values, medicines, policies and emergency cards, plus the family's activity log - exactly what the owner can already read, nothing more. *(integration: `packages/core/test/STORY-087.owner-export.test.ts`)*
8. **Given** a caregiver, member or viewer, **then** "Export everything I can see" is not offered and the export routine refuses it. *(UI-mobile: `apps/mobile/test/STORY-087.owner-export-menu.test.tsx`; UI-web: `apps/web/test/STORY-087.owner-export-menu.test.tsx`)*
9. **Given** the owner export, **then** it is built on the device like criterion 5 and streams files like criterion 6. *(integration: owner-export test file)*
10. **Corrections can be looked up (v1; owner OD-037 and OD-039; team lead, 23 Dec 2026). Given** values that were corrected (STORY-113 R1, R4 and R5), **when** someone downloads their data, **then** the archive has a file with one entry per correction, newest first: the test, the report's type and date, the old and the new value with their units, a High or Low mark that was dropped, who changed it, the date and time, and the reason in words. README.txt explains the file.
    - "Download my data" holds the entries about the person's own profile, whoever made them; the owner's family export holds those of everyone. No entry about anybody else is in either.
    - A change that needed no reason says so. Someone who left or deleted their account is "a former member". An entry that the administrator erased (STORY-113 AC14) says so and shows who and when.
    - No corrections: the file is there and empty. **Given** the corrections cannot be read, **then** the download fails with the existing message; it never says that there were none.
    - *(integration: `packages/core/test/STORY-087.export-corrections.test.ts`; that both apps pass the corrections on: `apps/web/test/STORY-087.export-corrections.test.tsx`, `apps/mobile/test/STORY-087.export-corrections.test.tsx`)*
11. **"Last export" means a copy that was saved (OD-003; team lead, 31 Dec 2026). Given** the owner's family export was started and then failed, was stopped or was left, **when** the owner opens the export screen again, **then** "Last export" and the 3-month reminder are what they were before it. **Given** the file was saved, also one that lists some reports as missing, **then** "Last export" shows that day on every device of the owner. A file to which no report could be added, although there are reports, does not count. If the server cannot be told, the file stays saved and the screen keeps the earlier date, or the lines of criterion 12. Activity shows the start and the saved export as two entries. *(database: `backend/supabase/tests/STORY-087_export_saved.test.sql`; integration: `packages/core/test/STORY-087.last-export.test.ts`; UI: `apps/web/test/STORY-087.export-saved.test.tsx`, `apps/mobile/test/STORY-087.export-saved.test.tsx`; UI-web: `e2e/web/STORY-087-last-export.spec.ts`)*
12. **The screen says "none" only when that is so (OD-003, OD-021; team lead and design, 31 Dec 2026). Given** the server has no saved family export, **then** the owner reads "No saved export in the last 12 months." and "Make an export every 3 months, so your family always has a copy." (the server keeps such entries for 12 months, so "never" and "more than a year ago" cannot be told apart, and both get the reminder). **Given** the date is still being read, **then** "Checking your last export...". **Given** it could not be read, also offline, **then** "We could not check when you last exported.", and it is read again when the connection is back. A late answer never replaces the date of an export saved meanwhile. *(core: `packages/core/test/STORY-087.last-export.test.ts`; UI: `apps/web/test/STORY-087.last-export-known.test.tsx`, `apps/mobile/test/STORY-087.last-export-known.test.tsx`)*

## Edge cases
- Empty: no documents: archive with account and profile only.
- Error: one file fails to download: the archive lists it as missing; the user may retry.
- Offline: export needs a connection.
- Permissions: any role can export their own data. So in v1 a correction can be looked up by the person themselves and by the owner. A caregiver cannot look up corrections of the person they care for until STORY-116 (v1.1), unless they are the owner.
- Older user (Calm Mode): in settings, with one button and a plain explanation.
- Doctor: not applicable.

## Out of scope
- Whole-family export for anyone but the owner. Scheduling or reminding the quarterly owner export (OD-003 makes it an owner habit, not an app feature).
