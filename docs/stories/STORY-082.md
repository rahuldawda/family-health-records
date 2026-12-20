# STORY-082: Purge documents 30 days after deletion

- **Role:** the system; the owner who expects deleted files to really go.
- **Goal:** documents in Trash for 30 days are permanently deleted, file and row, keeping confirmed and `auto_accepted` values.
- **Reason:** REQ-031 (30-day trash), REQ-032, and the owner decision that documents have no other backup.
- **Linked:** REQ-031, REQ-032, REQ-035
- **Slice:** wiring in slice 1; AC1-8 in slice 4, PR S4-8, with STORY-070 AC4 and AC5. AC3 uses `lab_values` from PR S4-3 (S4-Q1 = A, team lead, 20 Dec 2026). Trash is set directly in the tests: the trash and restore cells (STORY-060, STORY-061) are not placed.
- **Size:** one PR (scheduled job in `ops/` calling a `JOB_SECRET`-gated purge Edge Function; integration tests).

## Acceptance criteria (integration: `backend/supabase/functions/tests/STORY-082.purge.int.test.ts`; pgTAP: `backend/supabase/tests/STORY-082_purge.test.sql`)
1. **Given** a document with `deleted_at` = now - 30 days + 1 minute, **when** the purge job runs, **then** it is kept.
2. **Given** a document with `deleted_at` = now - 30 days - 1 minute, **when** the job runs, **then** its storage object is deleted from the provider recorded in `storage_provider` (R2 or B2), and its `documents` and `document_pages` rows are deleted.
3. **Given** that document had confirmed or `auto_accepted` lab values, **then** those values remain with `source_deleted` = true and no page link; its pending and rejected values are deleted. (pending Q12)
4. **Given** the storage delete fails, **then** the row is not deleted and the job retries on the next run; the job reports a count of failures with no ids or names in the logs.
5. **Given** the job runs twice, **then** the second run changes nothing (idempotent).
6. **Given** a purge, **then** an `activity_log` entry "permanently deleted" (actor "system") is written.
7. **Given** a document not in Trash, **then** the job never touches it, whatever its age.
8. **Given** the job runs daily, **then** no document stays in Trash longer than 31 days (asserted by a check query in the job's own health check).

## Edge cases
- Empty: nothing to purge: job exits successfully.
- Error: provider unreachable: no rows removed; retry next run.
- Offline: not applicable (server job).
- Permissions: only the service role can hard-delete (STORY-060 cell 19).
- Older user / Doctor: not applicable.

## Out of scope
- Purging the 7-day database backups (they expire by lifecycle rule, STORY-098).
