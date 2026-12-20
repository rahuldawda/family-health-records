# ADR-003 addendum: slice 4 document trash life cycle and purge (PR S4-8)

Status: **Proposed** (draft by backend-engineer, 21 Dec 2026; the team lead accepts) · Amends ADR-003 and the slice 4 documents addendum · Stories: STORY-060 cells 9-16, 18, 20; STORY-061;
STORY-083 AC1-4; STORY-070 AC5; STORY-082 AC1-8 · Migration: `20261221100000_slice4_trash_purge.sql` · Contract: `docs/testing/s4/S4-8.md` · Security plan: `docs/security/reviews/slice-5-6-plan.md` P-M2.

## Decisions
- **Trash and restore are plain UPDATEs of `documents.deleted_at`** by the signed-in account (what the stories and the apps say). `authenticated` gets `UPDATE (deleted_at)` as a column grant and no other
  column. There is one permissive UPDATE policy, `documents_update_trash_restore`: the caller may write for the document's profile (`app.can_write_profile`, which also needs live consent, so a document of
  a profile whose consent was withdrawn cannot be trashed by a client; the deletion flows of S4-10 and STORY-101 purge those).
- **The transition rules are in one BEFORE UPDATE trigger, not in policies** (security plan P-M2: permissive policies combine with OR, so a later edit policy would otherwise open a second path to trash or restore).
  `app.documents_trash_guard`, for a signed-in caller only (with `auth.uid()` null, the service role or the table owner, the given values are kept so tests and repairs can date a trash):
  - *trash* (null to set): the document is `ready` (an `uploading` document is expired nightly, not trashed) and the caller may write for its profile; `deleted_at` becomes `now()` and `deleted_by` the caller,
    whatever the client sent (a back-dated value would force an early purge);
  - *restore* (set to null): owner any document; caregiver and member only a document they uploaded (an uploader whose account is gone is nobody's); viewer never; **and never once the document has been in the
    trash 30 days** (new rule, team lead, 21 Dec 2026: a due document may already have lost its file, and the list-then-delete job would otherwise race a restore). `deleted_by` is cleared;
  - a document already in the trash keeps its `deleted_at` and `deleted_by`.
  A refusal is SQLSTATE 42501 with the fixed words `not_allowed` or `restore_expired`; the statement fails and the row is unchanged.
- **Labels and log in the same statement.** An AFTER UPDATE trigger (SECURITY DEFINER, `app.documents_trash_effects`) sets `lab_values.source_deleted` to true for `confirmed` and `auto_accepted` values on trash and to false on
  restore, and writes one `delete` or `restore` entry (group, actor = `auth.uid()`, profile, document, ids only). A failing log write fails the UPDATE. Pending and rejected values are untouched while the document is
  trashed. Clients still cannot write `lab_values` (no UPDATE privilege): the trigger is the only way `source_deleted` changes.
- **The purge.** `public.list_documents_due_for_purge()` (deleted at least 30 days ago, oldest first, 200 at most), `public.purge_document(id)` and `public.trash_overdue_count()` (in the trash more than 31 days),
  all SECURITY DEFINER, empty `search_path`, `service_role` only. `purge_document` re-checks that the row is still due, then: deletes pending and rejected values; marks the remaining values `source_deleted = true`
  with `page_no` null (`document_id` goes null through its foreign key; raw text, marker, values, range, confidence and status are untouched); writes one `purge` entry with a null actor; deletes the row (its pages
  cascade); returns true. It returns false and changes nothing for a row that is not in the trash, not yet due, or already gone, so a second run changes nothing.
- **The job** (`purge-trash`, next commit): lists, deletes each object in the provider recorded on the row, and only then calls `purge_document`; a failed delete keeps the row and counts one failure; the answer is
  `{processed}` or 500 `{error: purge_incomplete, processed, failures, overdue}`, with counts only, never an id or a name. Object deletion is a presigned DELETE (ADR-004's one code path); a missing object counts as gone.
- **Hashes and keys** never appear in a URL or a log: the job reads the due list through the database function (a POST), and the presigned DELETE URL is used once and not logged.

## Not here
The Trash screen (STORY-081), Move to Trash on the document screen, hiding pending and rejected values of a trashed document from trends (STORY-084), medicines and insurance policies linked to a document
(STORY-083 AC6), edit and confirm (S5-A10, which must keep `deleted_at` out of its own column grant and policies; the guard above holds either way).

## Open for the team lead
Trashing a document of a profile whose consent was withdrawn is refused (above). The alternative, allowing it so a caregiver can clear a withdrawn profile's documents one by one, needs a different row policy; I recommend not.
