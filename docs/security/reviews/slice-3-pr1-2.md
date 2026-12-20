# Security review: slice 3 backend PR 1 and PR 2

Reviewer: security-engineer · Date: 20 Dec 2026 · Branch `int/s3` at `cf7dae8` (commits `1f135d5` PR 1, `c9da8af` PR 2) ·
Standards: OWASP ASVS 5.0 level 2 (V8 authorization, V2 business logic, V16 logging, V11 cryptography), MASVS v2 not affected (backend only).
Inputs: `docs/testing/SLICE3_ACCEPTANCE.md` sections 3.1 to 3.4 and 11, `docs/adr/ADR-003-addendum-slice3.md`, `docs/security/THREAT_MODEL.md`
(S3, S8, F1, F5, F8, 6.2).

## Verdict

**Approved with conditions. No blocking finding (no High or Critical).**
- **M1 has to be fixed before PR 3 merges.** It is a one-line fix and better done in PR 2. PR 3's under-18 deletion turns M1 from "an owner who
  cannot act" into "no owner at all".
- L1 to L7 and I1 to I5 are not blocking. Each one names a fix and who owns it.

## Scope and how it was checked

- I read both migrations, the five Edge Functions, `_shared/authed.ts`, `_shared/rest.ts`, `_shared/invite.ts` and the `config.toml` blocks. I
  diffed `redeem_invite` against `20261219130100`: the only change is the `join` insert (comments aside).
- I applied all five migrations to a throwaway **PostgreSQL 16** cluster with a stub `auth` schema (`auth.uid()`, `auth.users`,
  `auth.identities`) and the Supabase roles. I also copied Supabase's default privileges for objects created in `public`, taken from
  `https://raw.githubusercontent.com/supabase/postgres/develop/migrations/db/init-scripts/00000000000000-initial-schema.sql` (read 20 Dec
  2026). The cluster used synthetic ids only and is not committed. It is **not** the Supabase stack: Postgres 17, real Auth and PostgREST were
  not run.
- No pgTAP, no Edge Function runtime, and the backend engineer's harness was not re-run. CI's `db` and `functions` jobs remain the evidence for
  the acceptance tests.

## What holds (checked)

| Item | Result |
| --- | --- |
| Definer functions: empty `search_path` | Every `SECURITY DEFINER` function in `public` and `app` has `proconfig = {search_path=""}` (catalog query on the scratch DB). |
| EXECUTE grants | In `public`, `anon` can execute only `ping()`. `authenticated` can execute `ping()` and `withdraw_my_consent()` (slice 2). The four admin functions and `purge_activity_log` can be executed by `service_role` only. `app.group_of` can be executed by nobody but its owner, so a member cannot ask for another account's group. `app.my_group_id` kept its `authenticated` grant across `create or replace`. `app.profiles_guard` can be executed by nobody. |
| `verify_jwt = false` functions | All four PR 2 functions get the caller through `callerId` -> `userIdOf` (Auth `GET /auth/v1/user`, anonymous users refused), as `redeem-invite` does in slice 2. A missing or bad session gets 401 before the body is read. The actor is always the session's user id and never a body field. Bodies are strict: an extra key, `__proto__` included, is refused. `purge-activity-log` checks `x-job-secret` with the constant-time `hasSecret` before anything else. |
| One group helper | `app.group_of` is the only definition of "which group". `my_group_id`, and through it `my_role`, `in_my_group` and every policy, use it, and so do all four admin functions. PR 3's age gate goes into `group_of` once (see I4 for the two places that do not go through it). |
| Never two owners | The unique partial index `memberships_one_owner_per_group` is not deferrable, and a transfer demotes the owner before it promotes the target. 40 rounds of 4 concurrent calls (two transfers to different targets, an owner role change, a caregiver self-promotion) ended with exactly one owner every time. Each round wrote exactly one owner-to-caregiver and one to-owner log entry. |
| Never zero owners | A transfer is one transaction, and `change_member_role` refuses to target the owner (`invalid_target`) or to give anyone `owner` (`invalid_role`). The row count holds. The owner's *ability to act* does not: see **M1**. |
| No self-promotion | `change_member_role` needs the actor to be the owner and refuses `owner` as the new role. Clients have no write privilege on `memberships`. A caregiver calling it on themselves with `owner` gets `forbidden`. |
| `create_invite` (L6) | Refuses `owner` (`invalid_role`), requires `p_adult_confirmed = true`, and refuses a handover (`handover_invalid`) before anything is written. |
| Token | 32 bytes from `crypto.getRandomValues` (256 bits), 43 base64url characters. Only the SHA-256 is sent to the database (`tokenHashArg`), and the table enforces `octet_length(token_hash) = 32` and uniqueness. The link is `${WEB_ORIGIN}/join#t=<token>`, which matches the web client (`apps/web/src/main.tsx:24` reads `location.hash`). A plain SHA-256 is enough for a 256-bit random secret. |
| Activity log | IDs, an action word and role words only (no free-text column). RLS is enabled and forced. `authenticated` has SELECT only, through `group_id = (select app.my_group_id())`, and `anon` has nothing. Every entry is written in the same transaction as its action. |
| Logs | No `console.*` call in any new function. Errors are fixed codes, and the catch-all answers a bare 500. The database raises P0001 with a fixed code and no values. |
| Retention bound | Through the job it is bounded: the Edge Function passes no `p_now`, so the cutoff is `now() - 12 months`. The SQL function trusts any `p_now` it is given: see **L4**. |
| Handover refused until PR 5 | `create_invite` refuses `p_claim_profile_id` (line 136). The slice 2 redeem branch is still there for rows the app cannot create: see **L7**. |

## Findings

### M1 (Medium, required before PR 3): ownership can be transferred to a member who cannot act

`backend/supabase/migrations/20261220110000_slice3_admin_invites.sql:94`. `transfer_ownership` checks that the target has a membership in the
group, but not that the target is *live* (`app.group_of(p_target)`, meaning both consents not withdrawn and, from PR 3, the age gate passed).

Reproduced on the scratch DB:
1. A member withdraws consent.
2. The owner transfers ownership to that member, and the call succeeds.
3. The new "owner" gets `not_found` from every admin function. The former owner is now a caregiver and gets `forbidden`.
4. The family has nobody who can invite, change roles or (PR 4) approve children. Only a database admin can repair it.

This also undoes the slice 2 rule that an owner must hand over before withdrawing (`owner_must_transfer`).

How it can happen:
- **Now:** a stale member list in the owner's app. RLS hides the withdrawn member, but a cached list or the activity log's `actor_account_id`
  still holds the id.
- **From PR 3:** a member who joined but has not finished FS-1 is visible and can be chosen. If that person then enters an under-18 date,
  `save_about_you` deletes the account, the membership cascades, and the family has **zero** owners.

Fix: add one line after line 94. I tried it on the scratch DB: the withdrawn target gets `invalid_target` and nothing changes, and a live target
still works.
```sql
  if app.group_of(p_target) is distinct from v_group then raise exception 'invalid_target' using errcode = 'P0001'; end if;
```
- It comes after `forbidden`, so the contract's error order (section 3.3) and the cross-group `not_found` are unchanged.
- The protected `STORY-062_rls_admin.test.sql` only transfers to live targets (a2, a1), so it should pass unchanged.
- **qa-lead**: add a cell for "the target withdrew consent" (and, in PR 3, "the target has not confirmed their age"): expect `invalid_target`, no
  change, no entry.
- **Team lead**: should `change_member_role` also refuse a non-live target? It does no harm today, so I do not require it.

### L1 (Low): lock-order inversion lets any member make the owner's transfer fail with a deadlock

`20261220110000_slice3_admin_invites.sql:58-59` and `:90-91`. Both functions lock the actor's row first, then the target's, and they take these
locks before the `forbidden` check.

Reproduced: a member's `change_member_role(member -> owner)` runs at the same time as the owner's `transfer_ownership(owner -> member)`. Each
takes its first lock, then waits for the other's. Postgres aborts the owner's transfer with `40P01`, which the Edge Function answers as 500.
The invariants hold, so this is a nuisance, not a breach. Non-owners can also briefly hold `FOR UPDATE` locks on other members' rows.

Fix: lock both rows in one statement in a fixed order, then read the roles without locking. Use this in both functions:
```sql
  perform 1 from public.memberships m
   where m.group_id = v_group and m.account_id in (p_actor, p_target)
   order by m.account_id for update;
```

### L2 (Low): `create_invite` reads the owner's role without a lock

`20261220110000_slice3_admin_invites.sql:132`. Without a lock, a transfer committing at the same moment lets the outgoing owner create one more
invite. Fix: add `for share` to the select (`list_open_invites` is read-only and can stay as it is).

### L3 (Low): `service_role` holds more on `activity_log` than it needs, and the "nobody gets TRUNCATE" claim is not true

`20261220100000_slice3_schema_activity_log.sql:71-73`.
- **Where the extra privileges come from:**
  - Line 71 revokes from `public, anon, authenticated` but not from `service_role`.
  - Supabase's default privileges give every new table in `public` `ALL` to `service_role`.
  - With those defaults copied, the scratch DB shows `service_role` with SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER.
  - Please confirm on the real stack with `has_table_privilege('service_role', 'public.activity_log', 'TRUNCATE')`.
- **What is inaccurate or contradicts what:**
  - The comment on line 72 and the ADR addendum both say "nobody can TRUNCATE"; that is wrong for `service_role`.
  - THREAT_MODEL S8 says "no update/delete grant to anyone". The contract (section 3.2) grants `service_role` update and delete.
- **What is actually needed:**
  - Nothing needs UPDATE.
  - The purge is `SECURITY DEFINER` (it runs as the table owner), so it needs no DELETE grant.
  - The protected `STORY-070_activity_log.test.sql` pins only INSERT for `service_role` (line 42).
  - `helpers/slice3.ts` deletes over the test's direct database connection, which I assume is the superuser.

Fix: in a new migration,
```sql
revoke all on table public.activity_log from service_role;
grant select, insert on table public.activity_log to service_role;
```
Then **qa-lead** aligns section 3.2, the backend engineer fixes the comment and the ADR addendum, and I align S8.

This does not protect the log from someone holding the secret key: they can still delete the family's groups, and the entries cascade with them.
THREAT_MODEL S10 (key custody) is the control for that case.

### L4 (Low): `purge_activity_log` deletes whatever `p_now` says

`20261220100000_slice3_schema_activity_log.sql:82-92`. A future `p_now` (for example 2100) deletes the whole log. The job passes none, and today
`service_role` can `DELETE` directly anyway, so this only matters once L3 is done.

Fix (the protected test passes a past time, so it is unaffected):
```sql
  if p_now is null or p_now > now() + interval '5 minutes' then raise exception 'invalid_now' using errcode = 'P0001'; end if;
```

### L5 (Low): no rate limit and no cap on invites or admin calls

`create-invite/index.ts`, `change-role`, `transfer-ownership`, `list-invites`. The contract defers this (section 11) and THREAT_MODEL F5 leaves
the value OPEN. Only owners can create invites, but a stolen owner session could fill `invites` and `activity_log` (free-tier database size), and
every call costs an Auth lookup and a function invocation.

Proposal for the backend engineer, with the value to be confirmed in the threat model:
- `withinLimit('create_invite', userId, 20)` per hour, using the existing HMAC-keyed limiter, answering 429.
- At most 20 open invites per group, enforced in `create_invite`.

### L6 (Low): the response that carries the invite link is cacheable

`create-invite/index.ts:39` (and `_shared/invite.ts:55`). The 200 body holds the bearer secret (the link) but has no `Cache-Control: no-store`
(ASVS V14 data protection, sensitive data in HTTP responses). Fix: add `'cache-control': 'no-store'` to `reply`'s headers. It is harmless for
every caller.

### L7 (Low, accept until PR 5): `redeem_invite` still has the slice 2 handover branch

`20261220100000_slice3_schema_activity_log.sql:156-168`. An invite row with `claim_profile_id` (only an admin script can create one, since
`create_invite` refuses) would still hand the profile over, with no `handover` entry and no under-18 check. The protected
`STORY-067_redeem_invite` pins this branch, so do not change it before PR 5.

Before PR 5 ships, the owner can run this read-only check on hosted; it should return 0:
```sql
select count(*) from public.invites where claim_profile_id is not null and used_at is null;
```

## Informational

- **I1: retention is not scheduled yet.** `purge-activity-log` is not in any workflow, ops script or `docs/CI.md` yet. Until devops-release adds
  it to the daily job and the deploy list, OD-021 (12 months) is not enforced. The same goes for the four PR 2 functions in the deploy list.
- **I2: prototype lookup on the status map.** `code in DB_STATUS` (all four functions) also matches prototype keys such as `constructor`. Only
  our fixed codes reach it, and the worst case is a 500. Prefer `Object.hasOwn(DB_STATUS, code)`. `redeem-invite` has the same pattern.
- **I3: what the log keeps about people.**
  - Entries keep `actor_account_id` and `target_account_id` of a member who withdrew consent, and the rest of the family can read them. These are
    ids only, and the contract defers the decision (section 11).
  - `target_account_id` is not a foreign key, so it outlives account deletion for up to 12 months. The account-deletion story (THREAT_MODEL 6.12)
    should decide whether erasure nulls it.
- **I4: two checks in PR 3 do not go through `group_of`.** `app.subject_has_consent` and the "own row" clause of
  `memberships_select_own_or_group` repeat the consent check outside `group_of`. Contract section 3.5 already asks PR 3 to put the gate on the own
  row, and I will re-check both in the PR 3 review.
- **I5: provider-side database logs.** Postgres server logs print key values in the DETAIL of a unique violation. No path here should raise one
  (demote before promote, 256-bit tokens). This is provider-side only and is noted for the logging inventory.

## Requested follow-ups

| Owner | Item |
| --- | --- |
| backend-engineer | M1 (before PR 3, prefer in PR 2), L1, L2, L3, L4, L6. Optional: L5, I2 |
| qa-lead | M1 test cells. Section 3.2 wording for L3 |
| devops-release | I1: daily `purge-activity-log` job and deploy list |
| security-engineer | THREAT_MODEL S8 wording after L3. F5 rate-limit values (L5). PR 3 review of I4 |
| team lead | Whether `change_member_role` should also refuse a non-live target (M1 note) |
