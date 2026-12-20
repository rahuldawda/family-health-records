# Slice 4 acceptance contract, second batch (PRs S4-5 to S4-7)

Owner: qa-lead. Written 20 Dec 2026, before any code, from the stories on `s4/stories` (TRACEABILITY "Slice plan"; S4-Q4, S4-Q6, S4-Q8 decided). Same rules as `SLICE4_ACCEPTANCE.md`: implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead; do not edit, weaken or delete the tests. The first batch (S4-1 to S4-4) is in `SLICE4_ACCEPTANCE.md`. Each section below is owned by one PR and filled only on its branch. All three PRs build on the documents tables of S4-3 (`rls_fixture.psql` plus `rls_documents.psql`).

## S4-5 Leave the family with the owner's approval (STORY-068, cells 11-16; STORY-070 AC6 `leave`)

**Verified how.** `STORY-068_leave.test.sql` (74 checks) passes against a throwaway reference implementation (in my scratch area, not committed) on top of the S4-3 migration, on a scratch copy of the real schema; without the implementation it stops at "relation public.leave_requests does not exist". The `.int` file, the Playwright spec and the Maestro flow are type-checked and linted only.

**Contract (our design; the backend can propose changes, the test wins until they are agreed).**
1. **Table** `public.leave_requests(id, account_id, group_id, status 'pending'|'approved'|'declined', decided_by, decided_at, requested_at)`, RLS forced. Clients only SELECT: the requester sees their own rows, the owner of the group sees the group's rows, nobody else sees any.
2. **Functions, `service_role` only:** `public.request_leave(p_actor uuid, p_now timestamptz default now()) returns uuid` (a second call while one is pending returns the same id; errors `not_found` for someone in no family, `owner_must_transfer` for the owner, AC8) and `public.decide_leave(p_actor uuid, p_request_id uuid, p_approve boolean, p_now timestamptz default now()) returns jsonb {status}` (errors `not_found` for an unknown request or another family's, checked first so cross-family is always 404 (cell 15); `forbidden` for anyone who is not the owner of that family, the requester included (cells 12-14); `not_pending`). Edge Functions `request-leave` `{}` (200 `{request_id}`; 409 `owner_must_transfer`) and `decide-leave` `{request_id, approve: boolean}` (200 `{status}`; 403, 404, 409 `not_pending`; 400 for any other body; 401 without a session).
3. **What an approval does, in one transaction (AC3-AC6, AC9):** the leaver's own profile, and so every document, page and value on it whoever uploaded them, leaves the family; the leaver gets a new group (`groups.created_by` = the leaver) where they are the owner with that profile as `own_profile_id`; the old membership ends; object keys are untouched; documents the leaver uploaded for other profiles stay on those profiles with `uploaded_by` unchanged; managed profiles the leaver created stay in the old family (working assumption B-Q6); a profile taken over by handover is the leaver's own and goes with them (S4-Q4); one `leave` entry in the OLD group, actor = the leaver, no other id or role, no name; a failing log write fails the whole approval and the request stays pending. A decline moves nothing, writes no entry, and the person may ask again later.
4. **Screens (both apps), test ids:** `family-leave` (existing, not for the owner) opens `/family/leave` with `leave-title` "Leave the family", `leave-goes` (your page and the number of reports on it: "2 reports"), `leave-stays` ("Reports you added for other people stay with them." and the number), `leave-confirm` "Ask to leave" (disabled with "Needs a connection" offline), `leave-cancel`; after asking `leave-pending` "Waiting for the owner"; the owner's `family-requests` shows `leave-request-<id>` rows (name, what goes and what stays) with `leave-approve-<id>` "Approve" and `leave-decline-<id>` "Decline"; a declined person sees `leave-declined` "Your request was declined"; the owner opening the page sees `leave-owner-note` "Make someone else the owner first" and no confirm button.

| Criterion | Test |
| --- | --- |
| AC1 request, pending row, owner sees it | pgTAP `STORY-068_leave.test.sql` (RLS reads by role, idempotent request); `STORY-068.leave.int.test.ts` |
| AC2, cells 12-14 only the owner decides | same files (caregiver, requester, viewer; approve and decline) |
| cell 11 owner approves and declines | same files |
| cell 15 cross-family is 404 | same files (five directions and an unknown id) |
| AC3 the profile and its documents move | pgTAP (D_M_M and D_M_C with pages and values); `.int` (a document uploaded by a caregiver) |
| AC4 documents for others stay | pgTAP (a document M uploaded for P_X) |
| AC5 access follows the move | pgTAP (all roles, both directions, controls); `.int` over REST |
| AC6 new group, owner, object keys unchanged | pgTAP; `.int` |
| AC7 decline | pgTAP; `.int`; web e2e ("Your request was declined") |
| AC8 owner refused | pgTAP; `.int` (409); web e2e |
| AC9, cell 16 one ids-only `leave` entry, same transaction | pgTAP (entry, no names, failing log write); `.int` |
| AC10 the leaver sees what goes and stays | `e2e/web/STORY-068-leave-group.spec.ts`; `e2e/mobile/STORY-068-leave-group.yaml` |
| edges: no documents, managed profiles stay, handover profile moves, offline | pgTAP (C leaves; P_X with a login leaves); web e2e (offline) |

**Protected-list additions for this branch (S4-5):** `backend/supabase/tests/STORY-068_leave.test.sql`; `backend/supabase/functions/tests/STORY-068.leave.int.test.ts`; `e2e/web/STORY-068-leave-group.spec.ts`; `e2e/mobile/STORY-068-leave-group.yaml`.

## S4-6 The owner removes a member (STORY-069, cells 7-12; STORY-058 cell 12; STORY-070 AC6 `remove`)

**Verified how.** `STORY-069_remove_member.test.sql` (55 checks) passes against a throwaway reference implementation (scratch area, not committed) on top of the S4-3 migration, on a scratch copy of the real schema; without it the first failure is a missing function. `STORY-069.removed-member-wipe.test.ts` (7 checks) passes against a throwaway `createGroupGuard` and fails without it ("createGroupGuard is not a function"). The `.int` file is type-checked and linted only. The reference's `remove_member` touches `leave_requests`; the tests do not, so S4-6 does not depend on S4-5's table.

**Contract.**
1. `public.remove_member(p_actor uuid, p_target uuid, p_now timestamptz default now()) returns void`, `service_role` only, `p_target` an ACCOUNT id. Errors (`P0001`): `not_found` when the target is not a member of the actor's family or the actor is in none (cell 11: another family's member, an unknown id, a person already removed), checked before `forbidden` (cells 8-10: not the owner, including a member removing themself and a caregiver removing the owner), then `invalid_target` for the owner removing themself (AC3). Edge Function `remove-member` `{account_id}`: 200 `{ok: true}`, 403 `forbidden`, 404 `not_found`, 400 `invalid_target`, 400 for any other body, 401 without a session.
2. **The move is exactly the approved leave's** (STORY-068 contract, section S4-5, point 3): the person's own profile with its documents, pages and values leaves, they own a new group, object keys are untouched, documents they uploaded for others stay with `uploaded_by` unchanged, managed profiles they created stay, a handover profile goes with the person (S4-Q4). It is tested here again because it is a second entry point, so the two PRs may share one function.
3. **Entry (AC4, cell 12):** one `remove` entry in the old group, `actor_account_id` = the owner, `target_account_id` = the removed person, no invite, document or role, no name; none for a refused call; a failing log write fails the removal.
4. **After (AC1, STORY-058 cell 12):** with the same token the removed person gets 0 rows from every table of the old family (profiles, documents, pages, values, memberships, the log, the group itself) and reads exactly their own profile; the old family no longer reads their profile or documents.
5. **AC2 (phone):** `createGroupGuard({ knownGroupId, readGroupId, wipeLocal, signOut })` in `packages/core/src/group-guard.ts`, exported from `@fhr/core`, with `sync()` answering `'ok'` (same group), `'left'` (a different group or none: wipe, then sign out, once; the sign-out still happens when the wipe fails) or `'offline'` (the read threw: nothing is wiped; nothing about the error is logged). The encrypted cache wipe itself is STORY-080 AC5.
6. **No UI test** is written: the story lists none beyond AC2, and the owner's "remove" control belongs to the roles screen of a later story. Say if you want one.

| Criterion | Test |
| --- | --- |
| cell 7 owner removes | pgTAP `STORY-069_remove_member.test.sql`; `STORY-069.remove-member.int.test.ts` |
| cells 8-10, AC6 caregiver, member, viewer denied | same files (also self-removal by a member, a caregiver removing the owner) |
| cell 11 cross-family 404 | same files (five directions, unknown id and actor, a second removal) |
| cell 12, AC4 one ids-only `remove` entry | same files (no name, failing log write fails the removal) |
| AC1, STORY-058 cell 12 0 rows after removal | pgTAP (seven tables, controls); `.int` over REST with the same token |
| AC3 owner cannot remove themself | pgTAP; `.int` (400) |
| AC5 documents handled like an approved leave | pgTAP (D_M_M and D_M_C go, a document for P_X stays, a caregiver with managed profiles, a handover profile, an empty profile); `.int` |
| AC2 phone signs out and wipes | `apps/mobile/test/STORY-069.removed-member-wipe.test.ts` |

**Protected-list additions for this branch (S4-6):** `backend/supabase/tests/STORY-069_remove_member.test.sql`; `backend/supabase/functions/tests/STORY-069.remove-member.int.test.ts`; `apps/mobile/test/STORY-069.removed-member-wipe.test.ts`.

## S4-7 Signed storage links, routing and the download log (STORY-063, STORY-099 AC1-5, STORY-070 AC2)

PENDING-S4-7
