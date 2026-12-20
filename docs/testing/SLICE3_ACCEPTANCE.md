# Slice 3 acceptance contract ("The owner sets up the family")

Owner: qa-lead. Status: tests for the backend and core halves of all six PRs are written and fail because the code does not exist yet (20 Dec 2026); the UI and end-to-end tests are the next step (section 12). Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit the tests: ask qa-lead and the team lead.
Stories: STORY-056 (all 9 criteria), STORY-062 (roles and ownership transfer, cells 1-12), STORY-064 (11), STORY-065 (10), STORY-066 (7 criteria and cells 8-14), STORY-067 AC12, STORY-070 (AC6-AC13), STORY-071 (5, UI only), STORY-058 (cells 1-11 and 14-16), STORY-092 (AC1, AC2, AC4-AC12; AC3 is slice 4), STORY-100 (15). Placement is the slice plan in `docs/stories/TRACEABILITY.md`; S3-Q1 to S3-Q8 are decided there (all A).

## 0. How to read the facts in this slice
Nothing here depends on a vendor page that could not be read. The database behaviour was checked against the real local stack (`supabase start`, CLI 3.7.0, GoTrue v2.199.0, Postgres 17, pgTAP 3.36) on 20 Dec 2026, by running every pgTAP file against a throwaway reference implementation (section 13). Anything I chose is labelled "contract (our design)". Still **UNVERIFIED**: that the new Edge Functions behave as written in section 5 (no Edge Function runtime or CI shim in the QA container, so the `.int.test.ts` files are type-checked and linted but not run); the Maestro and Playwright files are not written yet. No date, limit or legal rule is taken from memory: the 18th-birthday rule for 29 February and the "India date" rule are our reading and are in section 7 for confirmation.

## 1a. Decisions recorded 20 Dec 2026 (team lead) and what they changed
- **S3-Q1 = A**: declining a waiting child deletes the profile and its consent record and keeps nothing (STORY-092 AC9). Design (20 Dec 2026): the creator is told nothing and **no notice is stored**. The pgTAP file `STORY-092_parental_consent.test.sql` therefore compares the row count of every table in `public` before and after a decline and requires that only `profiles` and `consent_records` changed, each by one row, and that no parental record is left behind with a blank subject (the foreign key `on delete set null` would silently leave one).
- **S3-Q2 = A**: "today" for the 18th birthday is the calendar date in Asia/Kolkata (UTC+05:30, no daylight saving). Boundary tests use an injected clock at 18:29:59 and 18:30:00 UTC (23:59:59 and 00:00 in India), where a UTC-based implementation gives the wrong answer.
- **S3-Q3 = A**: FS-1 after a handover shows the saved name and date of birth to confirm. This forces a design choice (section 3.5): the gate cannot be "the own profile has an adult date of birth", because a handed-over profile already has one. The gate is `accounts.age_confirmed_at`, set only by FS-1's save. It also forces a read path (`get_about_you`): while the gate is closed no profile is readable, so FS-1 cannot read the saved values through RLS.
- **S3-Q4 = A**: the slice 3 migration drops `profiles.sex`; the column-list test in STORY-056 AC7 pins the exact column list.
- **S3-Q5 = A**: STORY-067 AC10 (App Link and QR scanner) is slice 10. **S3-Q6**: STORY-070 AC3 is slice 7; AC1, 2, 4, 5 are slice 4. **S3-Q7**: STORY-071 AC3 is slice 4.
- **S3-Q8 = A**: the age gate breaks protected slice 2 tests. I measured it: with the gate in place exactly one protected pgTAP file fails, `STORY-091_consent_record.test.sql` (7 checks: my_group_id, profile and group reads, the owner's view of consent records); `STORY-067_redeem_invite`, `STORY-086_invite_only`, `STORY-097` and `STORY-058_rls_all_tables` still pass untouched. The e2e flows that join through the UI need FS-1; the harness members need confirming. The exact changes are in section 9 and are applied by `docs/testing/s3-protected-amendments/amend.mjs` after the team lead lifts the protection. Not applied in this run.
- **FS-6 and the designs (20 Dec 2026)**: with the capacity box unticked nothing is saved, no profile and no consent row (STORY-064 AC5, pinned in pgTAP and the contract test). The shared invite text and SI-2 say "This invite is for someone 18 or older"; that is notice only, the control is the SI-7 confirmation that the server checks (STORY-066 AC7). FS-3's button is "Continue" (STORY-064 AC9).
- **STORY-067 AC12 lives in a new file**, `STORY-067_join_activity.test.sql`, not in the protected `STORY-067_redeem_invite.test.sql`. This avoids a protected-file change. TRACEABILITY.md (requirements-analyst) and the AC12 line of STORY-067 still say "added to the protected file": they should point at the new file.
- **Fixture file name**: the stories say `fixtures/rls_fixture.sql`. `supabase test db` runs every `.sql` under `tests/` as a test and a fixture has no plan, so the fixture is `backend/supabase/tests/fixtures/rls_fixture.psql`, included with `\ir fixtures/rls_fixture.psql` (verified on the real runner).
- **PR order note**: the SELECT policy on `profiles` for managed people (live consent, owner approval) is needed by STORY-064 AC6 and STORY-092 AC7 in PR 4, not PR 6. The PR 6 database test (`STORY-058_rls_view.test.sql`) passes as soon as PR 4 is merged; PR 6 then adds only the UI (profile switcher, activity screen). Proposed to the team lead in section 7.

## 1. Conventions
- As slice 2: plain `*.test.ts(x)` need no network and no Docker (CI job `unit`); `*.int.test.ts` need `supabase start`, `supabase functions serve` and the stand-in provider (job `functions`); pgTAP files run with `supabase test db` (job `db`); Playwright in `web-e2e`, Maestro in `android`. Every test name carries its STORY id.
- Env for the integration tests: as slice 2 plus `JOB_SECRET` (retention), `WEB_ORIGIN` (the origin the functions put in invite links; the tests throw if it is unset) and `FUNCTIONS_LOG_FILE` (log scans).
- Test support code is protected with the tests (section 10): `backend/supabase/tests/fixtures/rls_fixture.psql`, `backend/supabase/functions/tests/helpers/slice3.ts`, `e2e/mobile/subflows/about-you.yaml`, `docs/testing/s3-protected-amendments/amend.mjs`.
- Every pgTAP file here runs inside one transaction and rolls back; synthetic people only (`example.test`).
- Where a test needs "now", the function takes `p_now` and the test injects it. The Edge Functions use `now()`; the live-clock tests avoid edges (a date well inside a category) except one 18th-birthday check that skips the leap-day case.

## 2. Criterion to test map
`N` = not written yet (section 12, UI and end to end). `D` = deferred (section 11). A "test name" is the string after `it(` or the pgTAP description; each starts with the STORY id and the criterion.

### STORY-056 Accounts, profiles, memberships (PR 1)
| AC | Test |
| --- | --- |
| 1 profile without account saves | pgTAP `STORY-056_accounts_profiles_memberships.test.sql` ("STORY-056 AC1 ...") |
| 2 accounts 1:1 with auth.users, cascade | same ("AC2": primary key, foreign key `confdeltype = c`, deleting the auth user deletes the account and its membership, the profile row stays with account_id null) |
| 3 four roles only | same ("AC3") |
| 4 one group per person | same ("AC4": second membership rejected with 23505, in the same and in another group; `group_id` kept) |
| 5 one owner; no client delete or demote | same ("AC5": second owner rejected on insert and on update; no INSERT/UPDATE/DELETE privilege; real attempts by owner and caregiver fail with 42501) |
| 6 one group per profile; an own profile of at most one membership | same ("AC6": new unique rule on `memberships.own_profile_id`) |
| 7 data minimisation | same ("AC7": the exact column list, `sex` and `is_minor` absent, the six relationship values, relationship refused on an insert that has an account, no defaults on the new columns) |
| 8 no future date of birth | same ("AC8": insert, update, far future; yesterday accepted; null accepted) |
| 9 RLS enabled and forced everywhere | same ("AC9") and the existing `STORY-058_rls_all_tables.test.sql`, unchanged |

### STORY-070 Activity log (PR 1; AC1-5 slice 4, AC3 slice 7)
| AC | Test |
| --- | --- |
| 6 membership events, same transaction | `join`: `STORY-067_join_activity.test.sql`; `invite`: `STORY-066_invites.test.sql` (cell 14 and the log-failure case); `role_change`: `STORY-062_rls_admin.test.sql` and `STORY-062.admin-actions.int.test.ts`; `handover`: `STORY-065_handover.test.sql`, `STORY-065.handover.int.test.ts`. Each pgTAP file makes the log insert fail with a temporary trigger and requires the action to fail with it. `leave`, `remove`: slice 4 |
| 7 clients cannot write the log | `STORY-070_activity_log.test.sql` ("AC7": privileges for authenticated, anon, TRUNCATE; real INSERT, UPDATE, DELETE attempts by O, C, M, V) |
| 8 ids only (column whitelist) | same ("AC8": the exact column list, only action, old_role, new_role are text, role columns reject a person's name) |
| 9 actor `on delete set null` | same ("AC9": actor nulled, every other column compared before and after, the entry kept, the constraint's delete rule) |
| 10 12-month retention | same (the function, boundary at 12 months and 1 second, kept at 12 months minus 1 day, in every group, privileges) and `STORY-070.retention.int.test.ts` (the Edge Function, secret gate, exact counts) |
| 11 other families see nothing | same ("AC11") and `STORY-058_rls_view.test.sql` |
| 12 ids only for membership events | each event's file checks every value of the entry against "uuid, timestamp, action word, role word" (`STORY-067_join_activity`, `STORY-062_rls_admin`, `STORY-066_invites`, `STORY-065_handover`) and the `.int` files compare the whole row |
| 13 under-18 refusal leaves no entry | `STORY-100_age_gate.test.sql` ("STORY-070 AC13": no `join` entry with a nulled actor, no entry pointing at the invite) and `STORY-100.save-about-you.int.test.ts` |

### STORY-067 AC12 (PR 1)
`STORY-067_join_activity.test.sql`: one `join` entry with actor, group, invite id, the redeem time, nothing else; a failing log write fails the redeem and leaves no account, membership, consent record, used invite or consumed claim; refused redeems write nothing.

### STORY-062 Change roles and transfer ownership (PR 2)
| Cell | Test |
| --- | --- |
| 1 owner changes roles | `STORY-062_rls_admin.test.sql` (cell 1, all three target roles, same-role no-op) and `STORY-062.admin-actions.int.test.ts` ("cell 1") |
| 2-4 caregiver, member, viewer denied | both files ("cells 2-4": forbidden, nothing changes, nothing logged; direct writes denied with 42501) |
| 5 never to owner | both ("cell 5": `invalid_role`; the owner cannot demote themselves: `invalid_target`) |
| 6 cross-group 404 | both ("cell 6": every role, both directions, an unknown id gives the same body) |
| 7 audit | both ("cell 7", plus the same-transaction case) |
| 8 transfer | both ("cell 8": new owner, former owner becomes caregiver, one owner, the unique index is not tripped, the old tokens lose their rights) |
| 9 others denied | both ("cell 9") |
| 10 target without an account | both ("cell 10": refused with `not_found` or `invalid_target`; a removed member's bare account is refused too) |
| 11 cross-group transfer | both ("cell 11") |
| 12 audit of the transfer | both ("cell 12": two `role_change` entries, ids and roles only) |
| UI: admin menu, transfer confirm | **N** `apps/{mobile,web}/test/STORY-062.admin-menu.test.tsx`, `e2e/{mobile,web}/STORY-062-transfer-ownership.*` |

### STORY-066 Invites (PR 2)
| AC / cell | Test |
| --- | --- |
| 1 link, 256-bit token in the fragment, hash only, 7 days | `STORY-066.create-invite.int.test.ts` ("AC1": link shape, the row, the hash, no raw token in any table, unique tokens, the link works end to end) and `STORY-066_invites.test.sql` ("AC1": exact expiry, hash length) |
| 2 QR and Share; 3 "Expires on" and "Works once" | **N** `apps/{mobile,web}/test/STORY-066.invite-screen.test.tsx` |
| 4 never an owner | both ("AC4": `invalid_role`, no row) |
| 5 listing | both ("AC5": open ones only, `for_name`, `refused_under_18`, the exact key set) |
| 6 no token or hash in logs | `.int` ("AC6", also email, name, link, base64url of the hash) |
| 7 age confirmation | both ("AC7": `adult_not_confirmed`, 400, no row; the confirmation time is recorded) |
| 8 owner invites; 9-11 others denied | both ("cells 8-11") |
| 12 cross-group | both ("cell 12": 404 for every role, both directions, a withdrawn-consent owner too) |
| 13 read invites | both ("cell 13": owner only through the function; no client privilege on `invites`, not even a column; real selects fail with 42501) |
| 14 audit | both ("cell 14") |

### STORY-100 About you and the age gate (PR 3)
| AC | Test |
| --- | --- |
| 1 FS-1 shows the name, empty date; 2 Continue disabled with the reason; 13 sizes; 14 accessibility; 15 save failure | **N** `apps/{mobile,web}/test/STORY-100.about-you-screen.test.tsx`, `e2e/web/STORY-100-about-you.spec.ts`, `e2e/mobile/STORY-100-about-you.yaml`. The prefill source is `get_about_you`: pgTAP and `.int` ("STORY-100 AC1", "AC11") |
| 3 typed date checks | `packages/core/test/STORY-100.date-of-birth.test.ts` (day, month, year, real date, future, the first problem wins, typed entry "12 3 1954", no echo of the input) and the server side in `STORY-100.save-about-you.int.test.ts` ("AC3 AC4") |
| 4 only name and date | `.int` ("AC4": every extra key, missing keys, non-JSON: 400 `bad_request`, nothing written) |
| 5 adult saved, gate opens | `STORY-100_age_gate.test.sql` ("AC5") and `.int` ("AC5", and through the real REST API) |
| 6 the gate | pgTAP ("AC6": positive control first; `my_group_id`, `my_role`, profiles, groups, memberships, activity_log all empty for the account; own accounts row readable; no write; the account cannot write `age_confirmed_at`; the admin functions return `not_found`; consent still required) and `.int` ("AC6 through the REST API") |
| 7 boundary | core `STORY-092.age-check.test.ts` (injected clock at 18:29:59 and 18:30:00 UTC, the day before, of and after, leap day) and pgTAP ("AC7") |
| 8 under 18 | pgTAP ("AC8": no trace in `auth.users`, `auth.identities`, `auth.audit_log_entries` (rows whose `payload->>'actor_id'` is the account: GoTrue writes the email, the Google name and the IP address there and nothing cascades), `accounts`, `profiles` (for a founder: the profile itself), `memberships`, `consent_records`, `invite_claims`, `activity_log`; the date, the name and the email are in no table of `public` at all; sessions and refresh tokens gone; the invite keeps `used_at`, gets `under_18`, loses `used_by`; nobody else lost a row) and `.int` ("AC8": 403 `under_18`, the old tokens stop working, the refresh token is refused) |
| 9 refusal text, session cleared, back to sign-in | **N** screen tests and both e2e files |
| 10 no personal data in logs | `.int` ("AC10": email, name, date in four formats, token, account id) |
| 11 handover | pgTAP ("AC11": the gate stays closed with a saved adult date; `get_about_you` returns the saved values; the profile id is kept; under 18 deletes everything about the account) and `.int` (`STORY-065.handover.int.test.ts`, "AC8") |
| 12 first owner | pgTAP ("AC12": founder gated, adult saved, under-18 founder removed, the bootstrap family stays) |

### STORY-064 Managed profile (PR 4)
| AC | Test |
| --- | --- |
| 1 one call, profile and consent | `STORY-064_managed_profile.test.sql` ("AC1": every column of both rows) and `STORY-064.create-profile.int.test.ts` ("AC1") |
| 2 owner and caregiver yes, member and viewer 403 | both ("AC2") |
| 3 another group 404 | both ("AC3") |
| 4 button, no method, unpublished text: `consent_missing`, nothing stored | both ("AC4": also the wrong kind's text and a privacy text) |
| 5 capacity confirmation | both ("AC5"; one transaction: a failing consent insert or a failing profile insert leaves neither row) and **N** `STORY-064.profile-form.test.tsx` (ticks) |
| 6 visibility follows live consent | pgTAP ("AC6": while live, after withdrawal, restored, creator and owner always, a profile with no record at all) and `.int` (through REST) |
| 7 in every member's list; 8 under 18 goes to FS-4 | pgTAP/`.int` for the database part; **N** `e2e/{mobile,web}/STORY-064-add-managed-profile.*` |
| 9 empty name and date: reasons | server codes in both files ("AC9"); **N** `STORY-064.profile-form.test.tsx` (reason lines: "Add a name first", "Add a date of birth"; the button is "Continue") |
| 10 only the allowed fields | `.int` ("AC10": sex, blood group, account id, manager, approval, extra consent keys: 400 `bad_request`) |
| 11 no personal data in logs | `.int` ("AC11") |

### STORY-092 Parental consent (PR 4; AC3 slice 4)
| AC | Test |
| --- | --- |
| 1 under 18 needs FS-4 | core `STORY-092.age-check.test.ts`; pgTAP `STORY-092_parental_consent.test.sql` ("AC1": day before, of and after, India midnight, attestation); **N** e2e |
| 2 the record | pgTAP and `STORY-064.create-profile.int.test.ts` ("AC2") |
| 4 date of birth cannot be skipped | pgTAP, `.int` ("AC4") |
| 5 member and viewer denied | pgTAP, `.int` ("AC5") |
| 6 method, capacity, text | pgTAP, `.int` ("AC6") |
| 7 owner approval | pgTAP ("AC7": waiting, creator and owner only, a second caregiver cannot read it, approve, idempotent, consent withdrawn hides it again) and `.int` (through REST); **N** `STORY-092.child-approval.test.tsx` |
| 8 only the owner approves; other owner 404 | pgTAP, `.int` ("AC8") |
| 9 decline | pgTAP and `.int` ("AC9": see section 1a) |
| 10 no under-18 accounts | pgTAP ("AC10"), `STORY-065_handover.test.sql` ("AC9"), `STORY-100_age_gate.test.sql`, `STORY-066_invites.test.sql` |
| 11 nothing at 18 | pgTAP ("AC11") |
| 12 Cancel saves nothing | **N** e2e |

### STORY-065 Handover (PR 5)
| AC | Test |
| --- | --- |
| 1 invite "for P_X" | `STORY-065_handover.test.sql` ("AC1") and `STORY-065.handover.int.test.ts` |
| 2 redeem takes the profile | both ("AC2") |
| 3 ids and records unchanged | both ("AC3": same profile id, same consent record id, the earlier activity entry byte for byte) |
| 4 role from the invite; manager grants nothing | pgTAP ("AC4": after the new account withdraws consent, the caregiver who managed the profile stops seeing it) and `.int` |
| 5 profile already has an account | both ("AC5": 409 `handover_invalid`; another family's, the owner's own, nobody's) |
| 6 expired or used | both ("AC6") |
| 7 handover entry | both ("AC7", ids only; the `join` entry is written too) |
| 8 FS-1 shows the saved values | `.int` and pgTAP in STORY-100 ("AC11"); **N** `e2e/mobile/STORY-065-handover.yaml` |
| 9 under 18 | both ("AC9": at create 403 `under_18`; at redeem `under_18`, no account, the profile stays managed; India midnight boundary) |
| 10 picker lists managed adults only | **N** `STORY-066.invite-screen.test.tsx` |

### STORY-058 View RLS (cells 1-11 and 14-16, PR 6; cell 12 slice 4; cell 13 slice 1)
`STORY-058_rls_view.test.sql` ("STORY-058 cell N ..."), on the shared fixture: exact id sets for O, C, M, V; cross-group both ways for T and G; anon refused with 42501; managed adult, waiting child, consent restored; a group with only its owner; the age gate; clients cannot approve or insert. UI **N**: `apps/{mobile,web}/test/STORY-058.profile-switcher.test.tsx`.

### STORY-071 Activity screen (PR 6; AC3 slice 4)
**N**: `apps/{mobile,web}/test/STORY-071.activity-screen.test.tsx` (AC1, AC4, AC5), `e2e/web/STORY-071-activity-log.spec.ts`, `e2e/mobile/STORY-071-activity-log.yaml` (AC2). The data it needs is tested: entries readable by every role, ids only, actor nulled for a deleted account.

## 3. Database and core contract
All new tables and functions are in new, forward-only migrations (the slice 2 migrations are not edited). Every `SECURITY DEFINER` function sets an empty `search_path`; every function below is executable by `service_role` only unless it says otherwise. **A trap the protected tests already pin**: a helper or trigger function in `public` is executable by `anon` unless `EXECUTE` is revoked, and `STORY-086_invite_only` fails when anything but `ping()` is. Put trigger functions in `app` or revoke `EXECUTE` from `public` (the reference implementation hit this).

### 3.1 Schema (STORY-056)
- `profiles`: drop `sex`; add `relationship text` (check: `parent`, `spouse_or_partner`, `child`, `sibling`, `grandparent`, `other`; not allowed on an insert that carries an account), `approved_at timestamptz`, `approved_by uuid references accounts on delete set null` (contract (our design): the ADR-003 addition did not name the child-approval columns). No defaults on any new column: the bootstrap profile must stay "name and family only" (STORY-086 AC8 test, protected). `date_of_birth` may not be later than today in India (a trigger is fine). No `is_minor` column: age depends on today. The exact column list is `id, group_id, account_id, managed_by, full_name, date_of_birth, relationship, approved_at, approved_by`.
- `memberships`: unique on `own_profile_id` where not null (new). Everything else is slice 2 and stays.
- `accounts.age_confirmed_at timestamptz`, no default, no client privilege (STORY-100).
- `invites.adult_confirmed_at timestamptz` and `invites.refused_reason text check (refused_reason = 'under_18')` (contract (our design); the TRACEABILITY note says "column names are the backend-engineer's"; change them through me).

### 3.2 `activity_log` (STORY-070)
Columns, exactly: `id uuid pk default gen_random_uuid()`, `group_id uuid not null references groups on delete cascade`, `actor_account_id uuid references accounts on delete set null`, `action text not null` (the 13 words of ADR-003), `at timestamptz not null default now()`, `target_account_id uuid`, `profile_id uuid`, `invite_id uuid`, `document_id uuid`, `old_role text`, `new_role text` (the last two checked against the four role words). RLS enabled and forced; `authenticated` has SELECT only through a policy `group_id = (select app.my_group_id())`; `anon` nothing; `service_role` SELECT and INSERT only: no UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER (the log is append-only; Supabase's default privileges hand `service_role` everything on a new table, so the migration revokes it and grants back the two; the retention function is `SECURITY DEFINER` and deletes as the table owner, so it needs no grant). Nobody but the table owner and a superuser can TRUNCATE (security review L3; `STORY-062_admin_security.test.sql`).
Entries (contract (our design)): `join`: actor = new account, group, invite; `invite`: actor = owner, group, invite; `role_change`: actor = owner, target account, old and new role, group (a transfer writes two entries, one per account, both with the owner as actor); `handover`: actor = new account, group, profile, invite (written in addition to `join`). Every other column null. A change to the role a person already has writes nothing (our design).
`public.purge_activity_log(p_now timestamptz default now()) returns integer`: deletes `at < p_now - interval '12 months'`, returns the count; a `p_now` more than 5 minutes after `now()`, or null, is refused with P0001 `invalid_now` and deletes nothing (L4). Edge Function `purge-activity-log` (POST, `x-job-secret`, `{"processed": n}`, 401 and 405 as the other jobs; devops-release adds it to the daily job and to `config.toml` with `verify_jwt = false`).
`redeem_invite` (slice 2 function, `create or replace` in the new migration): writes `join`, and for a claimed profile `handover`, in the same transaction.

### 3.3 Admin functions (STORY-062)
`public.change_member_role(p_actor uuid, p_target uuid, p_new_role text, p_now timestamptz default now()) returns void` and `public.transfer_ownership(p_actor uuid, p_target uuid, p_now timestamptz default now()) returns void`. Errors are `P0001` with the message exactly one of `not_found` (404), `forbidden` (403), `invalid_role` (400), `invalid_target` (400). **Order**: the actor's group is the one `app.my_group_id()` would give them (null when consent is withdrawn or the age gate is closed: `not_found`); the target must have a membership in it (else `not_found`, whatever the actor's role: cross-group is 404 for everyone); then the actor must be the owner (`forbidden`); then, for a role change, the role must be caregiver, member or viewer (`invalid_role`) and the target must not be the owner (`invalid_target`); for a transfer the target must not be the actor (`invalid_target`). **The target must be live (security review M1, 20 Dec 2026):** after `forbidden`, `app.group_of(p_target)` must be the actor's group (consent not withdrawn; from PR 3 the age confirmed), else `invalid_target`, for both functions; nothing changes and nothing is logged. A target in another family is still `not_found` and a non-owner still gets `forbidden` first. **Lock order (L1):** both memberships are locked in one statement in a fixed order (`order by account_id for update`) before any check, so a transfer and a role change cannot deadlock (a `40P01` would be a 500). A transfer demotes the actor before it promotes the target (the owner index is unique per group and not deferrable). Suggested helper: `app.group_of(p_account uuid)`, the group `my_group_id()` returns for that account.
Edge Functions `change-role` `{target_account_id, role}` and `transfer-ownership` `{target_account_id}`: bearer token required (401 `unauthorized`; garbage and the publishable key alone count); the body must be exactly those keys, ids are uuids, else 400 `bad_request`; success 200 `{"ok":true}`; errors `{"error": "<code>"}` with the status above and nothing else in the body.

### 3.4 Invites (STORY-066)
`public.create_invite(p_actor uuid, p_group_id uuid, p_token_hash bytea, p_role text, p_adult_confirmed boolean, p_claim_profile_id uuid default null, p_now timestamptz default now()) returns uuid` (the invite id) and `public.list_open_invites(p_actor uuid, p_group_id uuid, p_now timestamptz default now()) returns jsonb`. Errors `not_found`, `forbidden`, `invalid_role`, `adult_not_confirmed`, in that order; then, for a handover (STORY-065), `handover_invalid`, `under_18`. The row: `expires_at = p_now + 7 days`, `created_at = p_now`, `created_by = p_actor`, `adult_confirmed_at = p_now`, `used_at` null; one `invite` entry in the same transaction. **Limits (security review L5, team lead 20 Dec 2026):** after those checks, at most 20 invites an hour per account (P0001 `rate_limited`; a fixed window on `p_now`, keyed by an HMAC of the account through `rate_limit_hit`, so no account id is stored) and at most 20 open invites per group (unused and not expired at `p_now`; P0001 `too_many_open_invites`). A refused call writes nothing and logs nothing, and `forbidden`, `not_found`, `invalid_role` and `adult_not_confirmed` come before the limits. Tests: `STORY-066_invite_limits.test.sql`, `STORY-066.create-invite-security.int.test.ts`. Listing: a JSON array of objects with exactly `id, role, for_name, expires_at, status`; `status` is `open` or `refused_under_18`; unused and unexpired invites plus the invites refused for being under 18; `for_name` is the claimed profile's name or null; an empty list is `[]`.
Edge Functions: `create-invite` `{group_id, role, confirmed_adult: true, claim_profile_id?}` returns 200 `{invite_id, link, expires_at, role}` with `link = ${WEB_ORIGIN}/join#t=<43 base64url characters>`; `list-invites` `{group_id}` returns 200 `{invites: [...]}`. Status codes: 401, 403 `forbidden`, 404 `not_found`, 400 `invalid_role`, `adult_not_confirmed`, `bad_request`; handover: 409 `handover_invalid`, 403 `under_18`; limits: 429 `rate_limited`, 409 `too_many_open_invites`. The function generates the token (256 random bits), stores only its SHA-256, and logs neither the token nor the hash nor the link. Every response of `create-invite` carries `Cache-Control: no-store` (the 200 holds a bearer secret, security review L6).

**Handover invites are bound to an email (R13, 20 Dec 2026).** `invites.handover_email_hmac bytea`: nullable, exactly 32 bytes, only when `claim_profile_id` is not null (a table check, 23514). The value is HMAC-SHA256 keyed with `RATE_LIMIT_HMAC_KEY` (UTF-8, at least 32 characters) over `'handover-email:' || lower(trim(email))`, computed only in Edge Functions; the typed email is stored nowhere and logged nowhere; without the key the function answers 503 `service_unavailable`. SQL, `service_role` only: `create_handover_invite(...)` (a null or non-32-byte hash is `invalid_email`, raised after `forbidden`, `not_found`, `invalid_role`, `adult_not_confirmed`, `handover_invalid` and `under_18`, and then nothing is written; the cap of 20 open invites applies), `invite_email_matches(p_token_hash, p_email_hmac)` (a null input hash never matches a bound invite; an ordinary invite and an unknown token match), `clear_expired_handover_emails(p_now)` (returns the number cleared; `invalid_now` for null or more than 5 minutes ahead), and a trigger that clears the hash when `used_at` or `refused_reason` is set. The nightly `purge-rate-limit-hits` (POST, `x-job-secret`) also calls `clear_expired_handover_emails`. `create-invite`: `handover_email` is required with `claim_profile_id` (trimmed, email-shaped, at most 254 characters) and forbidden without it; both are 400 `invalid_email` and write nothing, so no client route makes an unbound handover invite. Ordinary invites hold no hash. SQL `create_invite` with `claim_profile_id` is deliberately NOT pinned to `create_handover_invite` (protected tests call it directly). Tests: `STORY-065_handover_email.test.sql`, `STORY-065.handover-email.int.test.ts` (the latter needs `RATE_LIMIT_HMAC_KEY`, `JOB_SECRET` and `FUNCTIONS_LOG_FILE` in the test environment, with the values the functions run with).

**Invite limits (L5, 20 Dec 2026)** stay as above; the same shape is used for managed profiles in 3.6.

### 3.5 Age gate, About you, and the core age code (STORY-100, STORY-092 AC1)
- `app.my_group_id()` returns null unless `accounts.age_confirmed_at is not null`, on top of the two live consent records. Because everything is built on it, every group-scoped read follows. **The caller's own `memberships` row is hidden too** (the policy's "own row" clause needs the same condition, through a small helper); the caller's own `accounts` row stays readable (the app learns from it that FS-1 is due).
- `public.save_about_you(p_account_id uuid, p_full_name text, p_date_of_birth date, p_now timestamptz default now()) returns text`: `saved` or `under_18`, or P0001 `not_found`, `invalid_name`, `invalid_date`, `already_saved`. Details are in the header of `STORY-100_age_gate.test.sql`. The refusal **returns** (a raise would roll the deletions back). Delete the activity entries **before** deleting the account: `actor_account_id` is `on delete set null`, so deleting the account first leaves an orphan `join` entry. Clear `used_by` and set `refused_reason` on the invite first for the same reason. **Auth's audit log (security review H1, 20 Dec 2026):** delete the account's rows in `auth.audit_log_entries` (`payload->>'actor_id' = p_account_id::text`) before deleting the auth user; there is no foreign key, so nothing else removes the email, name and IP address kept there. `remove_orphan_auth_users` (slice 2) does the same for every orphan it removes. Tests: `STORY-100_security_pr3.test.sql` and `STORY-100.audit-log.int.test.ts`. **Founder (M2, compliance agreed 20 Dec 2026):** a profile with no manager (`managed_by` null: the one made at redeem for this account, or the pre-made bootstrap profile of a founder) is deleted, so no name remains. **Client helper (L8):** `app.age_gate_open(uuid)` answers for any account id and is not executable by `authenticated`; the `memberships` policy uses `app.my_age_gate_open()`, which takes no argument and is about the caller only. A confirmed account never changes through this function (`already_saved`); editing details is a later story. **Handover refusal (compliance, decision B, 20 Dec 2026):** when the own profile was handed over (it has a manager), the refusal deletes the account as above but DETACHES the profile: `account_id` null, the profile and its earlier `managed_adult` consent record exactly as they were, still visible, the typed date discarded and nothing about the refusal written to the profile, the log or the invite. Only a profile with no manager is deleted (the one made at redeem for this account, and a bootstrap founder's pre-made profile, M2). Tests: `STORY-100_handover_refusal.test.sql`.
- `public.get_about_you(p_account_id uuid) returns jsonb`: `{full_name, date_of_birth (ISO string or null), confirmed}` for the account's own profile. This is not in the stories; it is needed (S3-Q3) and is read-only.
- Edge Functions `save-about-you` `{full_name, date_of_birth}`: 200 `{"status":"saved"}`, 403 `{"error":"under_18"}`, 400 `invalid_name` | `invalid_date` | `bad_request`, 404 `not_found`, 409 `already_saved`, 401; `get-about-you` `{}`: 200 `{full_name, date_of_birth, confirmed}`. The date is `YYYY-MM-DD`, strict (31 February is `invalid_date`).
- Core (pure, ES modules, also exported from `src/index.ts`): `src/age.ts` exports `todayInIndia(now: Date)`, `eighteenthBirthday(dob)`, `isEighteenOrOver(dob, today)`, `consentKindForNewProfile(dob, today)` (`parental` or `managed_adult`); `src/date-of-birth.ts` exports `checkDateOfBirth({day, month, year}, today)` and `parseTypedDate(text)`. Exact shapes and error keys are in the test headers. A malformed date passed to the age functions throws.

### 3.6 Managed people (STORY-064, STORY-092)
`public.create_managed_profile(p_actor uuid, p_group_id uuid, p_full_name text, p_date_of_birth date, p_relationship text, p_text_version text, p_method text, p_attested boolean, p_now timestamptz default now()) returns uuid`, `public.approve_child_profile(p_actor uuid, p_profile_id uuid, p_now timestamptz default now()) returns void`, `public.decline_child_profile(p_actor uuid, p_profile_id uuid) returns void`. Errors and order are in the file headers. The kind is decided from the date of birth in India at `p_now`: 18 or over is `managed_adult`, `caregiver_on_behalf`, method `oral` or `signed_form`; under 18 is `parental`, `parent`, method `button`. The consent record's `account_id` is the actor, `subject_profile_id` the new profile, `granted_at = p_now`, `evidence_document_id` null. A child created by the owner has `approved_at = p_now`, `approved_by` = the owner; by a caregiver both are null (waiting). No activity entry for any of this.
`profiles` SELECT policy (replaces the slice 2 policy): inside the caller's group; a profile with an account follows the slice 2 consent rule; a profile without an account is visible when the caller created it (`managed_by`), or is the owner, or a live `managed_adult` consent exists for it, or it is approved and a live `parental` consent exists. The consent lookup needs a `SECURITY DEFINER` helper (a member cannot read the creator's consent rows). After a handover the creator's right ends: it applies only while `account_id is null`.
Edge Functions: `create-profile` `{group_id, full_name, date_of_birth, relationship, consent: {text_version, method, attested}}` returns 200 `{profile_id, status: 'active' | 'waiting_for_approval'}`; `approve-child-profile` and `decline-child-profile` `{profile_id}` return 200 `{"ok":true}`. Strict keys at both levels (400 `bad_request`); codes `invalid_name`, `invalid_date`, `invalid_relationship`, `consent_missing`, `invalid_target`, 403, 404, 401.

**Limits (L10, 20 Dec 2026).** `create_managed_profile` allows 20 an hour per account (`rate_limited`; 429 over HTTP) and at most 50 profiles without an account per family (`too_many_profiles`; 409). Order: the existing checks, then the cap, then the hourly counter (the cap wins when both are exceeded). Refused calls do not use the hour; the limiter stores no account id in clear; the family row is locked while counting. Test: `STORY-064_profile_limits.test.sql`, `STORY-064.create-profile-limits.int.test.ts`.

**Visibility helper (L11).** `app.managed_profile_visible(uuid)` may be executable by `authenticated` (policies use it), but for a profile outside the caller's family, or one that does not exist, it never answers true and answers the same for both; inside the family it answers exactly as the policy rule above. The many-argument version is not executable by `authenticated`. Test: `STORY-064_managed_visibility_security.test.sql`.

**Status lookup (I13).** `create-profile` answers 500 `{"error":"server_error"}` when its status lookup (`public.managed_profile_status(uuid)`) fails; the integration test provokes that by revoking `service_role` EXECUTE for one test and re-granting afterwards, so no fault injection exists in the function.

### 3.7 Handover (STORY-065)
`create_invite` with `p_claim_profile_id`: the profile must exist in the actor's group with no account (`handover_invalid`; the same code for "does not exist", "another family's" and "already has an account"), and its date of birth must not be under 18 in India at `p_now` (`under_18`). `redeem_invite` refuses with `under_18` (P0001; the Edge Function answers 403) when the claimed profile is under 18 at redeem time, after `handover_invalid`, creating nothing. Everything else about redemption is the slice 2 behaviour that `STORY-067_redeem_invite` already pins.

**Email binding (R13).** `prepare-invite` for an invite with a hash compares it with the hash of the verified Google email (`invite_email_matches`); a mismatch answers 400 `invite_unusable`, identical to an unknown token, writes no `invite_claims` row and gives no hint; a match goes on as before. A used invite still answers `invite_used`. The hash is cleared when the invite is used, when it is refused, and, if it expires unused, by the nightly purge. Details in 3.4.

### 3.8 View RLS (STORY-058)
Nothing new beyond 3.5 and 3.6; `STORY-058_rls_view.test.sql` is the matrix test. Cell 11 (anonymous): `anon` has no SELECT privilege, so a query fails with 42501, which is the "0 rows" of the story.

## 4. The shared fixture (`backend/supabase/tests/fixtures/rls_fixture.psql`)
Ids, so the tests and this page agree. Accounts `…0000000000a1` O owner, `a2` C caregiver, `a3` M member, `a4` V viewer, `a5` O2 owner, `a6` M2 member. Groups `b1` (G1), `b2` (G2). Profiles `c1` to `c4` the own profiles of O, C, M, V; `c5`, `c6` of O2, M2; `c7` P_X (managed adult, live consent), `c8` P_Y (consent withdrawn), `c9` P_K (child, waiting), `ca` P_K2 (child, approved by O). Text versions `privacy-0a1b2c3d`, `family-4e5f6a7b`, `managed-985a8bdb`, `parental-2ce4c48d` (the last two are the real drafts in `docs/compliance/consent-texts/`). It also defines the helpers `pg_temp.rejects`, `err`, `state`, `act` (impersonate an account under the real `authenticated` role). The accounts are marked `age_confirmed_at` only when that column exists, so the same fixture serves every PR. `activity_log` starts empty.

## 5. Integration helpers and Edge Function table
`backend/supabase/functions/tests/helpers/slice3.ts` builds two real families through the slice 2 flow (a bootstrap-style owner invite for each founder, then invites for the others), so every `Actor` holds a genuine access token: `buildWorld`, `restoreWorld`, `newFamily`, `addMember`, `joinWithToken`, `confirmAdult` (sets the marker only when the column exists), `call`. The stand-in mints a token for any email, so no new identity is needed.
| Function | Request | Success | Errors |
| --- | --- | --- | --- |
| `change-role` | `{target_account_id, role}` | 200 `{ok:true}` | 401, 403 `forbidden`, 404 `not_found`, 400 `invalid_role` `invalid_target` `bad_request` |
| `transfer-ownership` | `{target_account_id}` | 200 `{ok:true}` | 401, 403, 404, 400 `invalid_target` `bad_request` |
| `create-invite` | `{group_id, role, confirmed_adult, claim_profile_id?}` | 200 `{invite_id, link, expires_at, role}` | 401, 403, 404, 400 `invalid_role` `adult_not_confirmed` `bad_request`; 409 `handover_invalid`; 403 `under_18` |
| `list-invites` | `{group_id}` | 200 `{invites:[{id, role, for_name, expires_at, status}]}` | 401, 403, 404, 400 |
| `get-about-you` | `{}` | 200 `{full_name, date_of_birth, confirmed}` | 401, 404 |
| `save-about-you` | `{full_name, date_of_birth}` | 200 `{status:'saved'}` | 401, 403 `under_18`, 404, 409 `already_saved`, 400 `invalid_name` `invalid_date` `bad_request` |
| `create-profile` | see 3.6 | 200 `{profile_id, status}` | 401, 403, 404, 400 `invalid_name` `invalid_date` `invalid_relationship` `consent_missing` `bad_request` |
| `approve-child-profile`, `decline-child-profile` | `{profile_id}` | 200 `{ok:true}` | 401, 403, 404, 400 `invalid_target` `bad_request` |
| `purge-activity-log` | `{}` with `x-job-secret` | 200 `{processed:n}` | 401, 405 |
| `redeem-invite` (slice 2) | adds 403 `under_18` for a handover profile under 18 | | |
All are `verify_jwt = false` in `config.toml` and authenticate themselves (bearer token verified by Auth; `purge-activity-log` by secret). Errors are `{"error": "<code>"}`; no body, token, name, date or id is logged. devops-release adds them to the deploy workflow and to the CI function list; the guard `STORY-085.standin-not-in-prod.test.ts` only checks the three slice 2 blocks, so new blocks do not break it.

## 6. UI contract (SUPERSEDED: the complete contract, with every prop, test id and string, is `docs/testing/SLICE3_UI_CONTRACT.md`; where the text below differs, that page wins, for example the under-18 button is "OK" on web and Android)
FS-1 (web `data-testid`, mobile `testID`): `about-you-title`, `about-name`, `about-continue` (web: `aria-disabled="true"` while not ready), `about-reason`, `about-error` (names the field), `about-banner` ("We could not save. Try again."), `about-handover-hint`, `about-under18-title` (the refusal text; focus), `about-under18-ok` (web "Back to sign-in", mobile "OK"). Web date: `about-day`, `about-month`, `about-year` in one `fieldset` with the legend "Date of birth"; mobile: one typed field `about-dob` ("12 3 1980"). After the refusal the local session is cleared before the text is drawn and the screen holds no name, date or age. Components: `apps/{web,mobile}/src/AboutYouScreen.tsx`. Other screens (FS-2 to FS-10, SI-7, SI-9, activity, profile switcher) get their ids when their tests are written.
The Maestro sub-flow `e2e/mobile/subflows/about-you.yaml` and the Playwright helper `completeAboutYou` (added by the amendment, section 9) use these ids.

## 7. Questions and choices for the team lead
1. **A handed-over person who corrects their date of birth to under 18 at FS-1** (STORY-100 AC11 with AC8). AC8 says the own profile is deleted, but here the profile is the managed person's record (and, from slice 4, their documents). Options: A) delete it (the literal rule; destroys the record); B) detach it: `account_id` null and the typed date discarded, the managed profile kept with what the caregiver saved; C) refuse the save and keep the account. **Answered B by compliance on 20 Dec 2026**: detach the profile (`account_id` null), keep it and its earlier consent record exactly as they were and visible, delete the new account, discard the typed date, write nothing about the refusal to the profile, the log or the invite. Pinned in `STORY-100_handover_refusal.test.sql`.
2. **Gate column.** I chose `accounts.age_confirmed_at` (section 3.5) because S3-Q3 = A cannot be met by a gate derived from the profile's date of birth. If the backend-engineer prefers another shape, tell me and I change the tests; the protected seed amendments set both the marker and a date of birth, so they work either way.
3. **`get_about_you` / `get-about-you`** is a contract addition (section 3.5). Please confirm it, or give another way for FS-1 to read the saved name and date while the gate is closed.
4. **PR order**: bring the `profiles` SELECT policy for managed people into PR 4 (section 1a). Please confirm.
5. **Leap-day births** turn 18 on 1 March in a year without a 29 February (the same as PostgreSQL's `age()`). Accepted by compliance on 20 Dec 2026. Pinned in core and pgTAP at 28 February and 1 March, and at 18:29:59 and 18:30:00 UTC, in `save_about_you` (`STORY-100_age_gate.test.sql`), `create_managed_profile` and handover `create_invite` (`STORY-100_handover_refusal.test.sql`).
6. **Refused invites**: the owner's list shows an under-18-refused invite while the invite row exists; how long that is follows DATA_INVENTORY row 14, which I have not checked.
7. **Housekeeping**: TRACEABILITY.md and STORY-067 AC12 should name `STORY-067_join_activity.test.sql`; the stories' `rls_fixture.sql` should read `.psql`.

## 8. Tooling notes and facts
- pgTAP: `pg_prove` runs every `.sql` under `tests/`, subfolders included; `\ir` works from a test (verified). `pg_temp` helper functions are rolled back with the test. Impersonation is `set local role authenticated` plus `request.jwt.claims`, as in slice 2, wrapped in `pg_temp.act`.
- The age tests read Postgres `auth.sessions` and `auth.refresh_tokens` (GoTrue v2.199.0 tables, `refresh_tokens.user_id` is text): a schema change in a later GoTrue would fail those two checks, not hide a bug.
- `STORY-100.save-about-you.int.test.ts` calls the local PostgREST (`/rest/v1`) with the account's own token to prove the gate "even when the API is called directly".
- Integration tests assume `JOB_SECRET`, `WEB_ORIGIN`, `FUNCTIONS_LOG_FILE`, `SUPABASE_PUBLISHABLE_KEY` are set in the `functions` job.
- Still unverified from slice 2 and relevant here: Auth's behaviour when a user is deleted while holding a live access token (the tests expect our functions to answer 401 and the refresh token to be refused; if Auth honours the JWT until it expires, the 401 comes from our `userIdOf` check against Auth, which the test relies on).

## 9. Amendments to protected slice 2 files (S3-Q8 option A): prepared, not applied
`node docs/testing/s3-protected-amendments/amend.mjs --check` verifies that every old text occurs exactly once; without `--check` it applies. Apply in PR 3, together with the migration, then restore the protection list. **Files touched (9, all existing, all protected) and one new file:**
1. `backend/supabase/tests/STORY-091_consent_record.test.sql`: after the two redeems, `update profiles set date_of_birth` and `update accounts set age_confirmed_at` for every account (3 lines). Checked: with the amendment the file passes (71 of 71) on the full reference stack; without it 7 checks fail.
2. `e2e/support/seed.ts`: the seeded owner gets `age_confirmed_at` and a date of birth; new export `confirmAboutYouSql(accountId)`.
3. `e2e/support/flow.ts`: `joinThroughFlow` confirms the member after redeem (the harness's members have done FS-1; this covers `scripts/ci/maestro-seed.ts` and the Playwright specs that sign a member in).
4. `e2e/web/support/app.ts`: new helper `completeAboutYou(page, {day, month, year, keyboard})`.
5. `e2e/web/STORY-067-accept-invite.spec.ts`, 6. `e2e/web/STORY-091-consent.spec.ts`, 7. `e2e/web/STORY-091-keyboard.spec.ts`: call `completeAboutYou` after the last consent step (the keyboard spec uses its keyboard-only option).
8. `e2e/mobile/STORY-067-accept-invite.yaml` and 9. `e2e/mobile/STORY-091-consent.yaml`: `runFlow: subflows/about-you.yaml` after `consent-acknowledge`.
New, unprotected until section 10 adds it: `e2e/mobile/subflows/about-you.yaml`.
The amended files type-check and lint clean (checked in a scratch worktree with the script applied: `tsc -p apps/web` covers `e2e/web`). The Maestro and Playwright changes could not be executed here (no emulator, no browser run). `STORY-085-google-signin`, `STORY-078-*`, `STORY-093-*`, `STORY-095-*` need no edit: their members come from the harness seed. `e2e/mobile/design-screens.yaml` (not protected) also passes `consent-acknowledge`; android-qa decides whether it needs the sub-flow.

## 10. Protection proposal (for the team lead; I do not edit the protected list)
Add to `.claude/protected-tests.txt` (comment: "Slice 3 acceptance tests, proposed by qa-lead 20 Dec 2026, contract docs/testing/SLICE3_ACCEPTANCE.md"):
```
backend/supabase/functions/tests/STORY-062.admin-actions.int.test.ts
backend/supabase/functions/tests/STORY-065.handover.int.test.ts
backend/supabase/functions/tests/STORY-064.create-profile.int.test.ts
backend/supabase/functions/tests/STORY-066.create-invite.int.test.ts
backend/supabase/functions/tests/STORY-070.retention.int.test.ts
backend/supabase/functions/tests/STORY-100.save-about-you.int.test.ts
backend/supabase/functions/tests/helpers/slice3.ts
backend/supabase/tests/STORY-056_accounts_profiles_memberships.test.sql
backend/supabase/tests/STORY-058_rls_view.test.sql
backend/supabase/tests/STORY-062_rls_admin.test.sql
backend/supabase/tests/STORY-064_managed_profile.test.sql
backend/supabase/tests/STORY-065_handover.test.sql
backend/supabase/tests/STORY-066_invites.test.sql
backend/supabase/tests/STORY-067_join_activity.test.sql
backend/supabase/tests/STORY-070_activity_log.test.sql
backend/supabase/tests/STORY-092_parental_consent.test.sql
backend/supabase/tests/STORY-100_age_gate.test.sql
backend/supabase/tests/fixtures/rls_fixture.psql
docs/testing/SLICE3_ACCEPTANCE.md
docs/testing/s3-protected-amendments/amend.mjs
e2e/mobile/subflows/about-you.yaml
packages/core/test/STORY-092.age-check.test.ts
packages/core/test/STORY-100.date-of-birth.test.ts
```
Add the UI and e2e files of section 12 as they are written. The amended slice 2 files (section 9) go back on the list unchanged in name. Until the migration lands, the pgTAP and integration files above are expected to fail; that is their purpose.

## 11. Deliberately deferred (with reasons)
| Criterion | Reason | Where it lands |
| --- | --- | --- |
| STORY-070 AC1, 2, 4, 5 (document actions) | the document tables arrive with upload | slice 4 |
| STORY-070 AC3 (Doctor Mode `view`) | Doctor Mode | slice 7 |
| STORY-092 AC3 (no documents for an unapproved or unconsented child) | no documents table yet | slice 4 |
| STORY-058 cell 12 (removed member) | STORY-069 | slice 4 |
| STORY-071 AC3 (tap a document entry) | no documents | slice 4 |
| STORY-067 AC10 (App Link, QR scanner) | release key, OD-022 | slice 10 |
| `leave` and `remove` entries | STORY-068, STORY-069 | slice 4 |
| Withdrawing a managed adult's or a child's consent in the app | no story yet (team lead: slice 4, before friends' families join) | slice 4; the fixture sets `withdrawn_at` directly |
| Revoking an open invite | owner question open | when answered |
| Rate limits on the new functions | not specified; THREAT_MODEL values are open | with backend-engineer |
| Whether a withdrawn-consent managed adult's `activity_log` entries stay readable | not in a story | when decided |

## 12. Next step: end-to-end tests (the screen tests are written: `docs/testing/SLICE3_UI_CONTRACT.md`, 20 Dec 2026; the list below is what remains: the Playwright specs and Maestro flows, and `e2e/*/STORY-065-handover`)
Each is named as in TRACEABILITY.md. Contract for FS-1 is section 6; the other screens' ids are written with the tests.
- PR 2: `apps/{mobile,web}/test/STORY-062.admin-menu.test.tsx`; `apps/{mobile,web}/test/STORY-066.invite-screen.test.tsx` (AC2, 3, 5 text, 7, and the STORY-065 AC10 picker); `e2e/{mobile/STORY-062-transfer-ownership.yaml, web/STORY-062-transfer-ownership.spec.ts}`.
- PR 3: `apps/{mobile,web}/test/STORY-100.about-you-screen.test.tsx` (AC1, 2, 9, 13, 14, 15), `e2e/web/STORY-100-about-you.spec.ts` (AC9, 14 with axe, the three boxes, 200% text, offline reason), `e2e/mobile/STORY-100-about-you.yaml`.
- PR 4: `apps/{mobile,web}/test/STORY-064.profile-form.test.tsx`, `apps/{mobile,web}/test/STORY-092.child-approval.test.tsx`, `e2e/{mobile/STORY-064-add-managed-profile.yaml, web/STORY-064-add-managed-profile.spec.ts}`, `e2e/{mobile/STORY-092-parental-consent.yaml, web/STORY-092-parental-consent.spec.ts}`.
- PR 5: `e2e/mobile/STORY-065-handover.yaml`.
- PR 6: `apps/{mobile,web}/test/STORY-058.profile-switcher.test.tsx`, `apps/{mobile,web}/test/STORY-071.activity-screen.test.tsx`, `e2e/web/STORY-071-activity-log.spec.ts`, `e2e/mobile/STORY-071-activity-log.yaml`.
Proposed owners: the screen tests by qa-lead with the UI engineers' component names; the Playwright specs by web-qa; the Maestro flows by android-qa, against section 6 and the designs in `docs/design/` (reviewed 20 Dec 2026 in `docs/design/reviews/slice-3-design.md`; its open items B1 to B3 are not tested until decided).

## 13. Known limits of these tests
- **Run for real on 20 Dec 2026:** all pgTAP files (706 checks in 10 new files) on the local Supabase stack (Docker was started in the container), against a throwaway reference implementation (migrations 001 to 005 in the QA scratch area, not committed) written only to prove the tests are satisfiable and consistent: all new files pass, the existing slice 2 files still pass except `STORY-091_consent_record` (as predicted, section 1a), which passes once amended. The two core unit files (28 tests) pass against a reference and fail without the code (module not found). **Mutation checks:** removing the activity-entry deletion from the under-18 path fails the STORY-070 AC13 checks; a 13-month retention fails the retention checks; removing the owner check fails the denial cells.
- **Never run:** every `.int.test.ts` (no Edge Function runtime or CI shim here; they type-check and lint), the Playwright and Maestro changes.
- The reference caught: a plan count error in my files, a test that read before its own insert (`is(f(), select ...)` order), a junk `where false` line, and the `anon`-executable trigger function trap (section 3).
- A reference passing proves the tests can be satisfied, not that the real implementation is secure: security-engineer reviews the definer functions and the policies.

## 14. How each layer was run on 20 Dec 2026
`dockerd` started in the container; `supabase start --workdir backend -x studio,mailpit,imgproxy,vector,logflare,edge-runtime,realtime,postgres-meta` (images were cached); `pnpm db:test`. The baseline before my files: 5 files, 225 checks, pass. Commands and output are in the report that accompanied this page.
