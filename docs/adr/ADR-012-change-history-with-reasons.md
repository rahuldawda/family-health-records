# ADR-012: Change history with reasons for readings and reports (OD-037)

Status: DRAFT, 23 Dec 2026. Author: backend-engineer. To be reviewed by security before anything is built; the team lead decides.
Source: OD-036 and OD-037 (owner, 23 Dec 2026, branch `docs/owner-dec23-corrections` @83c03315). The stories (branch `docs/stories-corrections`) were not pushed when this was written.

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
| `action` | `correct_reading`, `delete_reading`, `edit_report`, `delete_report`, `restore_report` |
| `before`, `after` | jsonb with fixed keys only. Reading: value and unit (printed and normalised), marker, status. Report: type, date, lab, doctor |
| `actor_account_id` | FK to `accounts` on delete set null |
| `reason` | text, see 5 |

No INSERT, UPDATE or DELETE for `anon`, `authenticated` or `service_role`; rows are written only by SECURITY DEFINER triggers. SELECT for `authenticated` with
`profile_id in (select id from public.profiles)`: who can see the profile can see its history (PRD matrix). Index: `(profile_id, at desc)` only.
Limit: this is append-only against clients and the service key, not against the database owner. A blanket "no update" trigger is not used: deleting an account sets `actor_account_id` to null.

### 2. One function per action; the triggers write the history
- `correct_reading(p_value_id, p_expected_version, p_value_original, p_unit_original, p_value_normalised, p_unit_normalised, p_marker_code, p_reason)`
- `delete_reading(p_value_id, p_expected_version, p_reason)`
- `delete_report(p_document_id, p_reason)`, and `edit_report(...)` with a reason for type, date, lab and doctor.

Each checks `app.can_write_profile` (matrix unchanged), locks the row, sets the reason for this transaction (`set_config('app.change_reason', …, true)`) and does the UPDATE.
The existing guards then run as today, and additionally **refuse with `reason_required` any change that needs a reason when none is set**; the AFTER triggers write the history row.
So the history and the change share one transaction, a failed history write fails the change, and a direct PATCH cannot get around it (a client has no way to set that setting: PostgREST exposes no `set_config`).

Rejected: a `reason` column on `lab_values` filled by the same PATCH. A stale reason already in the row would satisfy a check, and it mixes the record with its history.

Needs no reason: answering a value that is not in any chart yet (`pending` to `confirmed` or `rejected`, value unchanged). A **correction** made there is open with the owner; until answered,
ask for the reason (the stricter reading of "any change").

### 3. Two people at once
`lab_values` and `documents` get `version integer not null default 0`, raised by trigger on every client change. The functions take the version the screen showed and answer
`changed_meanwhile` (P0001) when it differs: nothing is written, the app reloads and asks again. A direct PATCH keeps today's behaviour (the transition rules).

### 4. Deleting
- **One reading: hidden, not removed.** The row becomes `rejected` (allowed from `pending`, `auto_accepted` and `confirmed`, through `delete_reading` only). Charts, counts and old apps already leave
  `rejected` out, so no read changes. The history entry tells a deletion apart from "wrong reading" at review. No undo is built unless a story asks for one.
- **A report: the existing trash, plus a reason**, through `delete_report`. Restore writes an entry. Recommended: restoring needs no reason, because it undoes a change (question for the owner).
- **Purge after 30 days:** the history stays while the profile exists, including entries about values the purge removes. This keeps what the owner asked to look up. It also means a value from a deleted report
  survives in its history: compliance must confirm, and the privacy text must say it (new text version).

### 5. The reason is health data
3 to 500 characters after trimming, no control or bidirectional characters (the list of the edit guard); else `invalid_reason`. Never in an error message, `activity_log`, a function log or a URL (POST body only).
Errors are fixed words: `reason_required`, `invalid_reason`, `changed_meanwhile`, `invalid_value`, `not_allowed`, `invalid_transition`, `rate_limited` (shared with edits, 600 an hour).
UNVERIFIED: that the hosted Postgres logs no statement parameters when a call fails; check the settings before release.

### 6. Account deletion, withdrawal, download
- Own account deleted, or a managed person purged: the profile is deleted, the history with it (cascade). Test with pgTAP through `purge_account`, `purge_profile`, `decline_child_profile` and the under-18 refusal.
- The person who made a change deletes their account: entries about **other** people stay, without the actor (and keep the reason, which is about the other person's record). Compliance to confirm.
- Consent withdrawn: hidden with the profile by the same SELECT rule, deleted at the purge (day 7 on). Undo brings it back.
- "Download my data" includes `change_history` (export source and readable page); without that the story is not done.
- OD-031 and STORY-088: `docs/compliance/DATA_INVENTORY.md` gets a row.

### 7. Old apps and order
- No released app corrects values (S5-A12 is not merged). UNVERIFIED: whether any family test build is installed; it could delete a report by PATCH and would be refused with a generic error.
  Recommended: require the reason from the first migration, no grace period, and release the apps with the reason screens together with it.
- Order: after S5-A12 (`098000`) and STORY-110 (`100100` to `100300`); the migration gets the next free number above main at build time. S5-A12's PATCH for a value change moves to `correct_reading` in the same release.
- OD-036: auto-accept is switched on only after this works on web and Android.
- Protected tests that correct or trash by PATCH will need amendment scripts (not counted yet).

Size: well under 1 KB a row; no concern for the 0.5 GB limit.

## Questions for the owner (nothing assumed)
1. Does restoring a deleted report need a reason? Recommended: no.
2. Does a correction in "Values to check", before the value is in any chart, need a reason (already open in OD-037)? Recommended: yes.
3. Already open: do readings of a deleted report stay in charts? The history design works either way.
