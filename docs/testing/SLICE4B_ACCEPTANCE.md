# Slice 4 acceptance contract, second batch (PRs S4-5 to S4-7)

Owner: qa-lead. Written 20 Dec 2026, before any code, from the stories on `s4/stories` (TRACEABILITY "Slice plan"; S4-Q4, S4-Q6, S4-Q8 decided). Same rules as `SLICE4_ACCEPTANCE.md`: implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead; do not edit, weaken or delete the tests. The first batch (S4-1 to S4-4) is in `SLICE4_ACCEPTANCE.md`. Each section below is owned by one PR and filled only on its branch. All three PRs build on the documents tables of S4-3 (`rls_fixture.psql` plus `rls_documents.psql`).

## S4-5 Leave the family with the owner's approval (STORY-068, cells 11-16; STORY-070 AC6 `leave`)

PENDING-S4-5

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
