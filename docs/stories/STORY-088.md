# STORY-088: Delete my account in the app and on the web; completed within 30 days and confirmed

- **Role:** any member who wants to leave for good.
- **Goal:** ask for account deletion from the app or the website and be told when it is done.
- **Reason:** REQ-035 "Deletion completes within 30 days and is confirmed"; store rules require in-app and web deletion; threat model SR-70.
- **Linked:** REQ-035, REQ-030, REQ-032, XC-backup-restore, SR-70
- **Slice:** moved from slice 3 to slice 4 (team lead, 20 Dec 2026): deletion removes documents and storage objects, which arrive with upload in slice 4. Release gate G25 still blocks the release until this story is done; it is not a slice gate. The final confirmation email (OD-012) and the restore replay of tombstones (STORY-098 AC8-9) stay in slice 9. Built in PR S4-10, after the storage of PR S4-7; the same job also deletes withdrawn managed profiles (STORY-101 AC12, AC13).
- **Size:** one PR (`deletion_requests`, request screens on mobile and a web page, scheduled `process-deletions` job; contract and pgTAP).

Timeline (OD-012, decided 19 Dec 2026): the account's live data is purged within 23 days of the request. B2 lifecycle on `db-backups` hides a dump 5 days after upload and deletes it 1 day after hiding, and rules run once a day, so every dump is gone at most 7 days after upload. Everything, backups included, is gone within 30 days of the request. Confirmation is shown at request time with the completion date, in the app and on the web; a final email is sent only if a free sender is verified in slice 9 (team lead's call). Cancel window (team-lead call recorded in DATA_INVENTORY.md section 3, item 8, and screen C9 in CONSENT.md 1.9): 7 days from the request; purging starts on day 8 and is complete by day 23 (AC11, AC12).

## Acceptance criteria
1. **Given** a signed-in user in the app, **when** they choose "Delete my account", **then** an explicit confirm step explains what will be deleted and what stays, offers "Download my data" first (STORY-087), and on confirm creates a `deletion_requests` row with `requested_at`. This is the same entry as "Withdraw consent and delete my account" (STORY-091 AC5): one confirm both withdraws the consent and creates the request, in one call. *(UI-mobile: `e2e/mobile/STORY-088-delete-account.yaml`)*
2. **Given** the web app, **then** the same request can be made from a page reachable without installing the app (signed in with Google). *(UI-web: `e2e/web/STORY-088-delete-account.spec.ts`)*
3. **Given** a request, **then** the user is signed out on all devices and the offline cache is wiped (STORY-080). *(contract: `backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts`)*
4. **Given** `process-deletions` runs, **then** it deletes the auth user (and the account's `auth.audit_log_entries` rows, L12 in `docs/security/reviews/slice-3-final.md`), the `accounts` row, the membership, the own profile (never leaving it with `account_id` null, I11 in `docs/security/reviews/slice-3-pr4-5.md`; a profile taken over by handover is the own profile and is deleted with the person, S4-Q4, team lead, 20 Dec 2026) and every document on it (rows and storage objects in R2 or B2), including documents in Trash. *(contract: same file; pgTAP: `backend/supabase/tests/STORY-088_delete_account.test.sql`)*
5. **Given** a request at time t, **then** step 4 is complete by t + 23 days at the latest (injected clock: a request at t is processed when the job runs at t + 23 days - 1 minute; no request is left past t + 23 days). *(contract: same file)*
6. **Given** the purge of an account, **then** `process-deletions` writes a tombstone object to `db-backups` under `tombstones/` holding only the account UUID and the time (no name, email or health data), used by the restore replay (SR-70, STORY-098). Tombstones in B2 vs an owner-kept list: OPEN (threat model 6.12). *(contract: same file)*
7. **Given** documents the user uploaded for other profiles, **then** they stay with those profiles; `uploaded_by` becomes null through the foreign key `on delete set null` and the app shows "former member" as uploader. *(pgTAP: same file)*
8. **Given** the activity log, **then** this user's past entries keep everything except `actor_account_id`, which becomes null (`on delete set null`), shown as "former member" (STORY-070). *(pgTAP: same file)*
9. **Given** a request at time t, **then** the confirmation screen (app and web) shows "Your account will be fully deleted by <t + 30 days>", and the request row keeps only `requested_at`, `completed_at` and a non-identifying id once done (OD-012). *(UI-mobile: `e2e/mobile/STORY-088-delete-account.yaml`; UI-web: `e2e/web/STORY-088-delete-account.spec.ts`; contract: same file)*
10. **Given** the owner requests deletion while other members remain, **then** the request is refused with "Make someone else the owner first" until ownership is transferred (STORY-062; OD-010, decided 19 Dec 2026). *(contract: same file)*
11. **Given** a request at time t, **when** `process-deletions` runs before t + 7 days, **then** nothing of the account is purged (tested at t + 7 days - 1 minute); the confirmation screen shows both dates, "You can change your mind until <t + 7 days>" and "fully deleted by <t + 30 days>" (CONSENT.md C9). *(contract: same file; UI-mobile and UI-web: same e2e files)*
12. **Given** a request less than 7 days old, **when** the user signs in again in the app or on the web, **then** the account sees only one screen, "Your account is being deleted on <date>. Keep my account?" (the date is supplied by the server), and no group data. Choosing "Keep my account" cancels the request; the person then gives consent again on the consent screens as new records (`consent_records` stays append-only) before seeing the family. From day 8 there is no cancel: sign-in shows no "Keep my account" choice and the deletion goes ahead (S4-Q5, team lead and compliance, 20 Dec 2026). *(contract: same file; UI-web: same e2e file; UI-mobile: same e2e file)*

## Edge cases
- Empty: user with no reports: account and person deleted.
- Error: a storage delete fails: the job retries; the request is not marked complete until every object is gone.
- Offline: the request needs a connection; the app says so.
- Permissions: users can only request deletion of their own account.
- Older user (Calm Mode): in settings; plain words; one explicit confirm (one of the few confirm steps allowed by NAVIGATION.md).
- Doctor: not applicable.

## Out of scope
- Undoing a deletion after it completes. What is kept of the consent records and the request record after deletion (OPEN for the owner and counsel, DATA_INVENTORY.md section 4 and section 6 item 3); until decided, the build keeps only what AC9 lists. Deleting a managed profile for any reason other than a consent withdrawal (Q8; withdrawal is STORY-101). Whether Trash applies to account deletion (threat model: OPEN with compliance; this story skips Trash).
