# Security review: PR #15, slice 4 S4-3 (documents, document_pages, lab_values)

Reviewer: security-engineer · 20 Dec 2026.

Reviewed branch `feat/s4-3-documents-schema`: migration `20261220170000_slice4_documents.sql` and `docs/adr/ADR-003-addendum-slice4-documents.md`.

## Verdict

**APPROVED after the re-check of `0337446` (section at the end): M3, M4, L13 and L14 are fixed.**

First review, against the branch before `0337446`: no High or Critical. Two Medium findings (M3, M4) should be fixed in this PR. Once the migration is deployed, any signed-in
member can insert through the REST API directly, before any upload screen exists. If they are not fixed here, they must be fixed before S4-7.

## How it was checked

All 11 migrations were applied to a throwaway **PostgreSQL 16** database: the Supabase roles and default privileges, a stub `auth` schema
and synthetic ids. The probes below ran there, as `authenticated` with a JWT `sub`. Not run here: the Supabase stack and the protected
acceptance files (CI covers them).

## The points asked about

| Point | Result |
| --- | --- |
| Writes are INSERT only, through `app.can_write_profile` | Yes. The rules hold: owner or caregiver for any profile, member for the own profile, never a viewer. The family must be the caller's (consent and age gate) and the subject's consent must be live. Probed: a viewer was refused and a cross-family insert was refused (both RLS `42501`). The function answers false, never an error, for a profile in another family. |
| Reads follow the profiles policy | Yes. `profile_id in (select id from profiles)` runs under the caller's RLS on `profiles`; `document_pages` goes through `documents`. |
| No client UPDATE or DELETE | Yes. `authenticated` has SELECT and INSERT only, on all three tables. |
| Anon nothing; nobody DELETE or TRUNCATE | Yes. Anon has no privilege. `service_role` has SELECT, INSERT and UPDATE; nobody has DELETE, TRUNCATE, REFERENCES or TRIGGER. |
| Triggers stamp `uploaded_by` and write an ids-only `upload` entry | Yes. A member sent another account as `uploaded_by` and the row was stored with the member's own id; one `upload` entry was written (group, actor, profile, document). The trigger function is definer, with an empty `search_path`, and nobody can execute it. |
| Health-data fields never logged | The listed fields are right. The ADR sentence about errors needs correcting; see "Logging" below. |

## Findings

### M3 (Medium): unlogged changes to existing records, and values that skip review

`20261220170000_slice4_documents.sql:244-262`. The ADR withholds UPDATE because it "would make unlogged edits possible". But INSERT on
`document_pages` and `lab_values` has the same effect:
- **Pages.** Any writer for a profile can add pages to **any** document of that profile, including a `ready` document someone else uploaded.
  Probed: a caregiver added page 99 with made-up text to a member's ready document. No activity entry was written.
- **Values.** Any writer can insert a `lab_values` row with `origin = 'manual'`, `verification_status = 'auto_accepted'` and no document.
  Probed: a caregiver inserted a synthetic cholesterol value for a member. No entry was written. Per ADR-003, `auto_accepted` values go
  straight to the charts (REQ-008), so a made-up value reaches the trends with no review and no trace. This undermines the activity log's
  purpose (THREAT_MODEL S8, D8, A11).

Fix: tie client inserts to the caller's own upload in progress.
- `document_pages_insert_writer`: add
  `exists (select 1 from public.documents d where d.id = document_id and d.status = 'uploading' and d.uploaded_by = (select auth.uid()))`.
- `lab_values_insert_writer`:
  - Allow `auto_accepted` only with `origin = 'parser'` and a `document_id` of a document that is `uploading` and was uploaded by the
    caller.
  - Allow `manual` (or a null `document_id`) only as `pending`.
  - Either write an ids-only `edit` entry for a manual value through an AFTER INSERT trigger, or leave manual values to STORY-060 with their
    log entry.
- qa-lead: add the two probes above as negative cells.

### M4 (Medium): a single session can fill the free-tier database

S9 in the threat model relies on "size caps on text columns", but some columns have no cap:
- `lab_values.source_summary jsonb` has no size limit (a 5 MB value was accepted);
- `document_pages.page_no` has no upper bound;
- nothing limits the number of rows of any of the three tables per caller.

A buggy client or a stolen member session can therefore fill the 0.5 GB database through the REST API, which makes the free project
read-only for the whole family.

Fix:
- `check (octet_length(source_summary::text) <= 8192)`.
- `check (page_no <= 1000)`; use the page limit of THREAT_MODEL 6.8 once it has a number.
- A BEFORE INSERT trigger on each table that calls the existing `public.rate_limit_hit(sha256('doc_write:' || auth.uid()), <n>, 3600)` for
  signed-in callers and raises `rate_limited`. Proposal: 50 documents, 2,000 pages and 5,000 values an hour per account. The team lead
  confirms the numbers, and I will record them as F13.

### L13 (Low): the client chooses `object_key`

`object_key` (and `id`) can be chosen by the client; a member's insert with a chosen key was accepted. The key is the capability to a file in
R2 or B2. A client that knew a stored object's key with no live row (for example after a failed purge) could link a new row to it, and S4-7
would then sign a download for it.

Fix: in `app.documents_before_insert`, set `new.object_key := gen_random_uuid()` (and `new.storage_provider := 'r2'`) for signed-in
callers, as is already done for `uploaded_by`.

### L14 (Low): `app.document_is_of_profile` answers for any family

Clients can execute it, and it answers "is document X a document of profile Y" for any pair of ids; the owner of another family got `t`.
This is the same pattern as L8 and L11. Fix: add `and d.profile_id in (select p.id from public.profiles p where p.group_id = (select
app.my_group_id()))`, or check inside `can_write_profile`'s family scope.

## Logging: the ADR's error sentence needs a correction

Postgres omits the "Failing row contains (...)" detail of a check or not-null failure when the caller is subject to RLS on the table.
Probed: a failing client insert logged only the constraint name. So, as the ADR intends, a client's error carries no health data.

A role that **bypasses** RLS, `service_role` included, gets the full row in that detail, and the server log records it. Seen on the scratch
database with a slice 3 table.

Rules for S4-7 and S4-8:
- inserts stay on the caller's JWT, as the ADR says;
- every service-role `update` (`complete-upload` setting `ready`, the leave and handover moves) is validated before it reaches a check
  constraint.

Replace the sentence "Errors from these tables are SQLSTATE codes and fixed words" with that rule.

## Notes for S4-7 and later

- `sha256`, `source_sha256`, `size_bytes` and `mime_type` are what the client claims. `complete-upload` must check them against the stored
  object before it sets `ready` (ADR-004 2.5).
- An `upload` entry is written when the `uploading` row is inserted, before any file exists. The ADR already leaves the expired-attempt
  entries to S4-7.
- Rows in the trash (`deleted_at` set) are readable by everyone who can read the profile. The trash stories decide whether that is right.
- The `on delete restrict` on `profile_id` interacts with slice 3: the under-18 refusal deletes a profile, but a profile behind a closed
  gate can't have documents, so it is unaffected. The handover detach keeps documents. This is as the ADR says.

## Re-check of `0337446` (20 Dec 2026): APPROVED

All 11 migrations at `0337446` were applied to a fresh scratch **PostgreSQL 16** database (synthetic ids). Probed as `authenticated`.

| Finding | Result |
| --- | --- |
| M3 | Pages and values are accepted only into an `uploading` document of a profile the caller may write for: a caregiver adding a page to a member's open upload is accepted, as the role matrix allows. Refused with 42501: a page into a `ready` document; a value into a `ready` document; a value with no document; a `manual` value; a `gemini_nano` value marked `auto_accepted`. A parser value marked `auto_accepted` on an open upload is accepted. |
| M4 | `page_no 1001` and an `8 KB+` `source_summary` both fail with 23514. 60 document inserts in one statement gave `rate_limited` (P0001). The refused statement left the counter as it was before (1, from the earlier insert), so refused calls do not count. Pages (2,000) and values (5,000) use the same trigger, `app.write_rate_limit`. |
| L13 | A client-chosen `object_key` is replaced by a random one. |
| L14 | `app.document_is_of_profile` answers `f` to another family's owner. |
| Definer functions | Still every `SECURITY DEFINER` function with an empty `search_path`. Clients can execute only `can_write_profile`, `is_open_upload` and `document_is_of_profile`, all family-scoped. Nobody can execute the two trigger functions. |
| ADR | The error sentence is corrected (service-role writes, validated before a check). |

The changed test files `STORY-057_documents_backend.test.sql` and `STORY-059_documents_backend.test.sql` are the backend engineer's own; none of
the six protected S4-3 files was edited.

Accepted, to be checked in the S4-7 review:
- **Client-supplied `storage_provider`.** Accepted on the condition written in the ADR addendum: `complete-upload` checks that the object
  exists in the recorded provider and that its size, hash and type match the row, and `sign-download` signs for the recorded provider only.
- **Who wrote which part of an open upload is not recorded (Low).** Any writer for the profile can add pages or values to an open upload,
  and those rows have no `inserted_by`, so the record does not show who added what. The window is the time an upload stays open (at most
  24 h, `expire-uploads`). For S4-7:
  - allow only the uploader, or the owner, to call `complete-upload`;
  - consider stamping the inserter on `document_pages` and `lab_values` when STORY-060 adds edits.
