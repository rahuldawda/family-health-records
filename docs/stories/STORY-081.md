# STORY-081: Trash - deleted reports kept 30 days, restorable by the uploader or the owner

- **Role:** a caregiver who deleted the wrong report.
- **Goal:** undo a mistaken delete at once, or find the report in Trash and restore it within 30 days.
- **Reason:** REQ-031 "30-day trash ... Restorable by the uploader or the owner"; UI rule "undo instead of are you sure" (`docs/design/NAVIGATION.md`).
- **Linked:** REQ-031, REQ-023 (restore cells in STORY-061), REQ-032
- **Size:** one PR (Move to Trash action with undo, Trash screen on mobile and web).

User-facing copy uses "report", "person" and "family" (NAVIGATION.md terminology); code keeps `document`, `profile`, `group`.

## Acceptance criteria
1. **Given** a user with trash rights (STORY-060) who can also restore the document (owner, or its uploader with caregiver or member role, per STORY-061), **when** they choose "Move to Trash", **then** no confirmation is asked: the report disappears from lists, search, the timeline and filters at once, and an 8-second snackbar offers "Undo"; tapping "Undo" restores it exactly as before. *(UI-mobile: `e2e/mobile/STORY-081-trash-restore.yaml`; UI-web: `e2e/web/STORY-081-trash-restore.spec.ts`)*
2. **Given** a user with trash rights who cannot restore the document themselves (e.g. a member trashing a report someone else added for them), **when** they choose "Move to Trash", **then** an explicit confirm step says only <uploader> or the owner can bring it back; nothing is trashed unless they confirm, and no "Undo" snackbar is shown. Follows OD-011 (restore by matrix, decided 19 Dec 2026). *(UI-mobile: `apps/mobile/test/STORY-081.trash-confirm.test.tsx`; UI-web: `apps/web/test/STORY-081.trash-confirm.test.tsx`)*
3. **Given** Trash, **then** each item shows type, person, who deleted it, and "Deleted permanently in N days" where N = 30 minus whole days since `deleted_at`. *(unit: `packages/core/test/STORY-081.days-left.test.ts`; UI-web/UI-mobile: e2e files above)*
4. **Given** an item the user may restore (owner: anything; caregiver/member: own uploads), **then** a "Restore" button is shown; otherwise the item says "Only <uploader> or the owner can restore this". *(UI-mobile: `apps/mobile/test/STORY-081.trash-screen.test.tsx`; UI-web: `apps/web/test/STORY-081.trash-screen.test.tsx`)*
5. **Given** a restore, **then** the report is back in lists, search and charts exactly as before. *(UI-web, UI-mobile: e2e files above)*
6. **Given** a viewer, **then** Trash shows items read-only with no restore buttons. *(UI-web: trash-screen component test above)*

## Edge cases
- Empty: "Trash is empty".
- Error: undo or restore denied by the server shows the plain message from STORY-061; a failed move leaves the report in place.
- Offline: Move to Trash and Trash need a connection.
- Permissions: per STORY-060/061.
- Older user (Calm Mode): Move to Trash is reached from the report's details in both modes, with the same undo or confirm rule; Trash itself is in settings, not in the three Calm Mode tabs.
- Doctor: no delete or Trash in Doctor Mode.

## Out of scope
- Emptying Trash early by hand. Purge (STORY-082).
