# STORY-071: Activity log screen, visible to the group

- **Role:** any member, including a viewer.
- **Goal:** read "Priya uploaded a lab report for Papa, 12 Dec 2026".
- **Reason:** "Visible to the group" (REQ-026).
- **Linked:** REQ-026
- **Size:** one PR (activity screen on mobile and web).

## Acceptance criteria
1. **Given** entries in the group, **when** any role (owner, caregiver, member, viewer) opens Activity, **then** entries show newest first as "<actor> <action> <type> for <person>, <date>". *(UI-mobile: `apps/mobile/test/STORY-071.activity-screen.test.tsx`; UI-web: `apps/web/test/STORY-071.activity-screen.test.tsx`)*
2. **Given** more than 50 entries, **when** the user scrolls to the end, **then** the next page loads. *(UI-web: `e2e/web/STORY-071-activity-log.spec.ts`; UI-mobile: `e2e/mobile/STORY-071-activity-log.yaml`)*
3. **Given** an entry for a document still present, **when** tapped, **then** the document opens; for a trashed or purged document the entry shows "deleted" and is not a link. *(UI-mobile, UI-web: same e2e files)*
4. **Given** an actor whose account was deleted, **then** (`actor_account_id` null), the entry shows "former member"; a null actor on a `purge` entry shows "System". *(UI-web: `apps/web/test/STORY-071.activity-screen.test.tsx`)*

## Edge cases
- Empty: "No activity yet".
- Error: load failure shows retry.
- Offline: "Activity is available when online" (log not cached).
- Permissions: every role sees every entry in the group.
- Older user (Calm Mode): Activity is in settings, not in the three tabs.
- Doctor: not shown in Doctor Mode.

## Out of scope
- Notifications when something is uploaded or deleted.
