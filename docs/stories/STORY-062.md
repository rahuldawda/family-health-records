# STORY-062: RLS and admin flows - invite, remove, approve leaving, change roles, transfer ownership

- **Role:** owner (allowed); caregiver, member, viewer (denied).
- **Goal:** only the owner manages who is in the family and with which role.
- **Reason:** owner decision in the role matrix ("Invite or remove members, approve leaving, change roles": yes / no / no / no).
- **Linked:** REQ-023, REQ-025
- **Size:** one PR (RLS on `invites`, `memberships`, `leave_requests`; owner checks inside the admin Edge Functions; pgTAP plus contract tests). Fixture: STORY-058, plus a pending leave request from M (G1) and from M2 (G2).

Actions: **Invite** = create an invite for G1. **Remove** = end another account's membership in G1. **Approve leaving** = approve or reject a pending leave request. **Change role** = update `memberships.role` of another account. **Transfer ownership** = make another account the owner (OD-010, decided 19 Dec 2026; needed before the owner can leave or delete their account).

## Acceptance criteria
pgTAP on direct table writes: `backend/supabase/tests/STORY-062_rls_admin.test.sql`. Contract tests on the Edge Functions: `backend/supabase/functions/tests/STORY-062.admin-actions.test.ts`. Each cell is asserted at both levels.

| # | Cell | Expected |
| --- | --- | --- |
| 1 | Invite - Owner | allowed |
| 2 | Invite - Caregiver | denied (403, no invite row) |
| 3 | Invite - Member | denied |
| 4 | Invite - Viewer | denied |
| 5 | Remove - Owner (removes M) | allowed |
| 6 | Remove - Caregiver (removes M) | denied |
| 7 | Remove - Member (removes V) | denied |
| 8 | Remove - Viewer (removes M) | denied |
| 9 | Approve leaving - Owner (M's request) | allowed, both approve and reject |
| 10 | Approve leaving - Caregiver | denied |
| 11 | Approve leaving - Member (own request) | denied (cannot self-approve) |
| 12 | Approve leaving - Viewer | denied |
| 13 | Change role - Owner (M to caregiver, C to viewer) | allowed |
| 14 | Change role - Caregiver (self to owner, M to viewer) | denied |
| 15 | Change role - Member (self to caregiver) | denied |
| 16 | Change role - Viewer (self to member) | denied |
| 17 | Cross-group - Owner O on G2 | invite into G2, remove M2, approve M2's leave, change M2's role: all denied with 404 (G2 rows are not visible to O) |
| 18 | Cross-group - C, M, V on G2 | all four actions denied with 404 |
| 19 | Cross-group reverse - O2 on G1 | all four actions denied with 404 |
| 20 | Read invites | only O sees G1 invite rows; C, M, V get 0 rows; token hashes never returned to any client |
| 21 | Audit | every allowed action writes an `activity_log` entry (STORY-070) |
| 22 | Transfer ownership - Owner (to C) | allowed (OD-010, decided 19 Dec 2026): in one transaction C becomes owner and O becomes caregiver (team-lead decision 19 Dec 2026; the new owner can change it); the group still has exactly one owner |
| 23 | Transfer ownership - Caregiver / Member / Viewer | denied (403) |
| 24 | Transfer ownership - target without an account (P_X) | refused; only an account with a membership in G1 can become owner |
| 25 | Transfer ownership - cross-group (O to M2) | denied with 404 |
| 26 | Transfer ownership - audit | writes a `role_change` entry for both accounts |

## Edge cases
- Error: role-denied actions on visible rows return 403; actions on rows the caller's RLS does not return return 404; both with a generic body and no membership data.
- Offline: admin screens need a connection and say so.
- Permissions: admin menu hidden for non-owners. *(UI-mobile: `apps/mobile/test/STORY-062.admin-menu.test.tsx`; UI-web: `apps/web/test/STORY-062.admin-menu.test.tsx`)*
- Older user / Doctor: not shown in Calm Mode or Doctor Mode.
- Transfer UI: one explicit confirm naming the new owner. *(UI-mobile: `e2e/mobile/STORY-062-transfer-ownership.yaml`; UI-web: `e2e/web/STORY-062-transfer-ownership.spec.ts`)*

## Out of scope
- A second owner (one owner per group; OD-010 adds transfer only). Behaviour after removal (STORY-069).
