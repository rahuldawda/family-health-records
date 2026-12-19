# @fhr/backend (Supabase project)

Supabase CLI 3.7.0 (npm `supabase`, pinned in this package). The CLI project root is `backend/`, so a CLI call is
`pnpm --filter @fhr/backend exec supabase --workdir .. <cmd>`, or `supabase --workdir backend <cmd>` from the repo root.
Config: `config.toml`. CLI 3.7.0 writes `config.jsonc` by default; this repo keeps TOML (made with `supabase config convert --to toml`).
Postgres 17 (as `supabase init` set it), `deno_version = 2` in `[edge_runtime]`. Default local ports: API 54321, DB 54322.

## What is here
- `migrations/`: forward-only SQL. Slice 1: `job_heartbeats`, `public.ping()`, `public.db_size_bytes()` (service_role only).
- `tests/*.test.sql`: pgTAP, run by `supabase test db` (protected tests).
- `functions/`: ops Edge Functions, all `verify_jwt = false`; each checks its own header first, before reading the body.
  `ops-heartbeat`, `ops-usage` and the stubs `purge-trash`, `expire-uploads`, `process-deletions`, `remove-orphan-auth-users`
  use `x-job-secret`; `ops-status` uses `x-watchdog-secret`. Shared code is in `functions/_shared/`.
- `functions/tests/*.int.test.ts`: contract tests (protected), run by `pnpm --filter @fhr/backend test:int`.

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
printf 'JOB_SECRET=%s\nWATCHDOG_SECRET=%s\n' "$JOB_SECRET" "$WATCHDOG_SECRET" > backend/supabase/.env.functions.local
pnpm --filter @fhr/backend exec supabase --workdir .. start
pnpm --filter @fhr/backend exec supabase --workdir .. functions serve --env-file supabase/.env.functions.local &
# wait until http://127.0.0.1:54321/functions/v1/ops-status answers (401 is fine), then:
pnpm --filter @fhr/backend test:int
```
The ops int tests (`ops/test/*.int.test.ts`) run in the same job with the same exported variables.
The `--env-file` path is resolved by the CLI; if it is not found, pass an absolute path.
Tests read `SUPABASE_URL` (default `http://127.0.0.1:54321`), `SUPABASE_DB_URL`
(default `postgresql://postgres:postgres@127.0.0.1:54322/postgres`), `JOB_SECRET`, `WATCHDOG_SECRET`.
The edge runtime supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the functions.
