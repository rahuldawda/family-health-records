# STORY-070: Activity log records who uploaded, viewed or deleted what, for whom

- **Role:** owner wanting to know who deleted Mum's 2019 report.
- **Goal:** an append-only record of actions with actor, report and person.
- **Reason:** REQ-026; trust inside a family that shares everything.
- **Linked:** REQ-026, REQ-023
- **Slice:** 3, PR 1, with STORY-056 (team lead, 20 Dec 2026): the table, the membership events of the slice 3 actions, the client restrictions and the 12-month retention, plus STORY-067 AC12. **AC1-5 moved to slice 4** (team lead, 20 Dec 2026): they log document actions, and the document tables arrive with upload in slice 4. AC3 needs Doctor Mode, so it is slice 7 (S3-Q6, team lead, 20 Dec 2026); AC1, 2, 4 and 5 are slice 4: AC1 in PR S4-3, AC2 in PR S4-7, AC4 and AC5 in PR S4-8 (TRACEABILITY, slice 4 plan). The value part of AC4 uses `lab_values`, which PR S4-3 creates (S4-Q1 = A, team lead, 20 Dec 2026). Withdrawing a managed person's consent writes an ids-only entry (STORY-101 AC14).
- **Size:** one PR (`activity_log` table in a new migration, writes inside the admin functions, retention function; pgTAP and contract).

Team-lead position (ADR-003): actions are `upload`, `view`, `edit`, `confirm`, `delete`, `restore`, `purge`, `invite`, `join`, `leave`, `remove`, `role_change`, `handover`. `actor_account_id` null means "system". "view" = opening a document (signed download) or opening Doctor Mode for a profile, one entry each; viewing individual values is not logged. Retention: 12 months (OD-021, decided 19 Dec 2026).

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-070_activity_log.test.sql` unless stated)
1. **(Slice 4.) Given** a document insert, **then** one `upload` entry is written: actor, document id, profile id, group id, timestamp.
2. **(Slice 4.) Given** a signed download link is issued (STORY-063), **then** one `view` entry is written for the requesting account and document. *(contract: `backend/supabase/functions/tests/STORY-070.view-logged.int.test.ts`)*
3. **(Slice 7, with Doctor Mode; S3-Q6.) Given** Doctor Mode is opened for a profile, **then** one `view` entry is written for that profile with no document id; opening trends or single values writes nothing. *(contract: same file)*
4. **(Slice 4.) Given** an edit of document metadata or a value, and a value confirmed or rejected, **then** one `edit` or `confirm` entry is written per action.
5. **(Slice 4.) Given** a move to Trash, a restore and a purge, **then** `delete`, `restore` and `purge` entries are written; the purge entry has `actor_account_id` null (system).
6. **Given** membership events, **then** entries are written for `invite` (STORY-066), `join` (STORY-067 AC12), `role_change` (STORY-062) and `handover` (STORY-065) in slice 3, and for `leave` (STORY-068) and `remove` (STORY-069) in slice 4. Each is written in the same transaction as its action.
7. **Given** any client role (O, C, M, V), **when** it tries UPDATE or DELETE on `activity_log`, or INSERT directly, **then** it is denied; entries are written only by server functions and triggers.
8. **Given** an entry, **then** it stores ids, action and timestamp only: no report text, values, file names or marker names (column whitelist test).
9. **Given** the actor's account row is deleted, **then** `actor_account_id` becomes null through the foreign key `on delete set null`, no other column is rewritten, and the app shows the actor as "former member" (STORY-071). In slice 3 the test deletes the account row directly; the real deletion flow is STORY-088 (slice 4).
10. **Given** an entry older than 12 months, **when** the daily retention job (a `JOB_SECRET`-gated purge function) runs, **then** it is deleted; an entry 12 months - 1 day old is kept (OD-021). A call with no secret or a wrong one gets 401 and deletes nothing. *(integration: `backend/supabase/functions/tests/STORY-070.retention.int.test.ts`)*
11. **Given** a user from another family, **then** they see none of G1's entries (STORY-058 cells 6-10).
12. **IDs only for membership events (compliance, 20 Dec 2026). Given** each membership event of AC6, **then** the entry holds only ids (actor, group, target account or profile, invite id where there is one), the action, and for `role_change` the old and new role. It never holds an email, a name or a date of birth. The test checks every column of every membership entry written by the slice 3 flows against the email, display name and date of birth used in the fixture.
13. **Under-18 refusal (CONSENT.md 4.2). Given** a joiner is refused at FS-1 for being under 18 (STORY-100 AC8), **then** no activity entry about that person remains, including the `join` entry written at redeem. *(pgTAP: `backend/supabase/tests/STORY-100_age_gate.test.sql`)*

## Edge cases
- Empty: a new family has only `join` entries.
- Error: for admin actions (and, from slice 4, uploads and deletes) the log write is in the same transaction, so the action fails if the log write fails. For views (slice 4), the link is still issued and the failure is counted without ids.
- Offline: views of cached reports offline are not logged.
- Permissions: all roles read; nobody edits.
- Older user / Doctor: Doctor Mode views are logged under the signed-in account (slice 7).

## Out of scope
- Export of the log beyond own entries (STORY-087).
