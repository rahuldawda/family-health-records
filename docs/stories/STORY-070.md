# STORY-070: Activity log records who uploaded, viewed or deleted what, for whom

- **Role:** owner wanting to know who deleted Mum's 2019 report.
- **Goal:** an append-only record of actions with actor, report and person.
- **Reason:** REQ-026; trust inside a family that shares everything.
- **Linked:** REQ-026, REQ-023
- **Size:** one PR (`activity_log` table, triggers and Edge Function writes; pgTAP).

Team-lead position (ADR-003): actions are `upload`, `view`, `edit`, `confirm`, `delete`, `restore`, `purge`, `invite`, `join`, `leave`, `remove`, `role_change`, `handover`. `actor_account_id` null means "system". "view" = opening a document (signed download) or opening Doctor Mode for a profile, one entry each; viewing individual values is not logged. Retention: 12 months (OD-021, decided 19 Dec 2026).

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-070_activity_log.test.sql` unless stated)
1. **Given** a document insert, **then** one `upload` entry is written: actor, document id, profile id, group id, timestamp.
2. **Given** a signed download link is issued (STORY-063), **then** one `view` entry is written for the requesting account and document. *(contract: `backend/supabase/functions/tests/STORY-070.view-logged.test.ts`)*
3. **Given** Doctor Mode is opened for a profile, **then** one `view` entry is written for that profile with no document id; opening trends or single values writes nothing. *(contract: same file)*
4. **Given** an edit of document metadata or a value, and a value confirmed or rejected, **then** one `edit` or `confirm` entry is written per action.
5. **Given** a move to Trash, a restore and a purge, **then** `delete`, `restore` and `purge` entries are written; the purge entry has `actor_account_id` null (system).
6. **Given** membership events, **then** `invite`, `join`, `leave`, `remove`, `role_change` and `handover` entries are written (STORY-062, 065, 066, 067, 068, 069).
7. **Given** any client role (O, C, M, V), **when** it tries UPDATE or DELETE on `activity_log`, or INSERT directly, **then** denied; entries are written only by triggers and Edge Functions.
8. **Given** an entry, **then** it stores ids, action and timestamp only: no report text, values, file names or marker names (column whitelist test).
9. **Given** the actor's account is deleted (STORY-088), **then** `actor_account_id` becomes null through the foreign key `on delete set null`, no other column is rewritten, and the app shows the actor as "former member" (STORY-071).
10. **Given** an entry older than 12 months, **when** the daily retention job (a `JOB_SECRET`-gated purge function) runs, **then** it is deleted; an entry 12 months - 1 day old is kept (OD-021). *(integration: `backend/supabase/functions/tests/STORY-070.retention.test.ts`)*
11. **Given** a user from another family, **then** they see none of G1's entries (STORY-058 cells 6-10).

## Edge cases
- Empty: a new family has only `join` entries.
- Error: for uploads, deletes and admin actions the log write is in the same transaction, so the action fails if the log write fails; for views the link is still issued and the failure is counted without ids.
- Offline: views of cached reports offline are not logged.
- Permissions: all roles read; nobody edits.
- Older user / Doctor: Doctor Mode views are logged under the signed-in account.

## Out of scope
- Export of the log beyond own entries (STORY-087).
