# Security review: slice 3 PR 3 (age gate, STORY-100) and the fixes for the PR 1-2 findings

Reviewer: security-engineer · Date: 20 Dec 2026 · Branch `int/s3` at `130ceac`. Commits reviewed:
- `c38d1dd` (PR 3): migration `20261220120000_slice3_age_gate.sql`, Edge Functions `save-about-you` and `get-about-you`, `config.toml`.
- `a69a4a1` and `6644027`: the fixes for M1, L1 to L6 and I2 of `slice-3-pr1-2.md`, and the ADR-003 addendum.

Standards: OWASP ASVS 5.0 level 2 (V8 authorization, V2 business logic, V14 data protection).

## Verdict

**Blocked on one High (H1). The PR 1-2 fixes are approved.**

H1 is a short fix: one `delete` in `save_about_you` and one integration-test check. After it, PR 3 is approved, with M2 to be decided by
compliance before slice 3 ships.

## How it was checked

- I read the PR 3 migration and both functions, and the protected `STORY-100_age_gate.test.sql`.
- I applied all six migrations to a throwaway **PostgreSQL 16** database (synthetic ids, not committed). It had:
  - the Supabase roles and their default privileges;
  - a stub `auth` schema: `users`, `identities`, `sessions` and `refresh_tokens`, with foreign keys I wrote myself.
- It is **not** the Supabase stack: GoTrue's real schema, Postgres 17 and the Edge runtime were not run. QA's pgTAP AC8 checks (lines 180-182)
  remain the evidence that sessions and refresh tokens cascade on the real schema.
- GoTrue's audit-log code was read from `https://raw.githubusercontent.com/supabase/auth/master/internal/models/audit_log_entry.go` on
  20 Dec 2026. That is `master`, not the pinned v2.199.0.

## The points the team lead asked about

| Point | Result |
| --- | --- |
| The gate lives in `app.group_of` | Yes. `group_of` = live consent **and** `app.age_gate_open`. `age_gate_open` = `age_confirmed_at` is set **and** `app.is_adult(own profile's date of birth, confirmation day in Asia/Kolkata)`. `my_group_id`, `my_role`, `in_my_group`, the policies and all four admin functions follow. The caller's own `memberships` row is gated too. On the scratch DB a joiner before FS-1 saw 0 memberships, profiles, groups and log rows, and 1 accounts row. A date of birth edited by hand to under 18 after confirmation closes the gate again. |
| Under-18 path: order | As described: activity entries, then the invite (`used_by` null, `refused_reason`), the claim, the profile (detached or deleted), the account (memberships and consents cascade), and the auth user (identities and sessions cascade). The refusal *returns*, so the deletions stand. The typed date is never written. |
| Under-18 path: nothing kept | **Not met.** See **H1** (Auth's audit log) and **M2** (the founder's name). |
| No session survives | Sessions and refresh tokens go with `auth.users` (scratch DB with my stub keys; QA's pgTAP checks the real schema). An access token already issued stays valid by signature until it expires (at most 1 h), but it authorises nothing: no account means RLS returns nothing, and our functions answer 401 because Auth no longer finds the user. Slice 4's storage paths must also rely on RLS, and they will. |
| L2 uses `for update` | Yes, `20261220110000_slice3_admin_invites.sql:139`. It also makes the cap race-free. 30 concurrent `create_invite` calls by one owner gave exactly 20 invites and 10 `too_many_open_invites`. |
| L5 key is `sha256('create_invite:'‖account id)`, not an HMAC | **Accepted.** See "On the L5 limiter key" below. |
| 409 / 429 | **Accepted.** `rate_limited` is 429 (try later). `too_many_open_invites` is 409, a state conflict that waiting will not fix until an invite is used or expires. Optional: add `Retry-After` to the 429; slice 2's 429s do not send it either. |

### On the L5 limiter key

The slice 2 limiter uses an HMAC for a reason: IP addresses and Google subjects come from a small or guessable space and are not stored
anywhere else. An account id is different:
- It is a random UUIDv4: **122** random bits, not 128 as the ADR says.
- It is already stored in plain text in `accounts`, `invites.created_by` and `activity_log`.

So the hash is pseudonymous, not anonymous: anyone who can read the database can hash each account id and link a row to its owner. The row
then reveals only "this owner created invites in this hour", and `invites.created_by` and `created_at` already say that. No secret in the
database is the better trade.

Two wording fixes in the ADR addendum (security section, L5):
1. "128-bit" should be "122-bit (UUIDv4)".
2. "the table holds no readable account id" should say the key is pseudonymous: it can be linked by anyone who can read `accounts`.

## PR 1-2 fixes (approved)

| Finding | Result |
| --- | --- |
| M1 | `transfer_ownership` and `change_member_role` answer `invalid_target` for a target who cannot act. Checked on the scratch DB: unconfirmed target refused, confirmed target accepted. The order `not_found`, `forbidden`, `invalid_target` is kept. |
| L1 | Both rows are locked in one statement ordered by account id. 40 rounds of the race that deadlocked before (member call against owner transfer, both directions, 4 at a time) gave no deadlock and exactly one owner each time. |
| L2 | `for update` (above). |
| L3 | With Supabase's default privileges copied, `service_role` has SELECT and INSERT only; `authenticated` has SELECT. ADR wording corrected. |
| L4 | `purge_activity_log` answers `invalid_now` for a future time and for null. |
| L5 | Cap and hourly limit work. Refused calls are rolled back and do not count: 30 attempts left `hits = 20`. The next window allows again. |
| L6 | `cache-control: no-store` on the create-invite 200 response. |
| I2 | `statusOf` uses `Object.hasOwn`. |
| I1 | Checked, as asked: `purge.yml` has the "Purge activity log" step (`always()`, its own step). The deploy has no `--only` list. `ops/deploy-smoke.ts:19` lists the 7 slice 3 functions. |

Definer functions after PR 3: every `SECURITY DEFINER` function in `public` and `app` has an empty `search_path`. In `public`, anon can execute
only `ping()`. `get_about_you` and `save_about_you` can be executed by service_role only. The two new functions are `verify_jwt = false` and use
`authedPost`: the session is checked by Auth, the actor comes from the session, and the body is strict. Neither function logs anything or echoes
the name or the date.

## Findings

### H1 (High, blocking): Auth's own audit log keeps the refused minor's email, Google name and IP address

`backend/supabase/migrations/20261220120000_slice3_age_gate.sql:131-145`. Supabase Auth writes a row to `auth.audit_log_entries` for each
sign-up, sign-in and token refresh. In the code I read (`internal/models/audit_log_entry.go`, `master`):
- the row's `payload` holds `actor_id`, `actor_username` (the **email**) and `actor_name` (`full_name` from user metadata, which is the Google
  name);
- the row's `ip_address` column holds the IP address.

The table has no foreign key to `auth.users`, so nothing cascades when the user is deleted. Nothing in our code purges it. The nightly
`pg_dump` (`ops/backup.sh:45`) copies the whole database, so these rows also go into every backup.

Effect: every under-18 refusal leaves the child's email, name and IP address in the database indefinitely, and the person cannot see or remove
them. STORY-100 AC8 requires "nothing kept". The contract's AC8 list does not name `auth.audit_log_entries`, so the tests pass and the gap is
in the contract as well as the code. Compliance should confirm the legal weight; I treat it as High because it happens on every refusal and is
never cleaned up.

Fix:
1. In the under-18 branch, before `delete from auth.users`:
   ```sql
   delete from auth.audit_log_entries where payload->>'actor_id' = p_account_id::text;
   ```
   The function already deletes from `auth.users`, so its owner very likely has the rights; confirm on the local stack.
2. **qa-lead**: add to `STORY-100.save-about-you.int.test.ts` (AC8), which signs in through real Auth: after the refusal,
   `select count(*) from auth.audit_log_entries where payload->>'actor_id' = '<id>'` is 0, and no row's `payload::text` contains the email.
   Also add `auth.audit_log_entries` to contract section 2's AC8 list.
3. While there, check `auth.flow_state` for rows with the user's id. It should hold none for `signInWithIdToken`, but I did not verify that.
4. **Owner (later):** Auth has a configuration flag (`DisablePostgres` on `AuditLogConfiguration`) that stops audit rows being written to the
   database. I did not verify whether hosted Supabase lets you set it, or what it is called in the dashboard; please check.
5. **Backups:** dumps taken before the refusal still hold the rows until they expire. The account-deletion section of the threat model (6.12)
   covers expiry for deletions; I will extend it to this refusal.

Slice 2 has the same gap: `remove_orphan_auth_users` leaves audit rows for orphan users (adults). That one is Low; fix it the same way.

### M2 (Medium, compliance to decide before slice 3 ships): an under-18 founder's name stays in the detached bootstrap profile

`20261220120000_slice3_age_gate.sql:129` and `:138-139`. The code treats every claimed profile as a handover and detaches it (decision B). The
bootstrap founder's pre-made profile is a claimed profile, but:
- it was not made by a caregiver (`managed_by` is null);
- it has no managed consent;
- after the refusal the family has no members, so nobody can see it.

Reproduced on the scratch DB: after `under_18`, the founder's name is still in `profiles`. The protected test passes only because `traces()`
looks for `account_id`, while its description says "nothing about the founder remains" (`STORY-100_age_gate.test.sql:231`). The ADR addendum
extends decision B to this profile, but contract section 7 Q1 asked compliance only about handovers.

Fix, if compliance agrees: detach only a profile a caregiver made, and delete the rest.
```sql
if v_claimed and v_profile.managed_by is not null then
  update public.profiles set account_id = null where id = v_profile.id;
else
  delete from public.profiles where id = v_profile.id;
end if;
```
In PR 4, a stricter test becomes possible: "a live managed-adult consent exists for the profile".

**qa-lead**: in PR 3, add `pg_temp.mentions('Young Founder') = ''` for the founder.

### L8 (Low): `app.age_gate_open(uuid)` answers for any account id

`20261220120000_slice3_age_gate.sql:21-37`. `authenticated` can execute it, because the `memberships` policy calls it. It answers "is this
account confirmed and adult" for **any** id. It cannot be reached today, because `app` is not exposed through the API and no public function
passes a caller-chosen id. It still breaks the slice 2 rule that client-callable helpers answer one narrow question about the caller.

Fix:
1. Add `app.my_age_gate_open()`, a zero-argument function that uses `auth.uid()`.
2. Grant it to `authenticated` and use it in the policy.
3. Revoke `age_gate_open(uuid)` from `authenticated`. `group_of` and `my_group_id` are definer functions and keep calling it.

### L9 (Low, slice 2): old rate-limit rows are only cleaned up by chance

`rate_limit_hit` (slice 2) deletes rows older than a day on 2% of calls, so in a quiet week old rows stay. Each row holds a pseudonymous key:
an HMAC of an IP address or a Google subject, or, from now on, the hash of an account id.

Fix: add a deterministic `delete from public.rate_limit_hits where window_start < now() - interval '1 day'` to the nightly purge (a definer
function behind `JOB_SECRET`). Owner: backend-engineer with devops-release.

### Informational

- **I6 (for the PR 5 review): a handover link is the person's whole identity check.** Before the gate, `get_about_you` returns the handed-over
  profile's saved name and date of birth to whoever redeemed the link. Because FS-1 shows that date, a person who intercepted the link can
  simply confirm it and get the managed person's profile (and, from slice 4, their documents).
  - The current mitigation, as for any invite, is single use, 7 days and the owner seeing the `join` entry.
  - Proposal for PR 5: do not prefill the date of birth for a handover. The person types it, and the server compares it with the saved date
    before the gate opens. That would change S3-Q3, which is a team-lead question.
- **I7: other members see joiners who have not finished FS-1.** `subject_has_consent` is not gated, so other members can see the profile and
  membership of a joiner who has not saved FS-1. With M1 they can no longer be made owner or have their role changed. This is acceptable for
  now and follows the contract.

## Requested follow-ups

| Owner | Item |
| --- | --- |
| backend-engineer | H1 (blocking). M2 once compliance answers. L8. L9 with devops-release. ADR wording for the L5 key |
| qa-lead | H1 `.int` assertion and contract AC8 list. M2 `mentions` check |
| compliance | M2: does decision B cover the bootstrap founder's profile? H1: legal weight of the Auth audit rows |
| owner | H1 point 4: whether hosted Auth can stop writing audit rows to the database |
| security-engineer | THREAT_MODEL 6.12 backup expiry for the under-18 refusal. Review I6 in PR 5 |
