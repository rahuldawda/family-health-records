# @fhr/backend (Supabase project)

Supabase CLI 3.8.0 (npm `supabase`, pinned in this package). The CLI project root is `backend/`, so a CLI call is
`pnpm --filter @fhr/backend exec supabase --workdir .. <cmd>`, or `supabase --workdir backend <cmd>` from the repo root.
Config: `config.toml`. CLI 3.7.0 writes `config.jsonc` by default; this repo keeps TOML (made with `supabase config convert --to toml`).
Postgres 17 (as `supabase init` set it), `deno_version = 2` in `[edge_runtime]`. Default local ports: API 54321, DB 54322.

## What is here
- `migrations/`: forward-only SQL. Slice 1: `job_heartbeats`, `public.ping()`, `public.db_size_bytes()` (service_role only).
  Slice 2: `accounts`, `groups`, `profiles`, `memberships`, `invites`, `invite_claims`, `consent_text_versions`, `consent_records`,
  `rate_limit_hits` (RLS enabled and forced on all; clients can only read five of them through policies), `app.my_group_id()` and the
  other RLS helpers, the Before User Created hook `public.hook_before_user_created`, `public.redeem_invite`,
  `public.withdraw_my_consent` and the service-role-only helpers the invite functions call. Every SECURITY DEFINER function sets an
  empty `search_path`; `anon` can execute only `public.ping()`. `consent_text_versions` is empty on purpose: the release step that
  publishes the consent texts (`docs/compliance/consent-texts/`) fills it, and until then `redeem_invite` answers `consent_missing`.
  **`consent_text_versions` is empty on hosted until the final texts are published; joins answer `consent_missing` until then.**
  `seed.sql` (local and CI only, never a migration) inserts compliance's draft versions `privacy-6ea4c30d` and `family-2de4dd76`.
- Rate-limit keys are HMACs made with the function secret `RATE_LIMIT_HMAC_KEY` (at least 32 characters; a random value in the local and CI
  env file, generated and set by the owner on hosted, `docs/OWNER_SETUP.md` section 1). Without it `invite-preview` and `prepare-invite` answer 503.
- Slice 3 (PR 1): `profiles` loses `sex` and gains `relationship`, `approved_at`, `approved_by` (column list pinned by
  STORY-056); `accounts.age_confirmed_at` (the age gate, read from PR 3 on); `memberships.own_profile_id` is unique; the table
  `activity_log` (ids and action words only, readable by the family, written by service-role functions) with
  `public.purge_activity_log`, called daily by `functions/purge-activity-log` (`x-job-secret`); `redeem_invite` writes the `join` entry.
  Design: `docs/adr/ADR-003-addendum-slice3.md`.
- Slice 3 (PR 2): `invites.adult_confirmed_at`, `invites.refused_reason`; `app.group_of(account)` (the one definition of "which group",
  `app.my_group_id()` is `group_of(auth.uid())`); service-role-only `change_member_role`, `transfer_ownership`, `create_invite`,
  `list_open_invites`. Edge Functions `change-role`, `transfer-ownership`, `create-invite`, `list-invites` take the bearer token of a
  signed-in person (Auth verifies it; the account id comes from the session, never from the body) and answer `{"error": "<code>"}` only.
  `create-invite` needs `WEB_ORIGIN` in the functions' environment (the origin put in invite links; it answers 500 without it). A handover
  invite (`claim_profile_id`) is checked in `create_invite` (PR 5, below).
- Slice 3 (PR 3): the age gate. `app.group_of` needs live consent and an open gate (`accounts.age_confirmed_at` set, saved date of birth 18 or
  more on the confirmation day in India); `public.save_about_you` / `get_about_you` and Edge Functions `save-about-you` / `get-about-you`. Under 18 the
  call returns `under_18` after deleting everything about the person (a handed-over profile is detached, not deleted). Security fixes: invites are
  limited to 20 an hour per account (429 `rate_limited`) and 20 open per family (409 `too_many_open_invites`); `service_role` can only SELECT and
  INSERT on `activity_log`; `create-invite` answers with `Cache-Control: no-store`.
- Slice 3 (PR 4): people without a login. `public.create_managed_profile` (profile and consent record in one transaction; adult: `managed_adult`,
  `oral` or `signed_form`; under 18 in India: `parental`, `button`; a child made by the owner is approved at once, by a caregiver it waits),
  `approve_child_profile`, `decline_child_profile` (deletes the profile and its consent record, nothing else), `managed_profile_status`; the
  `profiles` SELECT policy through `app.managed_profile_visible` (creator and owner always; others while a live consent exists, a child also needs
  approval). Edge Functions `create-profile`, `approve-child-profile`, `decline-child-profile`. `seed.sql` now also holds the two draft texts
  `managed-086e0dea` and `parental-fab506db` (local and CI only).
- Slice 3 (PR 5): handover. `create_invite` takes a `claim_profile_id` (`handover_invalid` for a profile that does not exist, is in another family or has an
  account; `under_18` for a date of birth under 18 in India; no date of birth is allowed, FS-1 asks for it). `redeem_invite` refuses a claimed profile that
  is now under 18 (403 `under_18`, nothing created) and writes a `handover` entry besides `join`. A handed-over person who types an under-18 date at FS-1
  is deleted as in STORY-100, but the managed profile is detached (account_id null), not deleted.
- Slice 4 (S4-4): `public.withdraw_managed_consent` and `undo_managed_consent_withdrawal` (service role; Edge Functions `withdraw-consent`, `undo-consent-withdrawal`), activity actions
  `consent_withdraw` and `consent_undo`, column `activity_log.consent_record_id`. Design: `docs/adr/ADR-003-addendum-slice4-consent-withdrawal.md`.
- Consent text versions (STORY-101 AC10, STORY-064, STORY-110): `create-profile` and `undo-consent-withdrawal` take only the current published version of the kind
  (409 `consent_outdated` for a replaced one, 400 `consent_missing` for one never published; the undo request carries `text_version`). `redeem-invite` (join and handover) takes only the current privacy and family versions:
  409 `consent_outdated` for a published but replaced one (the app needs an update), 400 `consent_missing` for an unpublished one. `record_my_consent_again` answers the same two codes and writes one record per changed text, and
  `my_consent_state(privacy, family)` tells an app what still needs agreement, whether its own words are current, older or unpublished, `family_can_see` and `withdrew_before`.

- Slice 4 (S4-3): `documents`, `document_pages`, `lab_values` (design: `docs/adr/ADR-003-addendum-slice4-documents.md`). Readable by every member for the
  profiles they can read; INSERT only, for owner and caregiver (any profile with live consent) and member (own profile); no client UPDATE or DELETE yet.
  `documents.uploaded_by` is set by a trigger, `encryption_version` is 0, and each insert writes one `upload` entry to `activity_log` (ids only).
  A profile that has documents cannot be deleted (`on delete restrict`): the purge flows remove files and rows first.
- Slice 4 (S4-6): `public.remove_member(actor, target, now)` (service role only, `p_target` is an account id) and Edge Function `remove-member` `{account_id}`.
  The owner removes a member: the person becomes the owner of a new group ("My family", `created_by` = them) and their own profile, with its documents, pages
  and values, moves into it (`app.move_member_to_new_group`, shared with the approved leave of S4-5; object keys are untouched; what they uploaded for others and the
  managed profiles they created stay). One `remove` entry in the old group, ids only. Integrity errors inside the move surface as `move_failed`, never a row.
- Slice 4 (S4-5): `leave_requests` (RLS forced; the requester reads their own rows, the owner the family's; clients cannot write) and service-role-only
  `public.request_leave(actor, now)` (a second ask while one is pending returns the same id; the owner gets `owner_must_transfer`; five new asks a day per
  person) and `public.decide_leave(actor, request_id, approve, now)` (only the owner of that family; another family's request is `not_found`; `not_pending`
  when already decided). An approval calls the S4-6 move and writes one `leave` entry (ids only) in the old family, in one transaction. Edge Functions
  `request-leave` `{}` and `decide-leave` `{request_id, approve}`. A pending request disappears when the person leaves the family by any route. `decide_leave` locks memberships before the request (same order as `remove_member`, no deadlock). Decided requests older than 12 months are deleted by `purge_activity_log` (its `processed` is the sum of both deletes). `cancel_leave(actor, now)` / Edge Function `cancel-leave` `{}` deletes the caller's own pending request (200 `{ok: true}`, 409 `not_pending`).
  managed profiles they created stay). One `remove` entry in the old group, ids only. Integrity errors inside the move surface as `move_failed`, never a row. The move also expires the open invites the person created (and deletes their claims), clears `managed_by` on old-family profiles that name them, and fails closed if their profile would stay behind. `20261221010100`: `app.deployment_limits()` holds the deployment-wide caps (60 accounts, 20 groups, team-lead default pending the owner); triggers on `accounts` and `groups` answer `deployment_full` (409) above them.

  managed profiles they created stay). One `remove` entry in the old group, ids only. Integrity errors inside the move surface as `move_failed`, never a row. The move also expires the open invites the person created (and deletes their claims), clears `managed_by` on old-family profiles that name them, and fails closed if their profile would stay behind. `20261221010100`: `app.deployment_limits()` holds the deployment-wide caps (60 accounts and a sanity bound of 1000 groups, team-lead default pending the owner; a removal never depends on a group cap); triggers on `accounts` and `groups` answer `deployment_full` (409) above them. `remove_member` is limited to 10 an hour per owner (429). A group created by a removal has `groups.can_invite = false`: `invite_not_allowed` (403) on any invite (interim, owner decides the unlock; ADR-003 addendum slice4 leave/remove).

  managed profiles they created stay). One `remove` entry in the old group, ids only. Integrity errors inside the move surface as `move_failed`, never a row. The move also expires the open invites the person created (and deletes their claims), clears `managed_by` on old-family profiles that name them, and fails closed if their profile would stay behind. `20261221050100`: `app.deployment_limits()` holds the deployment-wide caps (60 accounts and a sanity bound of 1000 groups, team-lead default pending the owner; a removal never depends on a group cap); triggers on `accounts` and `groups` answer `deployment_full` (409) above them. `remove_member` is limited to 10 an hour per owner (429). A group created by a removal has `groups.can_invite = false`: `invite_not_allowed` (403) on any invite (interim, owner decides the unlock; ADR-003 addendum slice4 leave/remove).

- Slice 4 (S4-7): `create-upload`, `complete-upload`, `sign-download` (caller's JWT, presigned links of at most 300 s, R2 then B2 by `public.storage_bytes_in_use`), a real `expire-uploads`,
  `ops-usage` with `r2_bytes` and `b2_docs_bytes`. Environment and CI emulator needs: `docs/adr/ADR-004-addendum-slice4-storage.md`.

- Slice 4 (S4-1): `public.set_my_ui_mode(text)` (authenticated only, acts on the caller's own account, `calm` or `standard`, idempotent, no activity entry) and
  `accounts.ui_mode_chosen_at` (null until the person has chosen at setup; the first call sets it, later calls keep it).
- `functions/invite-preview`, `prepare-invite`, `redeem-invite`: the pre-auth and invite functions (contract in
  `docs/testing/SLICE2_ACCEPTANCE.md` section 5). They use `_shared/rest.ts` (fetch only, nothing to download at boot) and verify
  Google ID tokens themselves (`_shared/id-token.ts`). `remove-orphan-auth-users` is real: it deletes auth users with no `accounts` row
  older than 24 hours, with their claim, and every invite claim that expired more than 24 hours ago, whoever it belongs to (`processed`
  counts the users only). The one test override is `FHR_TEST_OIDC_JWKS_URL`, honoured only if
  `_shared/oidc-override.ts` allows the URL.
- `scripts/bootstrap-owner.ts`: creates the first family (see the warning below). `scripts/ci-only/`: the CI-only trust shim for the
  stand-in sign-in provider; every script there refuses to run outside a GitHub Actions job.
- Sign-in: `config.toml` has Google as the only provider and `enable_signup = true` because the hook is the gate. `supabase start`
  needs `GOOGLE_WEB_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in the environment (real values never go in git).
  Also `export DO_NOT_TRACK=1 SUPABASE_TELEMETRY_DISABLED=1` before `supabase start`: the CLI otherwise sends usage reports (PostHog).
- `tests/*.test.sql`: pgTAP, run by `supabase test db` (protected tests).
- `functions/`: ops Edge Functions, all `verify_jwt = false`; each checks its own header first, before reading the body.
  `ops-heartbeat`, `ops-usage` and the stubs `purge-trash`, `expire-uploads`, `process-deletions`, `remove-orphan-auth-users`
  use `x-job-secret`; `ops-status` uses `x-watchdog-secret`. Shared code is in `functions/_shared/`.
- `functions/tests/*.int.test.ts`: contract tests (protected), run by `pnpm --filter @fhr/backend test:int`.

## Consent texts on a hosted database: `scripts/publish-consent-texts.ts`
```
SUPABASE_DB_URL=<admin connection> [SUPABASE_DB_CA_FILE=<ca.pem>] node backend/supabase/scripts/publish-consent-texts.ts            # dry run
SUPABASE_DB_URL=<admin connection> [SUPABASE_DB_CA_FILE=<ca.pem>] node backend/supabase/scripts/publish-consent-texts.ts --apply    # publish
```
Publishes the versions in `packages/core/src/consent-versions.ts` (default kinds: `privacy_notice`, `family_visibility`, `disclaimer`; `--kinds managed_adult,parental` or
`--kinds all` for the others). A text with a placeholder, a wrong hash, a catalogue that differs from the file, or uncommitted changes blocks the whole run and nothing is
written. `--apply` also refuses any version without a committed compliance sign-off line in `docs/compliance/consent-signoffs.txt`; the dry run names the missing ones. Insert only, one transaction, safe to run again. Same TLS rule as the bootstrap script. Owner steps: `docs/PROD_SETUP.md` step 13a.

## First family: `scripts/bootstrap-owner.ts`
```
SUPABASE_DB_URL=<admin connection> WEB_ORIGIN=https://<web origin> [SUPABASE_DB_CA_FILE=<ca.pem>] \
  node backend/supabase/scripts/bootstrap-owner.ts --family-name "<family>" --display-name "<founder's name>"
```
For any database that is not on this machine the script refuses to run unless TLS is verified (`sslmode=verify-full` in the URL, or
`SUPABASE_DB_CA_FILE` naming the CA certificate) and unless `WEB_ORIGIN` is set to an `https` origin; there is no default for a real database.
It creates one group, one profile with no login and one single-use, 7-day owner invite, and prints one line: the invite link.

**WARNING: the printed link is the ownership of that family.** Whoever opens it first and signs in with Google becomes the owner.
Treat it like a password: run the script only on your own machine, hand the link to the founder over a private channel, never put it
in an issue, a pull request, a chat with a bot, CI output or a log, and never run it from CI. `SUPABASE_DB_URL` is an admin
connection string: keep it in your shell only. The script never prints it, but nothing stops you from leaking it yourself. A second
run makes a separate family; to withdraw an unused link, delete its row in `public.invites`.

## Commands CI must run (job `db`)
```
pnpm install --frozen-lockfile
pnpm --filter @fhr/backend exec supabase --workdir .. start
pnpm --filter @fhr/backend db:test
```
`db:test` is `supabase --workdir .. test db`. Nothing here was run on the authoring machine (no Docker).

## Commands CI must run (job `functions`)
`JOB_SECRET` and `WATCHDOG_SECRET` are random per run and never committed. The functions read them from the edge
runtime environment. Locally they come from an env file passed to `functions serve`. Use a git-ignored file such as
`backend/supabase/.env.functions.local` (matched by `.env.*.local` in `backend/supabase/.gitignore`). Never commit a `.env`.
```
export JOB_SECRET="$(openssl rand -hex 32)"
export WATCHDOG_SECRET="$(openssl rand -hex 32)"
export RATE_LIMIT_HMAC_KEY="$(openssl rand -hex 32)"   # the handover-email contract test computes the same HMAC
export WEB_ORIGIN="http://127.0.0.1:4173"
export FUNCTIONS_LOG_FILE="$PWD/functions.log"          # the log-scan tests read the functions' output from here
export DO_NOT_TRACK=1 SUPABASE_TELEMETRY_DISABLED=1
printf 'JOB_SECRET=%s\nWATCHDOG_SECRET=%s\nRATE_LIMIT_HMAC_KEY=%s\nWEB_ORIGIN=%s\n' "$JOB_SECRET" "$WATCHDOG_SECRET" "$RATE_LIMIT_HMAC_KEY" "$WEB_ORIGIN" > backend/supabase/.env.functions.local
pnpm --filter @fhr/backend exec supabase --workdir .. start
pnpm --filter @fhr/backend exec supabase --workdir .. functions serve --env-file supabase/.env.functions.local > "$FUNCTIONS_LOG_FILE" 2>&1 &
# wait until http://127.0.0.1:54321/functions/v1/ops-status answers (401 is fine), then:
pnpm --filter @fhr/backend test:int
```
The ops int tests (`ops/test/*.int.test.ts`) run in the same job with the same exported variables.
The `--env-file` path is resolved by the CLI; if it is not found, pass an absolute path.
Tests read `SUPABASE_URL` (default `http://127.0.0.1:54321`), `SUPABASE_DB_URL`
(default `postgresql://postgres:postgres@127.0.0.1:54322/postgres`), `JOB_SECRET`, `WATCHDOG_SECRET`.
The edge runtime supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the functions.
- Slice 3 (PR 3 security fixes): an under-18 refusal and `remove_orphan_auth_users` also delete the person's rows in Auth's own
  `auth.audit_log_entries` (email, name, IP); a refused founder's profile (no manager) is deleted, a caregiver-managed one is detached;
  `app.my_age_gate_open()` replaces the client-callable `app.age_gate_open(uuid)`; `public.purge_rate_limit_hits` (Edge Function
  `purge-rate-limit-hits`, `x-job-secret`, nightly) removes rate-limit windows older than a day.
- Slice 3 (R13): a handover invite is bound to one email. `create-invite` takes `handover_email` for a handover invite (required, else
  `invalid_email`; refused on an ordinary invite) and stores only `HMAC-SHA256(RATE_LIMIT_HMAC_KEY, 'handover-email:' || lower(trim(email)))` in
  `invites.handover_email_hmac` through `public.create_handover_invite`; `prepare-invite` asks `public.invite_email_matches` with the hash of Google's
  verified email and answers a mismatch as `invite_unusable`. The hash is cleared when the invite is used or refused (trigger) and, for an invite that
  expired unused, by `public.clear_expired_handover_emails`, run by the nightly `purge-rate-limit-hits` function (its `processed` is the sum).

## S3 stand-in for the storage functions (S4-7: STORY-063, STORY-099)
The storage functions sign links for two providers, Cloudflare R2 and Backblaze B2. Tests and local runs put one MinIO behind both (two private buckets, random keys, no telemetry; details and the variable names in `docs/CI.md`, "S3 stand-in: MinIO"). `pnpm test:local int` starts it and passes its settings to the functions and the tests. By hand, with the stack up:
```
d="$(mktemp -d)"                                                                          # outside the repository: the key file holds random credentials
bash scripts/ci/minio.sh start --functions-env "$d/minio-functions.env" --test-env "$d/minio-test.env"
set -a; . "$d/minio-test.env"; set +a                                                       # R2_BUCKET, B2_DOCS_BUCKET, R2_ROUTING_THRESHOLD_BYTES, SIGNED_URL_TTL_SECONDS
MINIO_ENV_FILE="$d/minio-functions.env" FUNCTIONS_LOG_FILE="$d/functions.log" bash scripts/ci/serve-functions.sh   # appends the S3 settings to the functions env file (needs RUNNER_TEMP, GOOGLE_WEB_CLIENT_ID, WEB_ORIGIN too, see its header)
pnpm --filter @fhr/backend test:int
bash scripts/ci/minio.sh stop
```
The functions' S3 settings are `R2_*` and `B2_DOCS_*` names from ADR-004 plus `R2_S3_ENDPOINT` and `R2_REGION` (endpoint and region override for the stand-in). 
## complete-upload hashes as a stream (S5-A6)
`complete-upload` reads the stored object in chunks and feeds an incremental SHA-256 (`functions/_shared/sha256.ts`, a small dependency-free implementation checked against node's crypto: `node:crypto` needs `@types/node` downloaded and `jsr:@std/crypto@1.1.0` needs jsr.io at function start, and neither was reachable from the build host). Memory stays bounded whatever the file size, and the read stops as soon as it passes `MAX_UPLOAD_BYTES` or the recorded size (`_shared/stream-hash.ts`). The Edge Function memory limit of the hosted free plan is UNVERIFIED (supabase.com was not reachable from the build session), and streaming makes it moot for this step. `COMPLETE_HASH_MAX_BYTES` stays as a second ceiling.
The CPU time of the hosted free plan for hashing 64 MiB in JavaScript is also UNVERIFIED; if it is too tight, lower `COMPLETE_HASH_MAX_BYTES`.
