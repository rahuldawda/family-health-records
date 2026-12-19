# STORY-097: Daily keep-alive so the free Supabase project never pauses

- **Role:** the owner; a parent who opens the app once a month.
- **Goal:** the database stays awake even when nobody uses the app for a week.
- **Reason:** PRD cross-cutting "daily keep-alive"; Supabase free projects pause after about 7 days idle (PRD limits, verify before relying on it).
- **Linked:** XC-keep-alive
- **Size:** one PR (GitHub Actions scheduled workflow, script in `ops/`, Edge Function `ops-heartbeat`).

## Acceptance criteria
1. **Given** the workflow file, **then** it has a daily `schedule` trigger and a manual `workflow_dispatch` trigger and runs in GitHub environment `ops`. *(unit: `ops/test/STORY-097.keepalive-workflow.test.ts` parsing the YAML)*
2. **Given** the keep-alive script, **when** run against a local Supabase, **then** it calls Edge Function `ops-heartbeat` with `JOB_SECRET`, the function runs one read-only query against the database (not only the API gateway), and the script exits 0. *(integration: `ops/test/STORY-097.keepalive.test.ts`)*
3. **Given** the database is unreachable or the function returns an error, **then** the script exits non-zero so the run is marked failed. *(integration: same file)*
4. **Given** a call to `ops-heartbeat` without `JOB_SECRET` or with a wrong one, **then** it returns 401 and runs no query. *(integration: same file)*
5. **Given** the script, **then** it holds no database credentials, reads no health data, and prints only "ok" or an error code. *(unit: workflow test file)*

6. **Given** each successful run, **then** `ops-heartbeat` records the job's last-run time, and Edge Function `ops-status` (gated by `WATCHDOG_SECRET`) answers only "late" or "on time" per job, with no other data. *(integration: `ops/test/STORY-097.ops-status.test.ts`)*
7. **Given** the watchdog Cloudflare Worker cron (OD-002, decided 19 Dec 2026), **when** a job is late, **then** it pings Supabase, opens a GitHub issue naming the late job, and re-enables the workflow if GitHub disabled it after 60 days without activity; on time, it does nothing. The Worker holds no database credentials. *(unit: `ops/test/STORY-097.watchdog.test.ts` with mocked GitHub and `ops-status`)*

## Edge cases
- Error: covered by criteria 3 and 4.
- Offline / permissions / older user / doctor: not applicable.

## Out of scope
- Paid monitoring services.
