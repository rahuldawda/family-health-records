# S5-A10 plan-stage security requirements: edit and confirm, in the database

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-A10 (STORY-059 cells 9-17, 19, 21; STORY-060 #1-8, 17, 19, 21;
STORY-070 AC4; STORY-014 AC6; STORY-008 AC5; STORY-015 AC1). Builds on the slice 5-6 plan review (P-M1, P-M2, row S5-A10, and the S4-8 follow-up
"Conditions for S5-A10"), `docs/security/S5-A6-plan.md` R1.5 and R2, TL-1 and TL-4, and these migrations on `main` at `5a9b303`:
`20261220185000_slice4_documents.sql`, `20261221126000_slice4_trash_purge.sql`, `20261221150000_slice4_purge_claim.sql`,
`20261222020100_slice5_upload_labels_duplicates.sql`.

Every MUST is testable and blocks the merge. Risk: **Highest** in slice 5. These are the write paths of the review queue: a hole here lets a member
rewrite another person's values, or put unchecked numbers on a chart as "confirmed".

## 0. Facts relied on
| Fact | Source | Status |
| --- | --- | --- |
| Clients have `select, insert` on the three tables and `update (deleted_at)` on `documents`. The one UPDATE policy, `documents_update_trash_restore`, is `using/with check (app.can_write_profile(profile_id))` | the migrations above | read |
| `app.documents_trash_guard` (BEFORE UPDATE) does nothing when `deleted_at` and `deleted_by` are unchanged, or when there is no signed-in caller. Statuses are `uploading`, `ready` and `purging` | `20261221150000` | read |
| Column grants belong to the role, and permissive policies combine with OR, so a new UPDATE grant is usable through **any** UPDATE policy | P-M2 | as reviewed |
| BEFORE triggers on one table fire in name order (`aa_*` before `zz_*`, whatever order they were created in) | a probe in a rolled-back transaction on the local PostgreSQL 17.12 | checked 21 Dec 2026 |
| The regex `[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]` catches U+202E and a newline, and passes "Normal Lab, Pune" | same probe | checked 21 Dec 2026 |
| `activity_log` has `group_id, actor_account_id, action, profile_id, document_id` (no value id), and `edit` and `confirm` are allowed words | `20261220100000` and later rewrites of the check | read |
| The PostgreSQL manual (postgresql.org) | not reachable from this session | **UNVERIFIED**; the probes stand in for it on this stack |

## 1. Assets and trust boundaries
Assets: document metadata (type, date, lab, doctor: health data); every `lab_values` value column; `verification_status`, which decides what is
charted; the `edit` and `confirm` log entries (accountability, kept 12 months).
Boundaries: client and PostgREST PATCH (the caller's JWT, RLS); the BEFORE UPDATE guards (the only place where transition rules live); the definer
AFTER triggers (log and effects); S4-8's trash and restore path on the same row.

## 2. Migration shape (MUST)
1. **Number:** `20261222050000` or later, above `main`'s newest when it merges (TL-8). Forward-only. S5-A10 branches after S4-8 (merged) and needs no
   other open migration. If S5-B6 has not merged first, S5-A10 still uses its own range. The guard only asks for "above `main`'s newest".
2. **Grants, exactly these columns:**
   - `grant update (doc_type, doc_date, lab_or_hospital, doctor) on public.documents to authenticated;`
   - `grant update (<value columns>, verification_status) on public.lab_values to authenticated;`. The value columns are exactly the ones the VR-3
     "No, change it" screen edits. The qa-lead's acceptance plan (`docs/testing/s5/S5-A10.md`, item 1) lists `value_original`, `unit_original`,
     `value_normalised`, `unit_normalised` and `marker_code`, and security accepts that list. `taken_on` stays read-only and follows `doc_date` by a
     trigger, if the team lead accepts the plan's D3. That trigger runs in the same statement as the date edit and writes no entry beyond the one `edit`;
   - **never granted:** `id`, `profile_id`, `document_id`, `uploaded_by`, `status`, `deleted_by`, `replaced_by`, `object_key`, `storage_provider`,
     `sha256`, `source_sha256`, `size_bytes`, `mime_type`, `page_count`, `removed_page_count`, `encryption_version`, `created_at`, `is_handwritten`,
     `labels` (decision D1); on `lab_values`: `page_no`, `bbox`, `raw_text` (it keeps what was read, STORY-014 AC2), `origin`, `confidence`,
     `verified_by`, `verified_at`, `source_deleted`, `source_summary`.
3. **Policies:** add `lab_values_update_writer` for update to authenticated, `using (app.can_write_profile(profile_id)) with check
   (app.can_write_profile(profile_id))`. On `documents`, **add no second UPDATE policy.** The S4-8 policy already has the matrix expression for every
   column. If you rename it for clarity, drop it and create it with the identical expression in the same migration. pgTAP lists the policies.
4. **`app.documents_edit_guard`**, BEFORE UPDATE on `documents`, `security definer` (it uses the rate-limit counter), `set search_path = ''`, EXECUTE
   revoked from `public`, `anon` and `authenticated`. For a signed-in caller, when any of the four metadata columns differs from OLD:
   - `old.status = 'ready'` and `old.deleted_at is null`; otherwise 42501 `not_allowed` (no edit of an upload in progress, a trashed document or one
     being purged);
   - **no mixed statement**: if `deleted_at` changes in the same UPDATE, 42501 `not_allowed`. Trash and restore go alone, so the S4-8 guard sees them
     alone;
   - `app.can_write_profile(old.profile_id)` again (whichever policy let the row through);
   - the S5-A6 R2 field rules, checked **here** before any constraint, because a PATCH never passes through `create-upload`: `doc_type` in the nine;
     `doc_date` from 1900-01-01 to `current_date + 1`; `lab_or_hospital` and `doctor` NFC-normalised (`normalize(x, NFC)`) and trimmed, 1 to 200
     characters, refused when they match the control and bidirectional regex in section 0, and empty becomes null. Refusals are P0001
     `invalid_doc_type`, `invalid_doc_date`, `invalid_lab` or `invalid_doctor`, with no value in the message;
   - the edit rate limit (rule 2.8).
   Name it so it sorts before `documents_trash_guard` (for example `documents_a_edit_guard`), and keep both independent: neither writes the other's
   columns.
5. **`app.lab_values_review_guard`**, BEFORE UPDATE on `lab_values`, same properties. For a signed-in caller:
   - the value's document exists, is `ready` and not trashed, and the value has `source_deleted = false`; otherwise 42501 `not_allowed` (a purged or
     trashed source cannot be checked against, so it cannot be edited or confirmed);
   - `app.can_write_profile(old.profile_id)`;
   - **transitions** (P-M2), anything else is 42501 `invalid_transition`:

     | From | To | Meaning | Value columns may change |
     | --- | --- | --- | --- |
     | `pending` | `confirmed` | "Yes, it matches", or "No, change it" then Save | yes |
     | `pending` | `rejected` | reject | no |
     | `auto_accepted` | `confirmed` | a person checks a value the parser accepted | yes |
     | `auto_accepted` | `rejected` | a person finds it wrong | no |
     | `confirmed` | `confirmed` | edit of a checked value | yes (at least one must differ) |
     | anything | `pending` or `auto_accepted`; `rejected` to anything | | refused |

     A change to a value column without ending `confirmed` is refused (an edit is always a confirmation, STORY-014 AC2);
   - on every allowed change: `new.verified_by := auth.uid()` and `new.verified_at := now()`, whatever the client sent (they are not granted anyway);
   - value checks before any constraint: lengths as the column checks, `value_normalised` finite (not NaN or Infinity), `taken_on` from 1900-01-01 to
     `current_date + 1`; P0001 `invalid_value`, with no value in the message. Whether the unit is valid for the marker is checked in core
     (STORY-014 AC8). The database cannot check the dictionary: residual risk, recorded below.
6. **Log entries, definer AFTER triggers** (EXECUTE revoked from clients), in the same statement, so a failing log write fails the update:
   - `documents`: one `edit` per row whose metadata changed (group, actor `auth.uid()`, `profile_id`, `document_id`);
   - `lab_values`: one `edit` when a value column changed, and one `confirm` when the status changed to `confirmed` or `rejected`. A save that does both
     writes both, as the qa-lead's plan (item 5) has it. A rejection is a `confirm` (STORY-070 AC4: "a value confirmed or rejected"). Ids and the word
     only;
   - no entry for a refused attempt, and no entry for a no-op update (`OLD = NEW`);
   - with no signed-in caller (service role, a migration), the guards and log triggers do nothing, as in S4-8. Service-role updates of these tables
     (leave, handover) are unchanged and must still be validated before any constraint (ADR-003 slice 4 addendum).
7. **P-M1, server switch on `auto_accepted`** (decision D2): a one-row table `app.settings (auto_accept_enabled boolean not null default false)`, no
   client privilege, written by the service role only. A definer function `app.auto_accept_enabled()` returns the flag (EXECUTE to `authenticated`).
   Drop and recreate `lab_values_insert_writer` with its current expression plus `and (verification_status = 'pending' or
   app.auto_accept_enabled())`. The O1 floors and this switch are turned on together, by the team lead.
8. **Rate limit:** edits and confirms share one hourly limit per account, counted after the permission checks, in the `documents_trash_guard` pattern
   (P0001 `rate_limited`, no row data), because each writes a log entry kept 12 months. The backend-engineer proposes the number from the largest
   golden fixture's value count (one person reviewing one big report must not hit it) and records it in the PR.
9. **TL-4 check:** first count the rows that would break it and stop with P0001 `values_without_source` if there are any (never rewrite them). Then
   `alter table public.lab_values add constraint lab_values_source_required check (source_deleted or (document_id is not null and page_no is not null));`.
   The purge (`purge_document` sets both before the set-null), `expire-uploads` and the delete-account paths delete values before documents, so they
   satisfy it. pgTAP proves this (case 12).
10. **Every new function:** `set search_path = ''`, EXECUTE revoked from `public` and `anon` (and from `authenticated` for trigger functions). Error
    codes are added to `functions/_shared/errors.ts` `OWN_CODES` and the client keys.
11. **No service role in the client path:** the apps PATCH with the caller's JWT (`id=eq.<uuid>` in the URL is fine; values go in the body only).

## 3. pgTAP cases I require
Files as the stories name them: `STORY-059_rls_upload_edit.test.sql` (cells 9-17, 19, 21), `STORY-060_*` (#1-8, 17, 19, 21),
`STORY-014_confirm_values_rls.test.sql`, `STORY-008_document_type_rls.test.sql`, `STORY-015_value_source_required.test.sql`, the STORY-070 AC4 file,
plus security cases in a `STORY-059` or `STORY-060` file. Seed inside the test. Do not edit the shared fixture.
1. **Matrix:** every edit and confirm cell per role, own and other (O and C on any profile, M on the own profile, including D_M_C uploaded by C; V never;
   cross-group denied for all four).
2. **Columns:** for each never-granted column in 2.2, an owner's PATCH gives 42501. `profile_id` is covered by STORY-059 #20.
3. **P-M2 cross-combinations:** re-run STORY-060 trash and restore #9-16, 18, 20 with S5-A10's grants in place. A PATCH of `doc_type` and `deleted_at`
   together is refused, and nothing changes. A member restoring someone else's upload through any policy is refused. An edit of a trashed, an
   `uploading` and a `purging` document is refused.
4. **Transitions:** every (from, to) pair in the table, allowed and refused. A value edit that leaves `pending` is refused. A no-op `confirmed` to
   `confirmed` is refused or writes nothing (state which).
5. **Verified by:** after an allowed confirm, `verified_by` = caller and `verified_at` is within the statement's `now()`. A PATCH that names
   `verified_by` gives 42501.
6. **Source:** confirming or editing a value of a trashed document, and one with `source_deleted = true` (purged), is refused.
7. **Hidden profiles:** O and C editing or confirming on P_Y and on P_K (visible to them, consent not live) are refused (`can_write_profile` is
   false). After a live consent is restored inside the transaction, they are allowed.
8. **Role change:** C made viewer, then the next statement's edit is refused (STORY-059 #21).
9. **Validation and no data in errors:** for each field rule, both sides of the boundary. A `lab_or_hospital` holding U+202E or a newline, and one of
   201 characters, are refused. Each refusal's `SQLERRM` equals the fixed code exactly, for a value carrying `CANARY-<field>`.
10. **Log:** the entries in rule 2.6 and no others: the right action word, actor, profile and document, and no other column set. Ten values confirmed
    in one PATCH give ten `confirm` entries, and an edit-and-confirm gives one `edit` and one `confirm`. A refused attempt writes none.
11. **P-M1:** with the switch off, an `auto_accepted` insert is refused for every role. With the switch set by the service role inside the
    transaction, a parser `auto_accepted` insert into an `uploading` document is allowed. `authenticated` cannot read or write `app.settings`.
12. **TL-4:** an insert without `page_no`, and one without `document_id`, give 23514 with the constraint name only. The purge (`claim_for_purge` then
    `purge_document`), the `expire-uploads` delete and the delete-account path each still succeed with confirmed values present.
13. **No hard delete:** DELETE by O, C, M and V on `documents` and `lab_values` is denied (STORY-060 #19).
14. **Shape:** each new function has `prosecdef` as designed, `proconfig` holds `search_path=""`, and `anon` has no EXECUTE.
15. **Rate limit:** the limit + 1 edit gives `rate_limited`, and refused attempts do not count.
Run the full local db suite (`pnpm db:test`) before push, and paste the real output in the PR.

## 4. Decisions for the team lead
- **D1, `labels` and `is_handwritten` editable?** The plan row lists `labels` among the edited columns. Since S5-A6, `labels` holds only the system word
  `not_optimised`, a fact about the stored file, and `handwritten` is derived from `is_handwritten`. **A)** grant neither: system facts are set at
  insert only (S5-A6 R1.5 left this to S5-A10); **B)** grant `labels`, so a person could clear "Not optimised" on a file that was not optimised.
  Recommendation: **A**. The S6-A5 handwritten switch is set at upload.
- **D2, P-M1 (server switch on `auto_accepted`).** The plan review recommended A (the switch in this migration). I find no record of a decision. Until
  it lands, any writer can insert `auto_accepted` values that S5-B6 then charts. Recommendation: **A**, in this PR.
- **D3, the log word for a rejection.** STORY-070 AC4 has only `edit` and `confirm`. This note and the qa-lead's plan log a rejection as `confirm`.
  If the requirements-analyst wants a `reject` word, it is a small change to the action check, and it must come in this migration.
- The qa-lead's plan allows only `pending` or `auto_accepted` to `confirmed` or `rejected`, but it fixes a mis-tap by editing the value. That needs
  `confirmed` to `confirmed` (an edit), as in rule 2.5. The two plans agree once the qa-lead adds that row; no decision is needed.

## 5. Residual risk
A family member with write rights can still store a wrong but valid-looking value (for example a wrong conversion from a modified client). The
database cannot check units against the dictionary. Accepted: the log records who did it, and the source page stays one tap away.

## 6. What I check at review
The grants line by line against 2.2; that `documents` still has exactly one UPDATE policy; both guards against 2.4 and 2.5; the trigger names and
order; the log triggers; P-M1; the TL-4 pre-check; every case in section 3; and the pasted output of the full local db suite.

## 7. Evidence: the TL-4 stop (backend-engineer, 22 Dec 2026)
Local stack reset to `20261222030000` (`supabase db reset --version`), one value seeded with no `page_no` and `source_deleted` false, then `20261222050000` applied with `psql --single-transaction`:
`ERROR:  values_without_source` (P0001, raised at the pre-check); afterwards no `lab_values_source_required`, no `app.settings`, no new policy, the row still there and unchanged. After deleting that row, the same file applies cleanly (constraint and `app.settings` present). The stop never rewrites a row.
