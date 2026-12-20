# ADR-003 addendum: slice 3 schema (owner approval of child profiles, the age gate, the dropped `sex`, the activity log)

Status: **Proposed** (draft by backend-engineer, 20 Dec 2026; the team lead accepts) · Amends ADR-003 · Contract: the slice 3 acceptance page in
`docs/testing/`, section 3 · Stories: STORY-056, STORY-062, STORY-066, STORY-070, STORY-092, STORY-100 · Migrations:
`20261220100000_slice3_schema_activity_log.sql` (PR 1), `20261220110000_slice3_admin_invites.sql` (PR 2); the age gate, managed-people and
handover migrations follow in PRs 3 to 5.

## Context
ADR-003 fixed the slice 2 tables. Slice 3 ("the owner sets up the family") needs four things it did not name: the owner's approval of a child's
profile, a gate that keeps an account blind until it has confirmed an adult date of birth, less personal data on `profiles`, and the activity
log with its retention. Three team-lead decisions of 20 Dec 2026 apply: `accounts.age_confirmed_at` is accepted as the gate, `get_about_you` is
accepted as the read path for FS-1, and the managed-people `profiles` SELECT policy lands in PR 4.

## Decision

### `profiles`: the column list is fixed, `sex` is dropped (S3-Q4, STORY-056 AC7)
Columns: `id, group_id, account_id, managed_by, full_name, date_of_birth, relationship, approved_at, approved_by`. `sex` is dropped (nothing
reads it; data minimisation, DPDP). There is no stored `is_minor`: ADR-003's "generated from DOB" cannot work because age depends on today, and a
generated column may not call `now()`. Age is computed where needed, always as the calendar date in Asia/Kolkata (S3-Q2).
- `relationship` (`parent`, `spouse_or_partner`, `child`, `sibling`, `grandparent`, `other`) may be set only on an INSERT that carries no account. A
  handover later gives such a profile an account and it keeps its relationship, so this is a trigger (`app.profiles_guard`), not a CHECK.
- `date_of_birth` may not be later than today in India (same trigger, insert and update). Null is allowed: the age question belongs to STORY-100
  and STORY-092, not to the table.
- `approved_at`, `approved_by` (references `accounts`, `on delete set null`) record the owner's approval of a child profile created by a
  caregiver (STORY-092 AC7). Both null means "waiting" for a child; for a managed adult they stay null. A child created by the owner is approved
  at creation. No defaults on any new column: the bootstrap profile must hold only the name and the family (STORY-086 AC8).

### `accounts.age_confirmed_at timestamptz` is the age gate (S3-Q3, STORY-100)
Set only by `save_about_you` (PR 3) after an adult date of birth is saved; no default, no client privilege. `app.my_group_id()` returns null
until it is set, and every group-scoped read follows from that, as consent withdrawal already does. A gate derived from the profile's date of
birth would not work after a handover (the managed profile already has an adult date of birth, and FS-1 must still show it for confirmation). The
caller's own `accounts` row stays readable, which is how the app learns that FS-1 is due. `get_about_you(account_id)` (service role, read only)
returns `{full_name, date_of_birth, confirmed}` because no profile is readable through RLS while the gate is closed. The column is added in PR 1
and read by nothing until PR 3.

### `memberships.own_profile_id` is unique where not null (STORY-056 AC6)
An account's own profile belongs to at most one membership. The slice 2 plain index on the column is replaced by the unique one (one index, not two).

### `invites.adult_confirmed_at` and `invites.refused_reason` (STORY-066 AC7, STORY-100 AC8)
`adult_confirmed_at` records when the owner confirmed that the person is 18 or older (the server refuses an invite without it). `refused_reason`
holds `under_18` after a person who joined through the invite was refused at FS-1; the invite keeps `used_at`, loses `used_by`, and the owner's list
shows it as `refused_under_18`. Clients still have no privilege on `invites`: the owner reads the list through `list_open_invites`.

### `activity_log` (REQ-026, STORY-070)
Columns: `id, group_id, actor_account_id, action, at, target_account_id, profile_id, invite_id, document_id, old_role, new_role`. The only text
columns are `action` (the 13 words of ADR-003) and `old_role`, `new_role` (checked against the four roles): there is nowhere to put a name, a value
or a file name. `actor_account_id` is `on delete set null`; `group_id` cascades. The ids other than the group and the actor are not foreign keys, so
an entry outlives the thing it names. RLS is enabled and forced; `authenticated` can only SELECT, through `group_id = app.my_group_id()`
(every role reads the whole log of its own family); `service_role` selects and inserts (L3 below); the retention function deletes as the owner.
Entries for slice 3: `join` (actor = the new account, invite), `invite` (actor = owner, invite), `role_change` (actor = owner, target account,
old and new role; a transfer writes two), `handover` (PR 5). Setting a role a person already has writes nothing. Each is written in the same
transaction as the action, so a failing log write fails the action. Retention: `public.purge_activity_log(p_now)` deletes `at < p_now - 12 months`
(OD-021), called daily by the Edge Function `purge-activity-log`. Indexes: `(group_id, at desc)`, `(at)` for the purge, and a partial index on
`actor_account_id`; at 15 people the table is a few thousand rows a year.
**Rule for every delete path:** because the actor key is `on delete set null`, deleting an account first would leave an entry with a blank actor
and a live invite id. A path that must leave no trace (the under-18 refusal, STORY-100 AC8) deletes the entries first, then the account.

### The age gate, precisely, and the under-18 path (STORY-100, PR 3)
`app.age_gate_open(account)` is true when `accounts.age_confirmed_at` is set and the account's own profile has a date of birth that was 18 or more on
the day of the confirmation, reckoned as the calendar date in Asia/Kolkata (not on the clock of the query: `save_about_you` takes an injected `p_now`).
`app.group_of` requires it on top of live consent, so `my_group_id()`, `my_role()` and the four admin functions follow; the caller's own `memberships`
row is hidden while it is closed (the own `accounts` row stays readable). 18 is reckoned with `age()`, so a 29 February birth turns 18 on 1 March.
`save_about_you` answers `saved` or `under_18`; a refusal **returns** (a raise would roll the deletions back). Under 18 it deletes the activity entries
first (the actor key is `on delete set null`), marks the invite `refused_reason = 'under_18'` with `used_by` cleared, deletes the claim, the person's own
profile, membership, consent records, account and Supabase sign-in. **Decision B (compliance, 20 Dec 2026) for a handed-over profile** (a handover, or the
bootstrap founder's pre-made profile): that profile is not deleted; its `account_id` goes back to null and its saved details and the caregiver's consent
are unchanged. The typed date is stored nowhere. A confirmed account never changes through this function (`already_saved`).

### Security review fixes (docs/security/reviews/slice-3-pr1-2.md)
- M1: `transfer_ownership` and `change_member_role` refuse a target who cannot act (consent withdrawn, age not confirmed): `invalid_target`, after
  `not_found` and `forbidden`. Both functions lock the actor's and the target's membership rows in one statement ordered by account id (L1).
- L3: `service_role` holds SELECT and INSERT on `activity_log` only (UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER revoked). The purge is
  SECURITY DEFINER and needs no grant. This corrects the earlier sentence that nobody can TRUNCATE: nobody but the table owner can.
- L4: `purge_activity_log` refuses a `p_now` more than 5 minutes ahead of the database clock (`invalid_now`).
- L5: `create_invite` allows 20 invites an hour per account (`rate_limited`, HTTP 429) and 20 open invites per family (`too_many_open_invites`, HTTP 409),
  after the authorisation and validation checks, so a refused call uses nothing. The hour counter is `rate_limit_hits`, keyed by `sha256` of a fixed
  prefix and the account id: a 122-bit random id hashed once. The key is pseudonymous, linkable by anyone who can read the database (they can hash a known account id);
  the HMAC secret is not used because the database does not have it. The owner's membership row is locked `for update` (L2), which also makes the cap hold under concurrency.

### Security review of PR 3 (docs/security/reviews/slice-3-pr3.md)
- H1: Supabase Auth keeps its own rows in `auth.audit_log_entries` (email, Google name, IP address) for sign-up, sign-in and refresh, with no foreign
  key to `auth.users`. The under-18 path deletes the person's rows (`payload->>'actor_id'` for sign-ins, `payload->'traits'->>'user_id'` for rows
  made through the admin API; checked on GoTrue v2.199.0) before deleting the auth user. `remove_orphan_auth_users` does the same. Backups taken
  before the refusal keep the rows until they expire (threat model 6.12). Whether the hosted project can switch the audit log off is an owner check.
- M2 (compliance, 20 Dec 2026): on an under-18 refusal a claimed profile is detached only when a caregiver manages it (`managed_by` is not null);
  otherwise (the bootstrap founder's pre-made profile) it is deleted with the account, so no name stays behind. This refines decision B above.
- L8: the age gate is read through `app.my_age_gate_open()` (the caller only). `app.age_gate_open(uuid)` is no longer executable by clients.
- L9: `public.purge_rate_limit_hits` (Edge Function `purge-rate-limit-hits`, nightly) deletes `rate_limit_hits` windows older than a day.

### Admin functions (STORY-062, STORY-066)
`change_member_role`, `transfer_ownership`, `create_invite`, `list_open_invites` are `SECURITY DEFINER`, empty `search_path`, executable by
`service_role` only; the Edge Function passes the account id that Auth verified. Group membership is decided by one helper, `app.group_of(account)`,
and `app.my_group_id()` is `group_of(auth.uid())`, so the functions and RLS can never disagree about whose group an account is in (including the
consent and age-gate rules). Errors are `P0001` with a fixed code as the message; cross-group is `not_found` for every role, before any role check.

## Consequences
- Trigger and helper functions that are not meant for clients live in schema `app` or have EXECUTE revoked: `anon` may execute only `ping()`.
- One slice 2 protected pgTAP file and the e2e files that join through the UI change when the gate lands (contract section 9); they are amended in PR 3 with the migration.
- A handed-over person who types an under-18 date at FS-1 (contract section 7, question 1) is not decided here; PR 3 follows the team lead's answer.

## Alternatives considered
- Gate derived from the profile's date of birth: rejected, see above.
- A generated `is_minor` column: not possible (`now()` is not immutable), and a stored flag would go stale.
- Free-text `detail` on `activity_log`: rejected; it is how names and values leak into logs.
