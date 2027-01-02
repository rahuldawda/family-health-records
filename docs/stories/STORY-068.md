# STORY-068: Leave the family with the owner's approval

- **Role:** a member moving out of the family group; the owner approving.
- **Goal:** leave, taking my own profile and its documents; what I uploaded for others stays with them.
- **Reason:** REQ-025 and the owner decision on leaving.
- **Linked:** REQ-025, REQ-023
- **Slice:** moved to slice 4 (team lead, 20 Dec 2026): leaving moves documents, which arrive with upload in slice 4. Built in PR S4-5, after the documents tables of PR S4-3 (TRACEABILITY, slice 4 plan). AC3 moves the rows of the profile-scoped tables that exist when it is built; in slice 4 `documents`, `document_pages` and `lab_values` (S4-Q1 = A); each later slice adds its table to the same pgTAP file. A profile the leaver took over by handover (STORY-065) is their own profile and moves with them (S4-Q4, team lead, 20 Dec 2026: it goes with the person).
- **Size:** one PR (`leave_requests`, request and approve Edge Functions, a single transaction that moves data; contract and pgTAP).

## Acceptance criteria
1. **Given** a caregiver, member or viewer, **when** they request to leave, **then** a pending `leave_requests` row is created and the owner sees it. *(contract: `backend/supabase/functions/tests/STORY-068.leave.int.test.ts`)*
2. **Given** a pending request, **when** anyone except the owner tries to approve it, **then** denied (cells 11-14 below). *(contract: same file)*
3. **Given** the owner approves M's request, **then** in one transaction: P_M and every document on P_M (whoever uploaded it, e.g. D_M_M and D_M_C) with their pages, lab values, medicines, policies and emergency card move out of G1; M's membership in G1 ends. *(pgTAP: `backend/supabase/tests/STORY-068_leave.test.sql`)*
4. **Given** documents M uploaded for other profiles in G1, **then** they stay in G1 on those profiles, with `uploaded_by` = M unchanged. *(pgTAP: same file)*
5. **Given** the move, **then** remaining G1 members can no longer select P_M or its documents, and M can no longer select any G1 profile. *(pgTAP: same file)*
6. **Given** the move, **then** M lands in a new group as its owner (working assumption, pending Q6) and the storage objects are not copied or renamed (object keys unchanged). *(pgTAP: same file)*
7. **Given** the owner rejects, **then** nothing moves and M is told "Your request was declined". *(contract: same file)*
8. **Given** the owner tries to leave, **then** the request is refused with "You are the owner. Make someone else the owner first." until ownership is transferred (STORY-062; OD-010, decided 19 Dec 2026). *(contract: same file)*
9. **Given** approval, **then** activity log entries are written in G1 ("<name> left") and M's offline cache keeps only M's own profile (no change needed). *(pgTAP: same file)*
10. **Given** the request and approval screens, **then** the leaver sees exactly what goes with them and what stays before confirming. *(UI-mobile: `e2e/mobile/STORY-068-leave-group.yaml`; UI-web: `e2e/web/STORY-068-leave-group.spec.ts`)*

### Matrix cells: Approve leaving (moved from STORY-062 by A9, 20 Dec 2026)
pgTAP: `backend/supabase/tests/STORY-068_leave.test.sql`. Contract: `backend/supabase/functions/tests/STORY-068.leave.int.test.ts`. Fixture: STORY-058, plus a pending leave request from M (G1) and from M2 (G2).
| # | Cell | Expected |
| --- | --- | --- |
| 11 | Approve leaving - Owner (M's request) | allowed, both approve and reject |
| 12 | Approve leaving - Caregiver | denied (403) |
| 13 | Approve leaving - Member (own request) | denied (403; cannot self-approve) |
| 14 | Approve leaving - Viewer | denied (403) |
| 15 | Cross-group: O approves M2's request; C, M, V approve M2's; O2 approves M's | denied with 404 |
| 16 | Audit | an allowed approval writes a `leave` entry, ids only (STORY-070 AC12) |

## Edge cases
- Empty: leaver with no documents: only the profile moves.
- Error: failure in the transaction leaves everything in G1.
- Offline: needs a connection.
- Permissions: as above; leaver's managed profiles stay in G1 (working assumption, pending Q6).
- Older user (Calm Mode): leaving is in settings, not Calm Mode tabs.
- Doctor: not applicable.

## Out of scope
- Moving to another existing group (REQ-207). Transfer of ownership itself (STORY-062).
