# STORY-105: Settings, More and the family screens as grouped lists

- **Role:** the owner managing invites and roles for about 15 relatives; a caregiver changing a parent's settings; a parent in Calm Mode looking for one setting; a Member or Viewer who should see only what they may use.
- **Goal:** Settings, More and the family screens read as short grouped lists of plain rows, the way the rest of layout C does, with exactly the same actions for each role as before. Only "Settings" and "Sign out" leave Standard Home (AC7).
- **Reason:** OD-034 (22 Dec 2026). Spec: `docs/design/c-layout-components.md` rows 7 and 8; `docs/design/tokens.md` 6.0.
- **Linked:** OD-034, REQ-028, REQ-027 (Calm Settings); STORY-104 (the parts used), STORY-102 (the Colours and Mode groups behind the existing "How the app looks" row), STORY-062, 066, 068, 069, 071 (the actions on these screens, whose role rules stay as they are)
- **Slice:** not placed yet; the team lead places it. PR C4 in `docs/design/c-layout-components.md` section 2. Needs STORY-104 (C3). **Release:** v1.
- **Size:** one PR (C4), screen by screen on both apps.

## Acceptance criteria
1. **Settings and More. Given** Settings (`SettingsScreen.tsx`, and Calm `.calm-settings`) and More (`MoreScreen.tsx`) on web and Android, and Android `LockSettings.tsx`, **then** the actions that were outlined buttons are rows in grouped lists (STORY-104 AC2, AC3), "Sign out" stays a text button, and the rows keep their order, words, test ids and focus order ("Sign out" in Standard: AC7). *(UI-web: `apps/web/test/STORY-105.settings-groups.test.tsx`; UI-mobile: `apps/mobile/test/STORY-105.settings-groups.test.tsx`)*
2. **Family and people screens. Given** `FamilyScreen.tsx`, `PeopleAndRolesScreen.tsx`, `OpenInvitesScreen.tsx`, `LeaveRequestsScreen.tsx`, `ActivityScreen.tsx` and the person sheet (web `person/PersonSheet.tsx`; Android the same name), **then** each list is a grouped list, a row that opens something ends in a chevron, and words, test ids and focus order are unchanged. *(UI-web: `apps/web/test/STORY-105.family-groups.test.tsx`; UI-mobile: `apps/mobile/test/STORY-105.family-groups.test.tsx`)*
3. **Same actions for each role. Given** an Owner, a Caregiver, a Member and a Viewer, each signed in, **when** they open Settings, More, Family, People and roles, Open invites, Leave requests, Activity and a person sheet, **then** the set of action rows each role sees (by test id) is exactly the set that role sees on `main` before this PR: owner-only actions (invite, remove, approve leaving, change roles, transfer ownership) still appear only for the Owner. The one difference is "Sign out", which Standard Settings now has for every role (AC7). *(UI-web and UI-mobile: both files above, one case per role and screen, compared with a list recorded from `main`)*
4. **Calm. Given** Calm Mode, **then** Calm Settings uses the same grouping with Calm row heights (72) and Calm type, and nothing that Calm showed before is removed. *(UI-web and UI-mobile: settings files above)*
5. **Existing tests. Given** this PR, **then** the existing tests of STORY-062, 066, 068 (including the web Settings row order), 069, 071, 072 and 078 pass unchanged, except the steps that open Settings or sign out from Standard Home (AC7); the qa-lead amends those. *(those existing suites)*
6. **Readable at 200% and in every set. Given** each screen in AC1 and AC2 at 200% text on a 360-wide screen, in each of the four sets, Standard and Calm, **then** no text is truncated, no horizontal scroll appears, and axe reports no violations (web). *(e2e: `e2e/web/STORY-105-screen-groups.spec.ts`)*
7. **Settings and Sign out leave Standard Home (added 23 Dec 2026; `docs/home-order` 831c2741, NAVIGATION.md, "Home region order"). Given** Standard, on web and Android, and an Owner, a Caregiver, a Member and a Viewer, each signed in, **then** Home has no "Settings" and no "Sign out", More has "Settings", and "Sign out" is the last row of Settings and signs the person out. **Given** Calm, **then** nothing changes: "Settings" is in the top bar and "Sign out" is last in Settings. *(UI-web and UI-mobile: settings files above, one case per role and look)*

## Edge cases
- Empty: no open invites, no leave requests or no activity show today's empty text, with no empty group drawn.
- Error: a failed load keeps today's error banner and retry.
- Offline: rows that need a connection keep their disabled state and reason line.
- Permissions: AC3 covers all four roles on every screen in this story; the server-side rules (STORY-058 to STORY-062 pgTAP) are untouched.
- Older user: Calm Settings keeps every row and gains larger, clearer targets (AC4).
- Doctor: none of these screens is shown to a doctor.

## Out of scope
- New settings or actions, other than the Colours and Mode groups that STORY-102 adds inside "How the app looks" (no new row).
- Changing which role may do what (PRD role matrix; STORY-058 to STORY-063).
- Screens still being built in slice 5 (S5-A7 to A11, S5-B4 to B9): each picks up the parts when it merges (c-layout-components.md, opening note).
