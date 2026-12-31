# STORY-071: Activity log screen, visible to the group

- **Role:** any member, including a viewer.
- **Goal:** read "Priya uploaded a lab report for Papa, 12 Dec 2026".
- **Reason:** "Visible to the group" (REQ-026).
- **Linked:** REQ-026
- **Slice:** 3, PR 6, with STORY-058 (team lead, 20 Dec 2026). In slice 3 the log holds only membership events (STORY-070 AC6). AC3 opens documents, so it is tested once documents exist in slice 4 (S3-Q7, team lead, 20 Dec 2026), but no document screen exists in slice 4, so AC3 moves to the slice that builds the document screen (S4-Q7, team lead, 20 Dec 2026; not placed).
- **Size:** one PR (activity screen on mobile and web).

## Acceptance criteria
1. **Given** entries in the group, **when** any role (owner, caregiver, member, viewer) opens Activity, **then** entries show newest first, each with the actor, the action, the person it was for and the date. Document entries read "<actor> <action> <type> for <person>, <date>". Membership entries read "<actor> invited someone", "<name> joined", "<actor> made <name> a <role>" and "<name> took over their own profile", with the date. Exact wording is the designer's, from the string catalogue. A saved emergency card reads "<actor> saved <person>'s emergency card", or "<actor> saved their own emergency card" (told by the person's id). The date stands on a line of its own, in the muted colour (design, 31 Dec 2026). *(UI-mobile: `apps/mobile/test/STORY-071.activity-screen.test.tsx`; UI-web: `apps/web/test/STORY-071.activity-screen.test.tsx`)*
2. **Given** more than 50 entries, **when** the user scrolls to the end, **then** the next page loads. *(UI-web: `e2e/web/STORY-071-activity-log.spec.ts`; UI-mobile: `e2e/mobile/STORY-071-activity-log.yaml`)*
3. **(The slice that builds the document screen, S4-Q7.) Given** an entry for a document still present, **when** tapped, **then** the document opens; for a trashed or purged document the entry shows "deleted" and is not a link. *(UI-mobile, UI-web: same e2e files)*
4. **Given** an actor whose account was deleted (`actor_account_id` null), **then** the entry shows "former member"; a null actor on a `purge` entry shows "System". *(UI-web: `apps/web/test/STORY-071.activity-screen.test.tsx`; UI-mobile: `apps/mobile/test/STORY-071.activity-screen.test.tsx`)*
5. **Given** the log stores ids only (STORY-070 AC12), **then** names on the screen are looked up from profiles and accounts the reader can see at the time of reading. An entry about a profile the reader cannot see (STORY-058 cells 14-15) never shows that profile's name; it shows a neutral word instead (wording per the designer). *(UI-mobile, UI-web: same component files)*

## Edge cases
- Empty: "No activity yet".
- Error: load failure shows retry.
- Offline: "Activity is available when online" (log not cached).
- Permissions: every role sees every entry in the group.
- Older user (Calm Mode): Activity is in settings, not in the three tabs (Calm Mode arrives in slice 4).
- Doctor: not shown in Doctor Mode.

## Out of scope
- Notifications when something is uploaded or deleted.
