# Slice 1 acceptance contract (walking skeleton)

Owner: qa-lead. Status: tests written, all failing because the code does not exist yet. Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit the tests: ask qa-lead and the team lead.
Stories: STORY-093, 095, 097, 098 (AC1-7), 099 (daily usage job only), 082 (wiring only), 058 (#13 generic guard).

**Not covered in slice 1 (by decision):** STORY-098 AC8-9 (tombstone replay, needs account tables, slice 9; `ops/test/STORY-098.tombstone-replay.test.ts` is not written). STORY-099 AC1-5 (routing, config, `documents.size_bytes`) and alert routing (slice 4). STORY-082 AC1-8 (real purge, slice 4). STORY-097 AC "no query on 401" is observed only as "no row written" (a query count is not visible from outside).

## 0. Conventions
- Plain `*.test.ts` need no network and no Docker (loopback closed ports and fake executables only). `*.int.test.ts` need `supabase start` + `supabase functions serve` and read env `SUPABASE_URL` (default `http://127.0.0.1:54321`), `SUPABASE_PUBLISHABLE_KEY`, `JOB_SECRET`, `WATCHDOG_SECRET`, `SUPABASE_DB_URL` (default `postgresql://postgres:postgres@127.0.0.1:54322/postgres`). The int tests throw if `JOB_SECRET`/`WATCHDOG_SECRET` are unset; CI generates random values for the local run.
- Test dev-dependencies the tests import (add them; versions are the team lead's call): `vitest`, `yaml`, `pg` (+ `@types/pg`) in `@fhr/ops` and `@fhr/backend`; `eslint` (9 or newer, flat config, `Linter` class) in `@fhr/i18n`; `@expo/config` in `@fhr/mobile`; `@playwright/test`, `@axe-core/playwright` at the root or in `e2e`.
- Script/test imports use explicit `.ts` extensions. Ops scripts and `packages/i18n/src/check-keys.ts` and `apps/mobile/scripts/check-target-sdk.ts` run with `node <file>.ts` (type stripping, erasable syntax only) and must import nothing outside `node:` built-ins, so they run before `pnpm install` finishes in a bare job. Each CLI runs `main()` only when it is the entry file (`import.meta.main`), so tests can import the functions.
- Bash tests need `bash` on PATH (CI ubuntu-latest). Test helpers `ops/test/helpers/workflow.ts` and `ops/test/helpers/fakes.ts` belong to the protected set.
- Edge Functions: every function in sections 5 sets `verify_jwt = false` in `backend/supabase/config.toml` (they authenticate with their own header); tests send no `Authorization`. 401 body is exactly `{"error":"unauthorized"}`; check the header first, before reading the body or touching the database.
- Workflow variable/secret names follow `docs/DISCOVERY_SUMMARY.md` part 2: vars `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `B2_S3_ENDPOINT`, `B2_BACKUP_BUCKET`, `BACKUP_AGE_RECIPIENTS`; secrets `JOB_SECRET`, `SUPABASE_DB_POOLER_URL`, `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`, `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`, `R2_USAGE_ACCESS_KEY_ID`, `R2_USAGE_SECRET_ACCESS_KEY`.

## 1. Workflows (CI job: `unit`)
Files `.github/workflows/{keep-alive,backup,restore-test,usage,purge}.yml`. Tests: `ops/test/STORY-097.keepalive-workflow.test.ts`, `STORY-098.backup-workflow.test.ts`, `STORY-098.restore-workflow.test.ts`, `STORY-099.usage-workflow.test.ts`, `STORY-082.purge-workflow.test.ts`.

Every file: `on:` is a mapping with `schedule` (5-field crons) and `workflow_dispatch` only (no `push`, `pull_request`, `pull_request_target`); top-level `permissions: {}`; every job has `environment: ops` and a job-level `if:` containing `vars.` (e.g. `if: vars.OPS_ENABLED == 'true'`); every `uses:` is `owner/repo@<40 hex>`; no `upload-artifact`; no `echo` of a secret; no `set -x`; the LAST step of the last job runs the heartbeat with no `if:` containing `always()`, `failure()` or `cancelled()`; text contains `secrets.JOB_SECRET` and `vars.SUPABASE_URL`.

| File | cron | Last step `run` matches | Extra |
| --- | --- | --- | --- |
| keep-alive.yml | exactly `17 3 * * *` | `node ops/keepalive.ts` | text has `vars.SUPABASE_PUBLISHABLE_KEY`; no `POOLER`, `DB_URL`, `service_role`, `sb_secret`, `SECRET_KEY` |
| backup.yml | exactly `5 2 * * *` | `node ops/heartbeat.ts backup` | runs `ops/backup.sh`; uses `secrets.SUPABASE_DB_POOLER_URL`, `vars.BACKUP_AGE_RECIPIENTS`, `secrets.B2_BACKUP_KEY_ID`, `secrets.B2_BACKUP_APPLICATION_KEY`, `vars.B2_S3_ENDPOINT`; no `AGE-SECRET-KEY`, `age -d`, `B2_USAGE`, `R2_USAGE` |
| restore-test.yml | day-of-month `1`, month and weekday `*` | `node ops/heartbeat.ts restore-test` | runs `ops/restore-test.sh` and `ops/check-stored-dump.ts`; `secrets.SUPABASE_DB_POOLER_URL`; no age private key; no `GITHUB_STEP_SUMMARY` or `GITHUB_OUTPUT` |
| usage.yml | one daily cron `M H * * *` | `node ops/heartbeat.ts usage` | runs `ops/usage.ts` and `ops/bucket-private.ts`; the four usage secrets above; no `secrets.B2_BACKUP_*`, `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY` (the bucket name `vars.B2_BACKUP_BUCKET` is allowed), `SUPABASE_DB_POOLER_URL`, `R2_ACCESS_KEY_ID`, `B2_DOCS_KEY_ID`; each job `permissions: { issues: write }` |
| purge.yml | one daily cron `M H * * *` | `node ops/heartbeat.ts purge` | a step `node ops/purge.ts` before the heartbeat step; no DB credential |

`ops/keepalive.ts` and `ops/heartbeat.ts` source: no `postgres://`, `POOLER`, `DB_URL`, `service_role`, `sb_secret`; the only `/rest/v1/` path is `rpc/ping`.
`ops/backup.sh` source: shebang bash, `set -e...`, `pipefail`, a `pg_dump ... | age` pipeline (line continuations allowed), text `db-backups` and `age-encryption.org/v1`; no line with `pg_dump` or `age` redirects to a file or uses `tee` (`2>/dev/null` and `>(...)` are fine). `ops/restore-test.sh` contains no `pg_prove`, `supabase test`, `pgtap`.

## 2. Ops modules (CI job: `unit`)
All in `ops/`, ES modules, exports exactly as named. `fetch` is always injected and typed as the global `fetch`.

**`ops/heartbeat.ts`**
- `export const JOBS: readonly ['keep-alive','backup','restore-test','usage','purge']`
- `export function sendHeartbeat(job: string, o: { baseUrl: string; jobSecret: string; fetch: typeof fetch }): Promise<{ ok: true } | { ok: false; status: number }>`: `POST {baseUrl}/functions/v1/ops-heartbeat`, header `x-job-secret`, body `{"job":job}`. Non-2xx gives `{ok:false,status}`; a network error rejects.
- CLI `node ops/heartbeat.ts <job>`; env `SUPABASE_URL`, `JOB_SECRET`. stdout `ok` (exit 0) | `error:heartbeat_failed` | `error:network` | `error:config` (exit 1) | `error:unknown_job` (exit 2, no request).

**`ops/keepalive.ts`**
- `export function runKeepAlive(o: { baseUrl: string; publishableKey: string; jobSecret: string; fetch: typeof fetch }): Promise<{ ok: true } | { ok: false; code: 'config' | 'ping_failed' | 'heartbeat_failed' | 'network' }>`
- Order: validate non-empty values (else `config`, zero requests); `POST {baseUrl}/rest/v1/rpc/ping` with header `apikey: <publishableKey>` (body `{}`); status 2xx and JSON body `1`, else `ping_failed` and STOP (no heartbeat); then `sendHeartbeat('keep-alive', ...)`, failure gives `heartbeat_failed`; a thrown fetch gives `network`.
- CLI `node ops/keepalive.ts`; env `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `JOB_SECRET`. stdout exactly `ok` (exit 0) or `error:<code>` (exit 1). Never prints a secret.

**`ops/purge.ts`**
- `export const PURGE_FUNCTIONS: readonly ['purge-trash','expire-uploads','process-deletions','remove-orphan-auth-users']`
- `export function runPurge(o: { baseUrl; jobSecret; fetch }): Promise<{ ok: boolean; failures: number; results: { name: string; status: number | null; processed: number | null }[] }>`: sequential `POST {baseUrl}/functions/v1/<name>` with `x-job-secret`; keeps going after a failure; a call fails if non-200, thrown, or body has no numeric `processed`. `ok` = `failures === 0`. The result object never contains the secret.
- CLI `node ops/purge.ts`; env `SUPABASE_URL`, `JOB_SECRET`. stdout `ok` | `error:purge_failed:<failures>` | `error:config`; exit 0 or 1.

**`ops/usage.ts`**
- `export const DEFAULT_LIMITS = { storageBytes: 20e9, dbBytes: 0.5e9, alertRatio: 0.7 }` (decimal bytes).
- `export interface Usage { r2Bytes: number; b2DocsBytes: number; b2BackupBytes: number; dbBytes: number }`
- `export function evaluateUsage(u: Usage, limits = DEFAULT_LIMITS): { storageBytes: number; storagePercent: number; dbBytes: number; dbPercent: number; storageOver: boolean; dbOver: boolean }`. Over means `bytes * 10 >= limit * 7` (integer arithmetic, `>=`). Percent is truncated (never rounded up) to one decimal: 13,999,999,999 B gives 69.9, 14,000,000,000 gives 70.
- `export function renderAlertBody(e: ReturnType<typeof evaluateUsage>): string`: only lines `name: number`, each matching `^[a-z_]+: \d+(\.\d)?$`, containing at least `storage_bytes`, `storage_limit_bytes`, `storage_percent`, `db_bytes`, `db_limit_bytes`, `db_percent` (percent printed with one decimal, e.g. `70.0`).
- `export function runUsage(o: { fetch; github: { repo: string; token: string }; supabase: { baseUrl: string; jobSecret: string }; measure: { r2Bytes(): Promise<number>; b2Bytes(bucket: 'documents-overflow' | 'db-backups'): Promise<number> }; limits? }): Promise<{ alerted: boolean }>`. DB size from `POST {baseUrl}/functions/v1/ops-usage` (rejects if not 200). `measure.b2Bytes` must include hidden versions (the CLI wiring's job; S3 signing is not in the tested surface). Under both thresholds: zero GitHub calls. Over either: exactly one write: `GET /repos/{repo}/issues?state=open&labels=usage-alert`; if an open issue titled `Usage alert` exists, `PATCH /repos/{repo}/issues/{n}`; else `POST /repos/{repo}/issues` with `{title:'Usage alert', labels:['usage-alert'], body}` (header `authorization: Bearer <token>`). One issue even if both limits are over.
- CLI (`node ops/usage.ts`) wiring is not unit-tested; it exits 0 after raising an alert and 1 only on a measurement error.

**`ops/bucket-private.ts`**
- `export type Target = { name: 'documents' | 'documents-overflow' | 'db-backups'; url: string }`
- `export function checkBucketsPrivate(o: { fetch; targets: Target[] }): Promise<{ ok: boolean; exposed: string[]; inconclusive: string[] }>`: one `GET` per target with no `authorization`, no `cookie`, no signature in the URL. 401 or 403 is private; any 2xx is `exposed`; anything else (404, 5xx, thrown) is `inconclusive`. `ok` only if both lists are empty. Names are listed in target order.
- `export function runBucketCheck(o: { fetch; targets: Target[]; github: { repo; token } }): Promise<{ ok: boolean; exposed: string[]; inconclusive: string[] }>`: when `exposed` is non-empty, one `POST /repos/{repo}/issues` whose body has lines `exposed_bucket: <name>` and no URL or key; when everything is private, zero GitHub calls. CLI exits 1 when `ok` is false.

**`ops/retention-check.ts`**
- `export function checkRetention(listing: { key: string; lastModified: string; hidden?: boolean }[], now: Date, maxAgeDays = 7): { ok: boolean; tooOld: number }`: only keys matching `^db-\d{4}-\d{2}-\d{2}\.dump\.age$` count; hidden versions count; age exactly `maxAgeDays` passes, one second more fails.
- CLI `node ops/retention-check.ts --stdin`: JSON array on stdin, `RETENTION_NOW` (ISO) optional; stdout `PASS` (exit 0) or `FAIL` (exit 1) and nothing else.

**`ops/check-stored-dump.ts`**
- `export function checkStoredDump(d: { listObjects(): Promise<{ key: string; lastModified: string; size: number }[]> }, now: Date): Promise<'PASS' | 'FAIL'>`: newest `db-YYYY-MM-DD.dump.age` by `lastModified`; `PASS` iff it is at most 48 h old and its size is at least `MIN_DUMP_BYTES` (20,000); uses the listing only and never reads the object; any throw gives `FAIL`; tombstones are ignored.
- CLI `node ops/check-stored-dump.ts`: B2 list-only config from env (`B2_S3_ENDPOINT`, `B2_BACKUP_BUCKET`, `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`); stdout `PASS`/`FAIL` only (stderr empty), exit 0/1; with no config it prints `FAIL`, exit 1.

**`ops/watchdog/worker.ts`** (Cloudflare Worker module; test `STORY-097.watchdog.test.ts`)
- `export interface WatchdogEnv { SUPABASE_URL; SUPABASE_PUBLISHABLE_KEY; WATCHDOG_SECRET; GITHUB_WATCHDOG_TOKEN; GITHUB_REPO /* "owner/repo" */ }`
- `export function runWatchdog(env: WatchdogEnv, fetch: typeof globalThis.fetch): Promise<{ late: string[] }>`. Always: `POST {SUPABASE_URL}/rest/v1/rpc/ping` (header `apikey`), then `GET {SUPABASE_URL}/functions/v1/ops-status` (header `x-watchdog-secret`); non-200 rejects. If nothing is late: no other call. For each late job: `GET https://api.github.com/repos/{repo}/issues?state=open&labels=watchdog`; if no open issue titled `Late job: <job>`, `POST /repos/{repo}/issues` with `{title:'Late job: <job>', labels:['watchdog'], body}` (body names the job only, no secret); then `GET /repos/{repo}/actions/workflows/<job>.yml` and, only if `state === 'disabled_inactivity'`, `PUT /repos/{repo}/actions/workflows/<job>.yml/enable`. Every GitHub call has `authorization: Bearer <GITHUB_WATCHDOG_TOKEN>`.
- `export default { scheduled(event, env, ctx): void }` calls `ctx.waitUntil(runWatchdog(env, fetch))` using the global `fetch`.
- Source contains no `postgres://`, `POOLER`, `DB_URL`, `service_role`, `sb_secret`, `JOB_SECRET`.

## 3. Backup and restore scripts (CI job: `unit`; bash)
Tests put fake `pg_dump`, `age`, `age-keygen`, `aws`, `pg_restore`, `psql` first on PATH (`ops/test/helpers/fakes.ts`) and set `TMPDIR` to an empty folder.

**`bash ops/backup.sh`**
- Env: `SUPABASE_DB_POOLER_URL`, `BACKUP_AGE_RECIPIENTS` (whitespace-separated age public keys; empty or unset: fail closed, exit non-zero, no upload), `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY` (exported as `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`, never on a command line), `B2_S3_ENDPOINT`, `B2_BACKUP_BUCKET` (default `db-backups`), `BACKUP_DATE` (optional `YYYY-MM-DD`, default `date -u +%F`).
- Runs `pg_dump --format=custom <pooler url> | age -r <k1> -r <k2> ...` into a header check, then uploads with `aws --endpoint-url <B2_S3_ENDPOINT> s3 cp <file> s3://<bucket>/db-<date>.dump.age`. **Accepted deviation (qa-lead, 19 Dec 2026):** the age output is checked for `age-encryption.org/v1` before its first byte is written, spooled to the temp folder as ciphertext only (`umask 077`, removed by a trap), and uploaded only after `pg_dump` and `age` both exit 0, so a failed dump never replaces the previous good one (a straight pipe into `aws s3 cp -` could finish an empty or partial object). Data without the age header: exit non-zero and `aws` is never called (no `UPLOADED` record). `set -o pipefail`: a failing `pg_dump`, `age` or `aws` fails the script. No plaintext on disk: the temp folder holds no dump text and is empty afterwards.
- stdout exactly `ok\n` on success; on failure nothing from the dump, the pooler URL or the keys on stdout or stderr.

**`bash ops/restore-test.sh`**
- Env: `SUPABASE_DB_POOLER_URL`, `RESTORE_TARGET_URL` (throwaway local Postgres, default `postgresql://postgres:postgres@127.0.0.1:54322/postgres`), `REPO_ROOT` (default: git root), `EXPECTED_MIGRATION_VERSION` (optional; default: the largest `<version>` of `$REPO_ROOT/backend/supabase/migrations/<version>_*.sql`). It must ignore `BACKUP_AGE_RECIPIENTS`.
- Flow: work in `mktemp -d` under `$TMPDIR` with a `trap` that removes it on every exit path; `age-keygen -o <key>`, public key from `age-keygen -y <key>`. One source `psql` session (statements on stdin, no `-c`) opens `begin isolation level repeatable read read only`, sets `row_security = off`, counts every table in schema `public`, and `auth.users` and `auth.identities` (SQL comment `/* fhr:table-counts */`, one `<table> <rows>` line each), exports its snapshot and stays open while `pg_dump --format=custom --snapshot=<id> <pooler url> | age -r <public key> > <dump.age>` runs. Then check the dump starts with `age-encryption.org/v1`; `age -d -i <key> <dump.age> | pg_restore --dbname <RESTORE_TARGET_URL>`; run the same count SQL on `RESTORE_TARGET_URL` with `psql -X -q -t -A -v ON_ERROR_STOP=1 -c` and compare: a table missing, extra or with another row count means FAIL, and so does a source with no public table or without either of the two sign-in tables. Last, the SQL with `/* fhr:migration-version */` prints the latest applied migration version, which must equal the expected one.
- stdout `PASS\n` (exit 0), or `FAIL\n` (exit 1) followed, when tables differ, by one `table: <name>` line each; no counts and no data; stderr empty (silence child stderr); no `aws` call. Any failing step, a differing table or a version mismatch prints `FAIL`.

## 4. i18n (CI jobs: `unit` for tests, `lint-types` for the lint rule and key check)
Catalogue: `packages/i18n/locales/en/*.json` (all files merged; top-level keys unique across files). i18next v4 plural suffixes (`pages_one`, `pages_other`). Keys the tests require: `home.title` = `Family Health Records`, `home.tagline` (non-empty, more than 5 characters), `common.pages` (`{{count}} page` / `{{count}} pages`). Every catalogue key must be used in `apps/` or `packages/ui` (non-test code) and every used key must exist.

**`packages/i18n/src/index.ts`**
- `createI18n(o: { locale: string; isDev?: boolean; resources?: Record<string, object> }): { locale: string; t(key: string, opts?: Record<string, unknown>): string; formatDate(d: Date | string): string; formatNumber(n: number, o?: Intl.NumberFormatOptions): string }`. `resources` (optional) replaces the bundled catalogue, shape `{ en: {...nested...}, hi: {...} }`.
- Resolution: `en`, `en-IN`, `en-US` and unknown locales use `en`; `en-XA` renders English through `pseudoLocalize`. Missing key: `isDev` true returns the key name even if English has it; `isDev` false returns the English text, and the key name if English lacks it too (never empty). Interpolation is not HTML-escaped. Default `isDev` = `false`.
- `formatDate`: `Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })` gives `19 Dec 2026`; a `YYYY-MM-DD` string is read as a calendar date (no timezone shift); a `Date` uses local time. `formatNumber`: `Intl.NumberFormat('en-IN', o)`, so `1234567.891` is `12,34,567.891`. Same output for `en`, `en-IN`, `en-XA`.
- `export function pseudoLocalize(s: string): string`: every ASCII letter outside `{{...}}` becomes an accented Latin letter (Latin-1 Supplement to Latin Extended-B), placeholders untouched, deterministic, length between 1.25 and 1.6 times the input for plain text (pad with accented letters or non-letters).

**`packages/i18n/src/check-keys.ts`** (CLI `node packages/i18n/src/check-keys.ts` prints `ok` and exits 0, else lists offending keys or `file:line` and exits 1)
- `flattenCatalogue(obj: object): string[]` sorted, unique, dotted, plural suffixes `_zero|_one|_two|_few|_many|_other` folded to the base key.
- `extractUsedKeys(source: string): string[]` static keys from `t('k')`, `t("k", {...})`, `i18n.t('k')`, `i18nKey="k"`; not `format('x')` or `split('x')`.
- `checkKeys(o: { catalogueKeys: string[]; usedKeys: string[] }): { missing: string[]; unused: string[] }` sorted, unique.
- `findConcatenation(source: string): number[]` 1-based lines where `t(...)` is joined with `+` on either side or wrapped in a template literal.
- `checkRepo(root: string): { catalogueKeys: string[]; usedKeys: string[]; missing: string[]; unused: string[]; concatenations: { file: string; line: number }[] }` scanning `apps/**` and `packages/ui/**` `.ts/.tsx/.js/.jsx`, skipping `node_modules`, `dist`, `build`, `.expo`, `test/`, `*.test.*`, `*.spec.*`.

**ESLint rule** `packages/i18n/src/eslint/no-literal-strings.ts` (default export: rule module) and `packages/i18n/src/eslint/index.ts` (default export `{ rules: { 'no-literal-strings': rule } }`, used as `fhr/no-literal-strings`). Reports one error per offending node (line of the node) for: JSX text containing anything other than whitespace; a string or no-expression template literal directly in a JSX expression container; a string literal (also inside a conditional or logical expression) in the props `title`, `label`, `placeholder`, `accessibilityLabel`, `alt`, `aria-label`, whether written `prop="x"` or `prop={'x'}`. Allowed: `alt=""`, other props (`testID`, `className`, `name`, `id`, `type`, `href`), calls like `t('k')`, identifiers. The repo `eslint.config.*` enables it as `error` for `apps/**` and `packages/ui/**` non-test files.

## 5. Edge Functions (CI job: `functions`; contract tests, local `supabase functions serve`)
Auth header per function: `x-job-secret` = env `JOB_SECRET`; `ops-status` uses `x-watchdog-secret` = env `WATCHDOG_SECRET`. The other secret is never accepted. Wrong, empty or missing gives 401 `{"error":"unauthorized"}`.

| Function | Request | 200 response | Other |
| --- | --- | --- | --- |
| `ops-heartbeat` | POST `{"job": name}`, names exactly `keep-alive`, `backup`, `restore-test`, `usage`, `purge` (case and whitespace exact) | `{"ok":true}` only | unknown name, missing name, non-string, non-JSON: 400 and no write. Auth is checked before the body. Writes by upsert of `(job, last_run_at = now())` into `public.job_heartbeats` (one row per job) |
| `ops-status` | GET | JSON object with exactly the five job names, each `"on_time"` or `"late"` | late = no row, or `last_run_at` older than 36 h (keep-alive, backup, usage, purge) or 35 days (restore-test); 35 h and 34 days are on time, 37 h and 36 days are late |
| `ops-usage` | POST | `{"db_bytes": <positive integer>}` and nothing else | size of the database (for a fresh local DB between 1 MB and 0.5 GB) |
| `purge-trash`, `expire-uploads`, `process-deletions`, `remove-orphan-auth-users` | POST | `{"processed":0}` | stubs in slice 1; real behaviour slice 4 |

## 6. Database (CI job: `db`; `supabase test db`)
- `public.job_heartbeats(job text primary key, last_run_at timestamptz not null)`, columns exactly these two. RLS enabled, no policies, `anon` and `authenticated` have no table privileges (SELECT and writes raise 42501), `service_role` can insert and upsert.
- `public.ping()` returns `integer` `1`, `LANGUAGE sql` or plpgsql, NOT `SECURITY DEFINER`, `EXECUTE` granted to `anon`, reads no table.
- Every table in `public` (partitions excluded): RLS enabled; RLS forced except `memberships` and `profiles`; owner is none of `anon`, `authenticated`, `service_role`, `authenticator`. Files: `STORY-097_job_heartbeats.test.sql`, `STORY-058_rls_all_tables.test.sql`.

## 7. Mobile target (CI job: `unit`, and `android` for the APK check)
- `apps/mobile/app.config.ts` (or `app.json`) resolves through `@expo/config` `getConfig(projectRoot, { skipSDKVersionRequirement: true })` (compileSdkVersion at least 36; 37 because Expo SDK 58 libraries require it; targetSdkVersion exactly 36) with plugin `['expo-build-properties', { android: { compileSdkVersion: 37, targetSdkVersion: 36 } }]`, `android.package` = `dev.fhr.app` (placeholder, OD-022), and no `READ_MEDIA_*`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE` in `android.permissions`.
- `apps/mobile/scripts/check-target-sdk.ts`: `parseBadging(text: string): { targetSdk: number | null; permissions: string[] }` (reads `targetSdkVersion:'N'` and `uses-permission` / `uses-permission-sdk-23: name='...'`); `parseAllowedPermissions(markdown: string): string[]` (every `android.permission.X` token inside the section whose heading is `Android permissions`, up to the next heading; no such section gives `[]`); `checkApk(o: { badging: string; allowedPermissions: string[] }): { ok: boolean; errors: string[] }` (target must be 36, message contains `targetSdkVersion`, `35` and `36` for a wrong value; each permission not allowed is named in `errors`; `READ_MEDIA_*`, `READ_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE` always fail, even if listed).
- CLI `node apps/mobile/scripts/check-target-sdk.ts <apk> [--inventory <md>]` (default `docs/compliance/DATA_INVENTORY.md`): runs `aapt2 dump badging <apk>` from PATH; stdout `ok` (exit 0) or reasons (exit 1); aapt2 failing gives exit 1; no argument gives a `usage` line and exit 2.
- **Open dependency:** `docs/compliance/DATA_INVENTORY.md` has no `Android permissions` section yet. The compliance-reviewer must add one (bullets of backticked `android.permission.*`) before the `android` job can pass.

## 8. UI smoke (CI jobs: `web-e2e`, `android`)
Screen at route `/` on web and the equivalent home screen on Android: heading `Family Health Records` (one `h1` on web, test id `home-title`), a tagline from `home.tagline` inside the `main` landmark (more than 5 characters beyond title and sample line), the sample line test id `home-pages` rendering `common.pages` with count 2 (`2 pages`). Web `<title>` contains `Family Health Records`. No console errors. Axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) has zero violations at 360, 768 and 1280 px in `en-US`, `en-IN` and `en-XA`, no allow-list.
- `e2e/web/STORY-093-home-smoke.spec.ts`: Playwright with `baseURL` from `playwright.config.ts` (built app, Chromium, Firefox, WebKit), per-describe `locale` (`en-US`, `en-IN`, `en-XA`); the app picks its language from `navigator.language`. In `en-XA` the title and sample line contain a character in U+00C0 to U+024F, the title is at least 1.25 times as long as the English one, no ASCII-only word of 3 or more letters remains in `main`, and there is no horizontal overflow or clipping at 360, 768, 1280 px.
- `e2e/mobile/STORY-095-api36-smoke.yaml` (tag `pr-smoke`, appId `dev.fhr.app`, device locale English): `launchApp` with cleared state, then `home-title` shows `Family Health Records` and `home-pages` shows exactly `2 pages`. This flow is the Hermes `Intl.PluralRules` spike: if it fails on text, add the pinned polyfill (ADR-007 item 2), do not edit the flow. Emulator API 36; fall back to API 34 only by OD-017 and say so in the PR.
- `e2e/mobile/STORY-093-pseudo-locale.yaml` (tag `pr-smoke`): CI runs this flow on a second emulator boot: it sets the system locale to en-XA (adb root, `setprop persist.sys.locale en-XA`, full `adb reboot`, wait for `sys.boot_completed`) and checks the applied locale is en-rXA before the flow starts; the emulator's `-prop` option cannot set it (CI run 50527547723). The flow is quarantined (issue #3). A per-app locale (`set-app-locales`) is not used: `launchApp clearState: true` wipes it, so the app would show English (CI run 50491455295). This flow proves that the app follows the system locale; it does not prove per-app locale switching. The English strings must be absent and `home-title`, `home-pages` must show accented text, `home-pages` still contains `2`, no `{{` visible.
- Note: amended 19 Dec 2026 for slice 2 sign-in (Q1), qa-lead and team lead. The three smoke tests above (`STORY-093-home-smoke.spec.ts`, `STORY-095-api36-smoke.yaml`, `STORY-093-pseudo-locale.yaml`) now sign in first as a seeded member through the stand-in provider (docs/testing/SLICE2_ACCEPTANCE.md section 7), then run their unchanged assertions on the signed-in Home, which keeps `home-title` and `home-pages` until the real Home arrives. Every existing assertion is kept.

## 9. Which job runs what
| CI job | Runs |
| --- | --- |
| `lint-types` | ESLint with `fhr/no-literal-strings`; `node packages/i18n/src/check-keys.ts`; type check of all test files |
| `unit` | Vitest plain `*.test.ts` in `ops/`, `packages/i18n/`, `apps/mobile/` (sections 1, 2, 3, 4, 7) |
| `db` | `supabase start`, migrations, `supabase test db` (section 6) |
| `functions` | `supabase start` + `supabase functions serve` with `JOB_SECRET`/`WATCHDOG_SECRET` exported, then Vitest `*.int.test.ts` in `ops/test` and `backend/supabase/functions/tests` (sections 2 keepalive/ops-status, 5) |
| `web-e2e` | Playwright `e2e/web/STORY-093-home-smoke.spec.ts` |
| `android` | build, `check-target-sdk.ts` on the APK, emulator, Maestro `STORY-095-api36-smoke.yaml` then `STORY-093-pseudo-locale.yaml` |
| `golden` | nothing from slice 1 |
| `security` | nothing from slice 1 (the workflow shape tests already check no secrets in logs and pinned actions) |

## 10. Known limits of these tests (stated, not hidden)
- The backup and restore scripts are proven against fake tools: they prove ordering, flags, failure handling and no plaintext on disk, not that real `pg_dump` works through the session pooler (ADR-005 says slice 1 proves that; devops-release runs it once by hand against the test project and records the result in `docs/CI.md`).
- The upload header guard is tested by an `age` stand-in that emits the header; real `age` output starts with the same line.
- The Hermes plural behaviour, the API 36 emulator and WebKit/Firefox behaviour are only proven when the `android` and `web-e2e` jobs run.
