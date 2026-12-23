# ADR-005: Keep-alive, nightly backups, restore tests and usage alerts

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead · Reviewers: devops-release, security-engineer, backend-engineer

## Context
Facts checked on 19 Dec 2026:
- **Supabase pausing.** Free projects are paused after one week of inactivity
  (https://supabase.com/pricing). The pausing guide was found in search but not opened
  directly, and the official pages don't define "activity". Free projects over 1 GB cannot be
  resumed (https://supabase.com/docs/guides/platform/free-project-pausing, unverified wording).
- **Supabase backups.** The free plan has no automatic backups. Docs advise
  `pg_dump` / `supabase db dump` kept off-site (https://supabase.com/docs/guides/platform/backups).
- **Connections.** The direct connection is IPv6-only on Free, and the session pooler is IPv4
  on all plans (https://supabase.com/docs/guides/database/connecting-to-postgres). GitHub-hosted
  runners are IPv4, so dumps must go through the session pooler. The docs don't say whether
  `pg_dump` is supported through it; slice 1 proves it.
- **GitHub schedules.** "In a public repository, scheduled workflows are automatically disabled
  when no repository activity has occurred in 60 days."
  (https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)
- **Cloudflare Workers.** The free plan includes 5 cron triggers per account and 100,000
  requests a day (https://developers.cloudflare.com/workers/platform/limits/).
- **B2 lifecycle rules.** `daysFromUploadingToHiding` and `daysFromHidingToDeleting` expire old
  files; rules run daily
  (https://www.backblaze.com/docs/cloud-storage-lifecycle-rules).

The owner decision is a nightly encrypted dump to B2, 7 days kept, and documents protected by the
30-day trash only.

## Decision
1. **Keep-alive (daily).** The GitHub Actions workflow `keep-alive.yml` runs at 03:17 UTC. It
   calls the RPC `public.ping()` through the REST API with the publishable key. The RPC returns
   `1`, reads no table and is granted to `anon`. Reason: a real request from outside is the
   plausible definition of activity. Slice 1 checks it by watching the dashboard's usage graph
   over a week.
2. **Heartbeats.** Every scheduled job ends by calling the Edge Function `ops-heartbeat(job)` with `JOB_SECRET`. The function verifies the secret and writes the row with the service role.
   The jobs are keep-alive, backup, restore-test, usage and purge. `job_heartbeats` holds only
   the job name and time.
3. **Independent watchdog (OD-002).** A Cloudflare Worker cron runs once a day on
   the Cloudflare account we already need. It:
   1. pings Supabase, as a second keep-alive;
   2. calls the Edge Function `ops-status` with `WATCHDOG_SECRET`, which answers only on-time or late for each job. The Worker holds no database credentials;
   3. if a heartbeat is late (keep-alive or backup over 36 h, which is one missed daily run plus 12 h of slack for GitHub's schedule delays; restore test over 35
      days, which is one month plus slack), opens a GitHub issue through a fine-grained token limited to this repository's
      Issues (write) and Actions (write);
   4. re-enables a scheduled workflow that GitHub has disabled.

   The owner gets the issue by GitHub's normal email. It needs no new provider and no paid
   service; it adds one secret and one token. Relying on repository activity alone was rejected,
   because a quiet repo stops both keep-alive and backups in the same week.
4. **Nightly backup (02:05 UTC).** The `backup.yml` workflow:
   1. runs `pg_dump` in custom format through the session pooler;
   2. pipes the output straight into `age` with recipient public keys only (the runner never
      holds a key that can decrypt stored dumps), so no plaintext touches
      the disk;
   3. uploads the result to B2 `db-backups` as `db-YYYY-MM-DD.dump.age`.

   The dump covers our schemas and `auth`; slice 1 decides between the CLI's
   roles/schema/data split and `pg_dump` from the docs. The upload uses a B2 key restricted to
   `db-backups` that can write but, where B2 allows it, not delete.

   The lifecycle rule sets `daysFromUploadingToHiding = 5` and `daysFromHidingToDeleting = 1`.
   Rules run once a day, so each dump is gone at most 7 days after upload. That keeps the PRD promise that a deleted account
   leaves the backups within a week.

   Backup security (key custody, Object Lock, the restore procedure) is specified in
   docs/adr/ADR-encryption-readiness.md by the security-engineer.
5. **Restore test (OD-001).** A private key in CI, together with B2 read access, would be the
   highest-value pair an attacker of the GitHub account could get (docs/security/THREAT_MODEL.md),
   so no key that can decrypt stored dumps is ever in CI.
   - **Monthly, automated.** On the 1st, and on manual dispatch, `restore-test.yml` takes a fresh
     dump through the same pipeline, encrypts it to a throwaway key generated in the job, then
     decrypts and restores it into a throwaway local Postgres (`supabase start`). It passes
     only if schema `public`, `auth.users` and `auth.identities` have the same tables with the same
     row counts as the source (counted and dumped from one exported snapshot) and the migration
     table matches `main`. It prints PASS, or FAIL and the names of the differing tables: no counts,
     no pgTAP against restored data and no canary row, because Actions logs in a public repository
     are public. The newest stored dump is judged from the listing only (under 48 h, at least 20,000
     bytes); only the owner's quarterly restore proves its bytes. It then records a heartbeat.
     (Changed 23 Dec 2026: "every table above zero" failed a new family, whose tables are empty.)
   - **Quarterly, by the owner.** The owner restores a real stored dump on their own computer,
     following `docs/ops/RESTORE.md` (written in slice 1), and records the date in
     `docs/STATUS.md`.
   - Considered and not chosen: a restore key held in CI with per-run approval, and a monthly
     manual-only restore.
6. **Daily usage job.** `usage.yml` reads:
   - bytes in R2 (S3 list);
   - bytes in B2 `documents-overflow` and `db-backups`;
   - database size, through the Edge Function `ops-usage` called with `JOB_SECRET`.

   It compares storage with 70% of 20 GB (R2 + B2, backups included) and the database with
   70% of 0.5 GB. If either is over, it opens or updates one GitHub issue containing numbers
   only.
7. **Nightly maintenance.** `purge.yml` calls the Edge Functions `purge-trash` (after 30 days,
   ADR-003), `expire-uploads`, `process-deletions` (REQ-035, within 30 days) and
   `remove-orphan-auth-users`, each with a job secret.
8. **Secrets.** The canonical list of environments and secret names is in
   docs/OWNER_SETUP.md. Scheduled jobs use the GitHub environment `ops`, limited to
   `main` and with no reviewers. They reach the database only through `SUPABASE_DB_POOLER_URL`
   (for the backup) or through Edge Functions that check `JOB_SECRET`.

## Consequences
- Five scheduled workflows. Each is idempotent and safe to re-run, and each writes a heartbeat.
- Documents are not backed up (owner decision). The threat model records losing the R2 or B2
  account as a residual risk.
- If the session pooler cannot run `pg_dump`, the fallback is `supabase db dump` against the
  same pooler. If neither works over IPv4, the fallback is the Cloudflare Worker exporting
  through the REST API, which is much weaker, and we escalate to the owner.

## Slice 1 results (19 Dec 2026, PR #2)
- **`pg_dump` through a session pooler: works locally.** The `db` CI job starts the local stack
  with Supavisor in session mode (tenant `pooler-dev`, fixed by the CLI), runs the real
  `ops/backup.sh` (pg_dump custom format → age → S3 stand-in), then the real `ops/restore-test.sh`
  into a second Postgres: `ok` and `PASS` (CI run 50491120059). **Not yet proven against the hosted
  Mumbai pooler**: that needs the owner's `SUPABASE_DB_POOLER_URL` in environment `ops`; the first
  manual `workflow_dispatch` of `backup.yml` settles it and is recorded in docs/CI.md and STATUS.
- **Accepted deviation in `backup.sh`** (qa-lead and security-engineer): the age output is checked
  for the age header before its first byte is written, spooled to the temp folder as ciphertext
  only, and uploaded only after `pg_dump` and `age` both succeed. A straight pipe into
  `aws s3 cp -` could finish an empty object and replace the newest good dump.
- **Security follow-ups before the owner creates the storage keys** (security review M1, M5, M6):
  the "read-only" usage keys could download documents, and a console "Read and Write" backup key
  could delete dumps. docs/OWNER_SETUP.md now holds those three keys; the
  narrowed design (list-only B2 keys made with the B2 CLI, a different R2 measure, no header read
  of stored dumps) is the next ops PR.
- Scheduled jobs skip, with no environment touched, until the repository variable `SUPABASE_URL`
  exists.
