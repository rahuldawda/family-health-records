# STORY-081: Trash - deleted reports kept 30 days, restorable by the uploader or the owner

- **Role:** a caregiver who deleted the wrong report.
- **Goal:** delete a report with a reason, undo a mistake at once, or find the report in Trash and restore it within 30 days.
- **Reason:** REQ-031 "30-day trash ... Restorable by the uploader or the owner"; UI rule "undo instead of are you sure" (`docs/design/NAVIGATION.md`). OD-037 (owner, 23 Dec 2026): a report can be deleted at any time, with a reason that is logged.
- **Linked:** OD-039, OD-037, OD-038, OD-011, REQ-031, REQ-023 (restore cells in STORY-061), REQ-032; STORY-113 (the reason and the history), STORY-115 (adds single values to Trash); `docs/design/contracts/CORRECTIONS.md` sections 4, 5 and 9
- **Slice:** 6, S6-B5; after the v1.1 part of STORY-113 (R3 and R6), before STORY-115. **Release:** v1.1, web and Android (owner, 23 Dec 2026, OD-039; OD-037 had moved it to v1 the same day).
- **Size:** one PR (Move to Trash with the reason and undo, Trash screen on mobile and web). The database part is the v1.1 part of STORY-113.

User-facing copy uses "report", "person" and "family" (NAVIGATION.md terminology); code keeps `document`, `profile`, `group`.

## Acceptance criteria
1. **Given** a user with trash rights (STORY-060) who can also restore the document (owner, or its uploader with caregiver or member role, per STORY-061), **when** they choose "Move to Trash", **then** one step asks for a reason (a fixed list, or "Something else" with text; STORY-113 R3); nothing is trashed without it, and "Cancel" changes nothing. There is no second question. The report then disappears from lists, the timeline and, once they exist (v1.1), search and filters at once, and an 8-second snackbar offers "Undo"; tapping "Undo" restores it exactly as before. *(UI-mobile: `e2e/mobile/STORY-081-trash-restore.yaml`; UI-web: `e2e/web/STORY-081-trash-restore.spec.ts`)*
2. **Given** a user with trash rights who cannot restore the document themselves (e.g. a member trashing a report someone else added for them), **when** they choose "Move to Trash", **then** the same step also says that only <uploader> or the owner can bring it back; nothing is trashed without a reason, and no "Undo" snackbar is shown. Follows OD-011 (restore by matrix, decided 19 Dec 2026). *(UI-mobile: `apps/mobile/test/STORY-081.trash-confirm.test.tsx`; UI-web: `apps/web/test/STORY-081.trash-confirm.test.tsx`)*
3. **Given** Trash, **then** each item shows type, person, who deleted it, the reason, and "Deleted permanently in N days" where N = 30 minus whole days since `deleted_at`. *(unit: `packages/core/test/STORY-081.days-left.test.ts`; UI-web/UI-mobile: e2e files above)*
4. **Given** an item the user may restore (owner: anything; caregiver/member: own uploads), **then** a "Restore" button is shown; otherwise the item says "Only <uploader> or the owner can restore this". *(UI-mobile: `apps/mobile/test/STORY-081.trash-screen.test.tsx`; UI-web: `apps/web/test/STORY-081.trash-screen.test.tsx`)*
5. **Given** a restore, **then** the report is back in lists, search and charts exactly as before. *(UI-web, UI-mobile: e2e files above)*
6. **Given** a viewer, **then** Trash shows items read-only with no restore buttons. *(UI-web, UI-mobile: trash-screen component tests above)*
7. **Given** a report that is moved to Trash, restored or brought back with "Undo", **then** the change history has an entry for it (STORY-113). Restoring asks for no reason (STORY-113 R6, open with the owner: a yes changes that line). **Given** the server refuses the move or does not answer, **then** the reason that was typed stays. *(unit: `packages/core/test/STORY-081.trash-reason.test.ts`)*
8. **Given** a report with values, **then** the step in criterion 1 says that its values stay in the charts, marked "Source deleted" (OD-038), and leads to them so that single values can be deleted first. **When** the report is in Trash or purged, **then** they are in the charts with that mark. *(UI-mobile, UI-web: trash-confirm component tests and e2e files above)*

## Edge cases
- Empty: "Trash is empty".
- Error: undo or restore denied by the server shows the plain message from STORY-061; a failed move leaves the report in place.
- Offline: Move to Trash and Trash need a connection.
- Permissions: per STORY-060/061.
- Older user (Calm Mode): Move to Trash is reached from the report's details in both modes, with the same reason step and undo; Trash itself is in settings, not in the three Calm Mode tabs.
- Doctor: no delete or Trash in Doctor Mode.

## Out of scope
- Emptying Trash early by hand. Purge (STORY-082). Deleting one value (STORY-115) or all values of a report (STORY-118, waits for the owner).
