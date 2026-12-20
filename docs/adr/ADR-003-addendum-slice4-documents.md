# ADR-003 addendum: slice 4 document schema (`documents`, `document_pages`, `lab_values`)

Status: **Proposed** (draft by backend-engineer, 20 Dec 2026; the team lead accepts) · Amends ADR-003, uses ADR-004 · Stories: STORY-057 AC1-4, STORY-058
(cells 1-11, 14-16 on the new tables), STORY-059 (upload cells 1-8, 18, 20), STORY-070 AC1, STORY-092 AC3 · Migration:
`20261220185000_slice4_documents.sql` (PR S4-3; renamed from `20261220170000` on 20 Dec 2026 because S4-1's `20261220180000` was deployed first and Supabase refuses a migration older than the last applied one) · Decision S4-Q1 = A: tables and RLS now, the upload functions in S4-7 later, no upload screen.

## Context
ADR-003 listed the columns of `documents`, `document_pages` and `lab_values`; ADR-004 fixed the upload flow, which adds a `status` and needs a creation time.
This addendum fixes the exact tables, how rows are identified and referenced, what the activity log holds about them, and which columns can hold health
data. `medicines`, `insurance_policies` and `emergency_cards` are not in this PR (S4-Q1 = A).

## Decision

### Tables and ids
All ids are random UUIDs (`gen_random_uuid()`); nothing is derived from content.

`documents` (one row per stored file). `id`, `profile_id` (not null, `on delete restrict`), `uploaded_by` (references `accounts`, `on delete set null`),
`doc_type` (default `other`; the nine values of REQ-005), `doc_date`, `lab_or_hospital`, `doctor`, `labels text[]` (at most 20, 500 characters in all),
`sha256` and `source_sha256` (64 hex characters, not null), `mime_type` (PDF, JPEG, PNG, WebP; ADR-004 2.3), `size_bytes` (> 0), `page_count`,
`removed_page_count` (default 0), `storage_provider` (`r2` default, `b2`), `object_key` (random UUID, **unique**), `status` (`uploading` default, `ready`;
ADR-004 2.5 and 2.6), `encryption_version smallint not null default 0` with the check `= 0` (STORY-057 AC4; v1.1 widens the check), `is_handwritten`,
`created_at`, `deleted_at`, `deleted_by`, `replaced_by` (self reference, `on delete set null`). New against ADR-003: `mime_type`, `status`, `created_at`.
Indexes: `(profile_id, doc_date desc)` (timeline, and the restrict check), `(profile_id, sha256)` and `(profile_id, source_sha256)` (duplicate check,
ADR-004 2.4), partial `(created_at) where status = 'uploading'` (the nightly expiry), and partial indexes on the three set-null keys. The unique
`object_key` index serves the lookup from a file to its row and stops one row from pointing at another row's file.

`document_pages`. Primary key `(document_id, page_no)`, `document_id` references `documents` `on delete cascade`, `text` (at most 200,000
characters), `text_source` (`text_layer`, `ocr`), `ocr_confidence real` in 0..1. No search index yet: the full-text index is built by the search PR
(REQ-012), because a GIN index over the page text is the one index here that costs real space against the 0.5 GB limit.

`lab_values`. `id`, `document_id` (nullable, `on delete set null`: a purged document keeps its values, labelled "source deleted", REQ-032), `profile_id`
(not null, `on delete restrict`), `page_no`, `bbox real[4]` (x, y, width, height, each 0..1), `raw_text` (not null, at most 1000 characters),
`marker_code`, `value_original text` (text because a report prints `<0.5` or `Negative`), `unit_original`, `value_normalised numeric`, `unit_normalised`,
`ref_range_text`, `ref_low`, `ref_high`, `flag` (free text of at most 20 characters; the set of values waits for STORY-012 question 11), `confidence real`
in 0..1, `origin` (`parser`, `gemini_nano`, `manual`), `verification_status` (`auto_accepted`, `pending` default, `confirmed`, `rejected`), `verified_by`
(references `accounts`, `on delete set null`), `verified_at`, `taken_on`, `source_deleted` (default false), `source_summary jsonb`. Indexes:
`(profile_id, marker_code, taken_on desc)` (trends), partial on `pending`, partial on `document_id` and `verified_by`.
FHIR: a `lab_values` row maps to an Observation (`marker_code` = code, normalised value and unit = valueQuantity, `ref_low`/`ref_high` = referenceRange,
`flag` = interpretation, `taken_on` = effectiveDateTime, `verification_status` = status); a `documents` row maps to a DocumentReference
(`doc_type` = type, `doc_date` = date, `sha256` = content.attachment.hash, `size_bytes` = size, `mime_type` = contentType).

### Why `restrict` on `profile_id`
A cascade would let a deleted profile or family leave its files in R2 or B2 with no row pointing at them: health documents nobody can find or delete.
With `restrict` the delete fails loudly, so every flow that removes a profile (S4-5 leave, S4-10 account deletion) must purge files and rows first.
Slice 3's profile deletions are not affected: a child waiting for approval (decline) and a founder who never passed the age gate (under-18 refusal) cannot
have documents, because the insert policy refuses them. A handed-over profile that is detached keeps its documents.

### Who reads and who writes (the role matrix in `docs/PRD.md`)
- **Read.** `profile_id in (select id from profiles)`: whatever the `profiles` SELECT policy shows the caller, so one rule serves both and a hidden
  profile (consent withdrawn, child waiting) hides its documents and values too (STORY-058 cells 14-16). The planner runs the subquery once per query.
  `document_pages` is readable when its document is (`exists` on `documents`).
- **Write (INSERT only in this PR).** `app.can_write_profile(profile)` (SECURITY DEFINER, empty `search_path`): the profile is in the caller's family and
  the caller is owner or caregiver (any profile) or member (own profile), never viewer; **and the person has live consent**: a profile with a login needs its
  account's two records live; a managed adult needs a live `managed_adult` record; a child needs a live `parental` record **and** the owner's approval
  (STORY-092 AC3). This is stricter than reading, on purpose: the owner and the creator can still see a profile whose consent was withdrawn (to fix or
  remove it), but may not add health data to it. Answers false for an unknown or foreign profile (never an error), so it cannot probe other families.
  Pages use `app.can_write_document`; a value that names a document must name one of its own profile (`app.document_is_of_profile`).
- A client inserts only `status = 'uploading'`, no `deleted_*`, no `replaced_by`, values only `pending` or `auto_accepted` with no verifier and
  `source_deleted = false`. The server sets `uploaded_by` (the caller, whatever the client sent; STORY-057 AC2) and `created_at` (so a client cannot back-date a
  row past the 24-hour expiry). With no signed-in caller (service role, a migration) both are kept as given.
- **Not in this PR, deliberately.** Clients get no UPDATE and no DELETE on the three tables (UPDATE is what refuses a move of `profile_id` or a change of
  `uploaded_by`, STORY-057 AC3 and STORY-059 cell 20). Edit cells 9-17, confirm and trash (STORY-060), and S4-8 add UPDATE policies with **column-list grants**
  and the matching `edit`, `confirm`, `delete` log entries in the same change; granting UPDATE without the log entry would make unlogged edits possible.
  `service_role` has SELECT, INSERT, UPDATE (the leave and handover flows move documents; `complete-upload` sets `ready`) and no DELETE or TRUNCATE: the purge
  is a SECURITY DEFINER function (S4-8, S4-10) that runs as the table owner. Anon has no privilege at all. All new helper and trigger functions are in schema
  `app`, with EXECUTE revoked from `public` and `anon`; trigger functions are executable by nobody.

### Activity log references (STORY-070 AC1)
An AFTER INSERT trigger on `documents` (SECURITY DEFINER) writes one `upload` entry in the same transaction: `group_id` (from the profile), `actor_account_id`
(the uploader), `profile_id`, `document_id`, `at`. Ids and the action word only; no column of `activity_log` can hold text. `profile_id` and `document_id` are
not foreign keys, so an entry outlives a purged document or a deleted profile. Later entries use the same columns: `view` (S4-7, a signed download),
`edit`, `confirm`, `delete`, `restore`, `purge` (S4-8; `purge` has a null actor). A `documents` row that `expire-uploads` removes leaves its `upload` entry (a
log of attempts); S4-7 decides whether the function also removes that entry.
**Delete-path ordering, as in slice 3:** `uploaded_by`, `deleted_by`, `verified_by` and the log's actor are `on delete set null`, so deleting an account first
leaves rows and entries with a blank actor and live document ids. A path that must leave no trace deletes the entries that name the account or the profile
first, then the documents (files before rows), then the profile, then the account. S4-5 and S4-10 follow this order; slice 3's paths need no change.

### Fields that can hold health data (never in a log, an error message, an activity entry, a metric, a crash report or a PR)
- `documents`: `doc_type`, `doc_date`, `lab_or_hospital`, `doctor`, `labels`, `is_handwritten`, `page_count`, `removed_page_count` (what kind of care, when,
  where, from whom), **`sha256` and `source_sha256`** (a hash identifies a file: anyone who holds the same report can confirm it is here), `size_bytes`.
  `object_key` and `storage_provider` are random and not personal, but the key is the capability to a file, so it is not logged either.
- `document_pages`: `text` (the full text of the report) and `ocr_confidence`.
- `lab_values`: every column except `id`, `document_id`, `profile_id`, `origin`, `verification_status`, `verified_by`, `verified_at`, `source_deleted`
  (the value, unit, marker, range, flag, row text, position, date and `source_summary`).
- Not health data, so they may appear in the activity log and in counters: `id`, `profile_id`, `document_id`, `uploaded_by`, `status`, `storage_provider`,
  `encryption_version`, `created_at`, the action word.
**Errors.** Postgres leaves the "Failing row contains (...)" detail out of a check or not-null error when the caller is subject to RLS on the table, so a client's
error carries the constraint name only. A role that bypasses RLS, `service_role` included, gets the whole row in that detail and the server log records it. Rules for S4-7 and S4-8:
inserts stay on the caller's JWT (never the service role), and every service-role update (`complete-upload` setting `ready`, the leave and handover moves) is validated before
it can reach a check constraint. No function here puts a row, a value or a hash into a message; the fixed codes are `42501`, `23514`, `23503`, `23505` and `rate_limited`.

## Consequences
- The upload functions in S4-7 insert through the caller's JWT, so a refused insert (`42501`) is the whole authorisation answer; the function maps it to the
  same 404/403 policy as the other functions and returns a code only.
- `documents` has two hash indexes beside the timeline index; at 5,000 rows they are well under 1 MB. The page text (about 60 MB for the family, ADR-003) is the
  only table that matters for the 0.5 GB limit.
- Deleting profiles that have documents needs a purge step first (S4-5, S4-10).

## Security review of PR #15 (docs/security/reviews/slice-4-s4-3.md): decisions
- **M3.** Pages are inserted only into a document that is still `uploading`, by someone `can_write_profile` allows (the owner may add pages to a caregiver's upload: the role
  matrix, and the protected STORY-059 test). Nothing can be added to a `ready` document. Values are inserted only into an `uploading` document of the value's own profile
  (`app.is_open_upload`); `auto_accepted` only with origin `parser`; a Gemini Nano value is `pending`; **manual values are refused until STORY-060** (the smaller choice: no log
  trigger now). A client cannot insert `confirmed` or `rejected`.
- **M4.** `lab_values.source_summary` is at most 8,192 bytes of text; `page_no` is 1 to 1000 on both tables (THREAT_MODEL 6.8 has no page limit yet; a longer document is several
  documents). Per-account hourly limits, through `rate_limit_hit` in BEFORE INSERT triggers for signed-in callers: 50 documents, 2,000 pages, 5,000 values (team lead, 20 Dec 2026).
  Over the limit the insert raises P0001 `rate_limited`, no row data. A refused statement rolls its own count back, so only inserts that go through are counted.
- **L13.** For a signed-in caller the insert trigger sets `object_key` to a fresh random UUID; what the client sent is discarded (S4-7 reads the key back from the insert's answer).
  **`storage_provider` stays client-supplied**, because S4-7 routing inserts `b2` as the caller. Condition: `complete-upload` must check that the object exists in the provider
  recorded on the row, and that its size, hash and type match the row, before it sets `ready`; and `sign-download` signs for the recorded provider only (STORY-099 AC3).
- **L14.** `app.document_is_of_profile` answers only for profiles of the caller's family.
- **For S4-7.** `sha256`, `source_sha256`, `size_bytes` and `mime_type` are what the client claims. An `upload` entry is written when the `uploading` row is inserted, before any file
  exists; whether `expire-uploads` removes it is decided in S4-7.
- The qa-lead's acceptance files may seed more columns than listed here; every column other than `profile_id`, `sha256`, `source_sha256`, `mime_type` and
  `size_bytes` is nullable or defaulted on `documents`, and every column other than `profile_id` and `raw_text` on `lab_values`.

## Alternatives considered
- `on delete cascade` from `profiles`: rejected, it orphans stored files (above).
- A denormalised `group_id` on all three tables: rejected; the profile subquery is one hashed lookup at 15 people, and a copied group id can disagree with the profile's.
- `sha256` as `bytea`: rejected for hex text, which PostgREST and the Edge Functions pass without conversion.
- Granting UPDATE now with a trigger that guards `profile_id` and `uploaded_by`: rejected; no UPDATE until its policy and log entry exist.
