# STORY-062: Owner-only admin - change roles and transfer ownership

- **Role:** owner (allowed); caregiver, member, viewer (denied).
- **Goal:** only the owner decides who has which role, and can hand the family to someone else.
- **Reason:** owner decision in the role matrix ("Invite or remove members, approve leaving, change roles": yes / no / no / no); OD-010 (transfer ownership).
- **Linked:** REQ-023, REQ-025
- **Slice:** 3, PR 2 (the "062a" part of the slice 3 plan; team lead, 20 Dec 2026).
- **Size:** one PR (owner checks inside the admin Edge Functions, RLS on `memberships` writes; pgTAP plus contract tests). Fixture: STORY-058.

**Split (A9, team lead, 20 Dec 2026).** The matrix row "Invite or remove members, approve leaving, change roles" is split by the story that owns each action, so each action's cells are tested in the PR that builds it:
| Action | Cells now in | Slice |
| --- | --- | --- |
| Invite (and reading invites) | STORY-066 cells 8-14 | 3 |
| Change role | this story, cells 1-7 | 3 |
| Transfer ownership (OD-010) | this story, cells 8-12 | 3 |
| Remove | STORY-069 "Matrix cells" | 4 |
| Approve leaving | STORY-068 "Matrix cells" | 4 |

Actions here: **Change role** = update `memberships.role` of another account in G1 to caregiver, member or viewer. **Transfer ownership** = make another account the owner (OD-010; needed before the owner can leave or delete their account).

## Acceptance criteria
pgTAP on direct table writes: `backend/supabase/tests/STORY-062_rls_admin.test.sql`. Contract tests on the Edge Functions: `backend/supabase/functions/tests/STORY-062.admin-actions.int.test.ts`. Each cell is asserted at both levels: a direct write by any client role is always denied (no client has write privileges on `memberships`, slice 2), and the function enforces the role.

| # | Cell | Expected |
| --- | --- | --- |
| 1 | Change role - Owner (M to caregiver, C to viewer) | allowed |
| 2 | Change role - Caregiver (self to owner, M to viewer) | denied (403) |
| 3 | Change role - Member (self to caregiver) | denied (403) |
| 4 | Change role - Viewer (self to member) | denied (403) |
| 5 | Change role - to owner | refused for everyone, the owner included: ownership moves only through cells 8-12 |
| 6 | Change role - cross-group (O changes M2; C, M, V change M2; O2 changes M) | denied with 404 (the target's rows are not visible to the caller) |
| 7 | Change role - audit | writes one `role_change` entry holding ids only: actor, target account, group, old and new role (STORY-070 AC12) |
| 8 | Transfer ownership - Owner (to C) | allowed: in one transaction C becomes owner and O becomes caregiver (team-lead decision 19 Dec 2026; the new owner can change it); the group still has exactly one owner |
| 9 | Transfer ownership - Caregiver / Member / Viewer | denied (403) |
| 10 | Transfer ownership - target without an account (P_X) | refused: only an account with a membership in G1 can become owner |
| 11 | Transfer ownership - cross-group (O to M2) | denied with 404 |
| 12 | Transfer ownership - audit | writes a `role_change` entry for both accounts, ids only |

## Edge cases
- Error: role-denied actions on visible rows return 403; actions on rows the caller's RLS does not return give 404. Both have a generic body and no membership data. A failed transfer changes nothing.
- Offline: admin screens need a connection and say so.
- Permissions: the owner rows (People and roles, Transfer ownership) are hidden for non-owners. *(UI-mobile: `apps/mobile/test/STORY-062.admin-menu.test.tsx`; UI-web: `apps/web/test/STORY-062.admin-menu.test.tsx`)*
- Older user / Doctor: not shown in Calm Mode or Doctor Mode.
- Transfer UI: one explicit confirm naming the new owner. *(UI-mobile: `e2e/mobile/STORY-062-transfer-ownership.yaml`; UI-web: `e2e/web/STORY-062-transfer-ownership.spec.ts`)*
- Empty: no other member with a sign-in: transfer is not possible and the screen says so (FS-10).

## Out of scope
- A second owner (one owner per group; OD-010 adds transfer only).
- Invite, remove and approve leaving: see the split table above.
