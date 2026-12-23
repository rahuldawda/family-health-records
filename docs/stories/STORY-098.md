# STORY-098: Nightly encrypted database backup to B2, 7 days kept, monthly restore test

- **Role:** the owner, who would lose the family's confirmed values if the database were lost.
- **Goal:** an encrypted copy of the database every night, kept 7 days, proven restorable every month, and a restore that never brings back a deleted account.
- **Reason:** PRD cross-cutting item; owner decision "Nightly encrypted database dump to B2, 7 days kept"; Supabase free has no backups (PRD limits). Threat model SR-70 (restore replay of deletions).
- **Linked:** XC-backup-restore, REQ-035 (deleted accounts leave backups within a week), SR-70
- **Size:** one PR for the backup, one for the restore test (both covered here; split as the team lead prefers).

Secrets: the workflow runs in GitHub environment `ops` (`SUPABASE_DB_POOLER_URL`, `B2_BACKUP_KEY_ID`, `B2_BACKUP_APPLICATION_KEY`); the public encryption recipients come from repository variable `BACKUP_AGE_RECIPIENTS`. No decryption key for stored dumps is in CI (OD-001, decided 19 Dec 2026).

## Acceptance criteria (scripts in `ops/`, tests in `ops/test/`)
1. **Given** the backup workflow, **then** it has a nightly `schedule` and `workflow_dispatch`, runs in environment `ops`, pipes `pg_dump` straight into `age` encrypting to `BACKUP_AGE_RECIPIENTS`, and uploads only the encrypted stream to B2 bucket `db-backups`. *(unit: `ops/test/STORY-098.backup-workflow.test.ts` parsing the workflow)*
2. **Given** the upload step, **when** it is handed data that is not an age file (no age header), **then** it refuses to upload and the job fails. *(unit: `ops/test/STORY-098.backup-script.test.ts`)*
3. **Given** the backup job, **then** no plaintext dump is ever written to disk: `pg_dump` output goes only through the pipe into `age`; the script contains no redirect of plaintext to a file, uploads no workflow artifact, and prints nothing from the dump. *(unit: same script test, which runs the script with a fake `pg_dump` and asserts the runner's temp folder holds no plaintext afterwards)*
4. **Given** a backup taken on 2026-12-19, **then** its object name is exactly `db-2026-12-19.dump.age` (`db-YYYY-MM-DD.dump.age`), with no project or person names. *(unit: same script test)*
5. **Given** the B2 lifecycle rule set by the owner (hide 5 days after upload, delete 1 day after hiding; rules run daily), **when** the monthly check lists `db-backups` with the read-only usage key, **then** no dump is older than 7 days; otherwise the job fails. *(integration: `ops/test/STORY-098.retention-check.test.ts` against a mocked listing)*
6. **Restore test (OD-001, decided 19 Dec 2026). Given** the monthly restore workflow, **then** it takes a fresh dump, encrypts it with a throwaway age key generated inside the job, decrypts it, restores it into a throwaway local Postgres, and passes only if schema `public` has at least one table, the same tables with the same row count each as the source the dump was taken from (counted and dumped from one exported snapshot; an empty table is fine), and so do `auth.users` and `auth.identities`, the sign-ins, which the source must have, and the restored migration version equals `main`'s; it prints `PASS`, or `FAIL` followed by one `table: <name>` line for each table that differs (no counts, no data, no pgTAP run against restored data, no canary row), and the throwaway key is destroyed at the end. *(integration: `ops/test/STORY-098.restore-test.test.ts` with fake tools; `ops/test/run-local-pipeline.sh` with real ones)*
7. **Given** the monthly job, **then** the newest stored dump in `db-backups` exists, is from the last 2 days and is at least 20,000 bytes, judged from the listing only (name, date, size: the job's key can list and not read, because it also covers the documents bucket); the result is printed as `PASS` or `FAIL` only. That only `age` output is uploaded is checked before the upload (AC1). Whether the stored bytes open is proven only by the quarterly restore of a real stored dump, done by the owner offline (not automated). (Considered and not chosen: a restore key in CI, or a monthly manual restore.) *(integration: same restore-test file)*
8. **Given** a synthetic dump taken before an account deletion and a tombstone in `db-backups/tombstones/` dated after the dump (SR-70), **when** the restore script `ops/restore` runs its replay step, **then** the deleted account, its profile, its documents' rows and its membership are absent after restore, and its uploads for other profiles show no uploader. *(integration: `ops/test/STORY-098.tombstone-replay.test.ts`)*
9. **Given** the restore script, **then** it refuses to finish (non-zero exit, app not reopened) if the tombstone listing cannot be read. *(integration: same file)*

## Edge cases
- Empty: an empty database still produces a valid encrypted dump.
- Error: B2 upload failure fails the job (the watchdog in STORY-097 reports a missed or failed run, OD-002).
- Offline / permissions / older user / doctor: not applicable.

## Out of scope
- Backing up documents (owner decision: 30-day trash only). Point-in-time recovery. Object Lock on `db-backups` (OPEN in the encryption-readiness ADR).
