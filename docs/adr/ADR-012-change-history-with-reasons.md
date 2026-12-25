# ADR-012: Change history with reasons for readings and reports (OD-037)

Status: DRAFT, 23 Dec 2026; direction accepted by the team lead, not built. Compliance's points are from `docs/compliance-corrections` @a4c75256 (as relayed; not read by the author). Author: backend-engineer. To be reviewed by security before anything is built; the team lead decides.
Source: OD-036, OD-037 and OD-038 (owner, 23 Dec 2026, branch `docs/owner-dec23-corrections`). The screens: `docs/design/contracts/CORRECTIONS.md` (`docs/design-corrections` @44c5b150, draft).
The analyst's stories (`docs/stories-corrections`) decide the final criteria.

## Context (read in code, 23 Dec 2026)
- `lab_values` and `documents` are changed by direct client UPDATEs on granted columns; the rules are BEFORE UPDATE triggers (`20261222050000`, `20261221126000`).
  S5-A12 (not merged) sends one PATCH of one `lab_values` row per answer. Trash is a PATCH of `documents.deleted_at`.
- `activity_log` holds ids and an action word only, is read by the whole family and is purged after 12 months. It is not the place for values or reasons.
- `purge_document` deletes `pending` and `rejected` values and keeps the others with `source_deleted`. `rejected` values are already outside charts and counts.

## Decisions (recommended)

### 1. One append-only table, `public.change_history`
| Column | Notes |
| --- | --- |
| `id`, `at` | server values |
| `profile_id` | not null, FK to `profiles` **on delete cascade**: the history goes when the person goes |
| `document_id`, `lab_value_id` | no FK, so an entry outlives a purged report or value |
| `action` | `correct_reading`, `delete_reading`, `restore_reading`, `edit_report`, `delete_report`, `restore_report` |
| `before`, `after` | jsonb with fixed keys only. Reading: value and unit (printed and normalised), marker, status, flag. Report: type, date, lab, doctor |
| `actor_account_id` | FK to `accounts` on delete set null |
| `reason_code` | a fixed code, table CHECK per action (list below) |
| `reason` | free text, see 5. Optional with a fixed code, required with `other` |

No INSERT, UPDATE or DELETE for `anon`, `authenticated` or `service_role`; rows are written only by SECURITY DEFINER triggers. SELECT for `authenticated` with
`profile_id in (select id from public.profiles)`: everyone who can see the person can read the history (REQ-026), and it is kept as long as the person's records are. Index: `(profile_id, at desc)` only.
Limit: this is append-only against clients and the service key (one narrow exception below), not against the database owner. A blanket "no update" trigger is not used: deleting an account sets `actor_account_id` to null.
Grants are not enough on their own (security H2): all privileges are revoked first, TRUNCATE included, and one trigger on `change_history` allows only the actor becoming null, the erase function, and the delete that
cascades from the profile. The service role also loses UPDATE on the reason-protected columns of `lab_values` and `documents` (no function was found that needs it; checked again at build).

**Erase route (administrator only).** An entry can hold another person's result (a report uploaded for the wrong person). `public.erase_change_entry(p_entry_id, p_code)`, service role only, sets
`before`, `after`, `reason_code` and `reason` to null and sets `erased_at` and `erased_code`, a fixed code (proposed: `wrong_person`, `data_request`, `legal`; compliance chooses). Who, when, the action and the ids stay.
No screen in v1: a documented ops step (`docs/PROD_SETUP.md` or an ops runbook). The report or reading itself is removed by the normal actions, not by this. It also takes a report id (all entries of one wrong report in one call) and removes a hidden deleted reading of
those entries. The ops step says that copies stay in the nightly backups for up to 7 days.

### 2. One function per action; the triggers write the history
- `correct_reading(p_value_id, p_expected_version, p_value_original, p_unit_original, p_value_normalised, p_unit_normalised, p_marker_code, p_reason_code, p_reason)`
- `delete_reading(p_value_id, p_expected_version, p_reason_code, p_reason)`
- `restore_reading(p_value_id, p_expected_version)`, see 4
- `delete_report(p_document_id, p_reason_code, p_reason)`, and `edit_report(...)` with a reason for type, date, lab and doctor.

`correct_reading` takes `p_reason_code` too. There is no instant undo of a correction: the person corrects again, with a reason.

Each checks `app.can_write_profile` (matrix unchanged), locks the row, sets the reason for this transaction (`set_config('app.change_reason', …, true)`) and does the UPDATE.
The existing guards then run as today, and additionally **refuse with `reason_required` any change that needs a reason when none is set**; the AFTER triggers write the history row.
So the history and the change share one transaction, a failed history write fails the change, and a direct PATCH cannot get around it (a client has no way to set that setting: PostgREST exposes no `set_config`).

Rejected: a `reason` column on `lab_values` filled by the same PATCH. A stale reason already in the row would satisfy a check, and it mixes the record with its history.

**Codes** (from the design; the app shows the words from its catalogue). Correction: `read_wrong`, `typed_wrong`, `lab_corrected`, `other`. Value: `read_wrong`, `not_result`, `twice`, `other_person`, `other`.
Report: `twice`, `other_person`, `unclear`, `mistake`, `other`. Restore, only if ever required: codes to be set with that decision. "A reason is required" means a code, plus text when the code is `other`;
else `reason_required`. A code outside the action's list is `invalid_reason`.

**When a reason is required (OD-038), decided by the status the value has before the change:**
- `pending` ("Values to check"): a correction or rejection needs **no** reason. It is still written to the history with old and new value, with no code or text (given ones are kept). Fixed rule, no setting.
- `auto_accepted` or `confirmed` (in a chart): a correction or deletion **requires** one.
- Confirming a value unchanged, pending or auto-accepted, changes no value: no reason, no entry.
- Restoring a report: open with the owner; default no. One setting, `app.settings.reason_needed_on_restore boolean not null default false`, read by the apps through one function and enforced by the trigger.

**No way back to the no-reason path.** A value that has been in a chart (`auto_accepted` or `confirmed`) never becomes `pending` again. Today's guard already refuses clients every such transition; a further trigger refuses it for **every** role
(service role and definer functions included). Purge only deletes rows; re-reading a report adds rows and does not reset them (checked in the migrations on main and the S5-A12 branch). pgTAP, required with the
build: for each role, `auto_accepted`, `confirmed` and `rejected` to `pending` is refused by PATCH, by upsert on the same id and as the service role (the one exception is `restore_reading` of a value deleted while still `pending`, tested too); after each refusal a correction without a reason still
answers `reason_required`. A client can still *add* a new `pending` value to its own open upload; that is a new row, and the value already in the chart still needs a reason to change.

**One exception (STORY-117, 25 Dec 2026; approved by the team lead and security, 25 Dec 2026).** After a fault in accepting values by itself, the administrator can send values that are still
`auto_accepted` (no person has confirmed or changed them) back to `pending` with `recall_auto_accepted`, database owner only (not the server role), for a period. Each gets a `recall_reading` history entry. From then on the value
is a waiting one, so a person decides it with no reason. Every other way back stays refused.

A `rejected` value can become `pending` only through `restore_reading`, and only when its history entry says it was `pending` when deleted, so it was never in a chart. The further trigger checks that entry.

**A value whose report is in Trash or purged** (`source_deleted`): a value in a chart can still be corrected, deleted and restored. Today's guard refuses this, so it changes for the functions only; a direct
PATCH stays refused. A `pending` value is still tied to its report and goes with it at the purge, as today.

**The printed flag** (clinical ruling, 23 Dec 2026). When a person changes the number, `flag` is cleared; unit only, test only and a confirmation keep it; ranges are never touched. Built for today's PATCH in
`20261222097000` (branch `fix/flag-cleared-on-correction`); `correct_reading` goes through the same trigger. `before` keeps the old flag.

**Binding the reason to one change (security H1).** A plain setting lasts for the whole transaction, so one request could reuse it for a second row. So the setting holds table, row id and action together with the
reason; the guard compares all three with the row it is changing; the function clears it right after its UPDATE; an empty string counts as no reason. `graphql_public` leaves `config.toml`, and pg_graphql is checked
off on the hosted project (ops step). The rule rests on the guard, not on grants: in v1 signed-in users keep their UPDATE grant (team lead, 23 Dec 2026). Taking it away moves every write of both apps to functions
and breaks 470 existing assertions in 17 test files (qa-lead, measured); it stays a later hardening. The tests prove that a reason given for one row is refused for a second row in the same transaction.

**Reports too.** The reason rule covers `documents` (type, date, lab, doctor, Trash): a changed date moves the report's points. The first check of a new report's details needs none: proposed
`documents.details_checked_at`, set by that first check, after which a change needs a reason.

**Refusals.** "Does not exist" and "not yours" both answer `not_allowed`, and permission is checked before the version. `version` also rises when the system changes something the screen shows.

### 3. Two people at once
`lab_values` and `documents` get `version integer not null default 0`, raised by trigger on every client change. The functions take the version the screen showed and answer
`changed_meanwhile` (P0001) when it differs: nothing is written, the app reloads and asks again. A direct PATCH keeps today's transition rules, plus the reason rule of 2.

### 4. Deleting
- **One reading: hidden, not removed.** The row becomes `rejected` (allowed from `pending`, `auto_accepted` and `confirmed`, through `delete_reading` only; a reason for the last two). Charts, counts and old apps already leave
  `rejected` out, so no read changes. The history entry tells a deletion apart from "wrong reading" at review. 
- **Restoring a reading:** `restore_reading` puts the value back within 30 days. Status, value, unit and marker come from the latest `delete_reading` entry, never from the client; `source_deleted` follows the report's
  present state. After 30 days, or with no usable entry (erased, or rejected before this migration): `restore_expired`.
  **Who** (PRD matrix, the same rule as restoring a report): the Owner anything; a Caregiver or Member only a value whose report they added, and a Member only on their own profile; a Viewer nothing. Deleting
  does not give restoring, and Undo is only a restore, so someone who may delete but not restore is answered `not_allowed` and the app draws no Undo. It shares `reason_needed_on_restore` with reports.
- **Who added the report, after it is purged.** While the report exists: `documents.uploaded_by`. `purge_document` copies it to a new column `lab_values.report_added_by` (an account id and nothing else, FK to
  `accounts` on delete set null) on every row it keeps. Only that function writes it: a trigger forces it null on a client's insert, and clients get no update grant. Unknown (account deleted, or a report purged
  before this migration): only the Owner may restore.
- pgTAP, allowed and refused, per role, with the report present and purged: restore by the Owner; a Caregiver and a Member on a value from their own report and from someone else's (a Caregiver deletes such a
  value and is then refused the restore); a Member on another person's profile; a Viewer; an unknown adder.
- **A report: the existing trash, plus a reason**, through `delete_report`. Restore writes an entry. By default restoring needs no reason (setting above).
- **Readings of a deleted report stay in the charts**, labelled "source deleted" (OD-038, REQ-032 unchanged).
- **A change to `purge_document`:** it deletes `rejected` rows today. It must keep a value that was in a chart and was deleted less than 30 days ago (as `source_deleted`), or the restore promised for it fails.
- **That value then has its own purge.** The daily purge job also calls a service-role function that removes deleted (`rejected`) rows once 30 days have passed since their `delete_reading` entry
  (the history entries stay). It does the same for a deleted reading of a report that still exists (security H3): after 30 days it can't be restored, so it is not kept hidden. pgTAP for both orders: value deleted first and the report purged inside the value's 30
  days (kept, restorable, then removed by the value purge); report purged first and the value deleted afterwards (same end). A value whose 30 days ended before the report's purge goes with the report.
- **Purge after 30 days:** the history stays while the profile exists, including entries about values the purge removes (compliance confirmed; the privacy text will say so).
- **Accepted values of a report that is trashed and then purged get no entry of their own.** The triggers set `source_deleted` and clear the page: that is the system, not a person's change. The person's act is
  the one `delete_report` entry with its reason (and `restore_report` if undone); the purge writes its `activity_log` line as today.

### 5. The reason is health data
3 to 200 characters after trimming (the figure of the stories and the design), no control or bidirectional characters (the list of the edit guard); else `invalid_reason`. Never in an error message, `activity_log`, a function log or a URL (POST body only).
Errors are fixed words: `reason_required`, `invalid_reason`, `changed_meanwhile`, `invalid_value`, `not_allowed`, `invalid_transition`, `rate_limited` (shared with edits, 600 an hour).
**What the database log can hold** (PostgreSQL 17 documentation, source `doc/src/sgml/config.sgml`, branch `REL_17_STABLE`, read 23 Dec 2026 at
https://raw.githubusercontent.com/postgres/postgres/REL_17_STABLE/doc/src/sgml/config.sgml; rendered page https://www.postgresql.org/docs/17/runtime-config-logging.html, not reachable from here):
- `log_min_error_statement` (default `ERROR`) logs the SQL **statement text** of a failing call.
- `log_parameter_max_length_on_error` (default `0`) "disables including bind parameters in error messages".
- `log_parameter_max_length` (default `-1`) lets bind parameters be logged **in full** with non-error statement logging (`log_statement`, `log_min_duration_statement`).

So with the defaults a failing call logs no reason, **provided** the reason travels as a bind parameter (that PostgREST calls a function this way is an assumption to test on the local stack) and no error
text quotes it. The build must therefore check the reason and every value in the function before a table constraint can fail (a constraint error's detail quotes the row), and test the local log for a
marker string after each refusal. A slow or logged statement would still record parameters: UNVERIFIED what the hosted project sets for `log_statement`, `log_min_duration_statement`,
`log_parameter_max_length` and any audit extension. Check them on the hosted project before release (ops step).

### 6. Account deletion, withdrawal, download
- Compliance confirmed: the history goes with the profile or account, is in "Download my data", never in the activity list or logs, and is **not** on the 12-month clock.
- Own account deleted, or a managed person purged: the profile is deleted, the history with it (cascade). Test with pgTAP through `purge_account`, `purge_profile`, `decline_child_profile` and the under-18 refusal.
- The person who made a change deletes their account: entries about **other** people stay, without the actor (and keep the reason, which is about the other person's record). 
- Consent withdrawn: hidden with the profile by the same SELECT rule, deleted at the purge (day 7 on). Undo brings it back.
- "Download my data" includes `change_history` (export source and readable page); without that the story is not done.
- OD-031 and STORY-088: `docs/compliance/DATA_INVENTORY.md` gets a row.

### 7. Old apps and order
- No released app corrects values (S5-A12 is not merged). UNVERIFIED: whether any family test build is installed; it could delete a report by PATCH and would be refused with a generic error.
  Recommended: require the reason from the first migration, no grace period, and release the apps with the reason screens together with it.
- Order: after S5-A12 (`098000`) and STORY-110 (`100100` to `100300`); the migration gets the next free number above main at build time. S5-A12's PATCH for a changed value that was already in a chart moves to `correct_reading` in the same release; the PATCH of a `pending` value ("Values to check") stays, and the trigger still writes its history.
- OD-036: auto-accept is switched on only after this works on web and Android.
- Protected tests that correct or trash by PATCH will need amendment scripts (not counted yet).

Size: well under 1 KB a row; no concern for the 0.5 GB limit.

## Words the apps must show (security)
The reason field and the delete-account page say that the family reads the reasons and that they stay, without the name of a person who has left.

## Room kept for later (waiting for the owner, not built)
- Deleting all values of one report with one reason: a function writing one `delete_reading` entry per value; no new column.
- Correcting a report's date: `edit_report` and its action already cover it; its codes come with the story.

## Open
- Owner: does restoring a deleted report or value need a reason? Built as no; one setting changes it. If it becomes yes, the design's "Undo never asks" needs its own server path.
