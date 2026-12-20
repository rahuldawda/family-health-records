# Slice 4 acceptance contract (PRs S4-1 to S4-4)

Owner: qa-lead. Written 20 Dec 2026, before any code, from the stories on `s4/stories` (TRACEABILITY "Slice plan") and the approved designs (`docs/design/reviews/slice-4-design.md`). Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit, weaken or delete the tests: ask qa-lead and the team lead.

How to run: `.test.ts(x)` need no network and no Docker. pgTAP: `supabase test db` (the files run inside one transaction and roll back; synthetic people only). `.int.test.ts` need the stack, the functions server and the stand-in (CI job `functions`). Playwright: `pnpm e2e:web`. Maestro files are unrun until an emulator is available. Every test name carries its STORY id. Each section below is owned by one PR; only that PR's section is filled on its branch.

## S4-1 Choose Calm or Standard (STORY-072 AC1-6)

PENDING-S4-1

## S4-2 The Calm three-tab shell (STORY-073 AC1, 3, 4)

PENDING-S4-2

## S4-3 The documents tables (STORY-057 AC1-4, STORY-059, STORY-058, STORY-092 AC3, STORY-070 AC1)

**Verified how.** Every pgTAP file below was run against the backend engineer's draft migration (`20261220170000_slice4_documents.sql` on `feat/s4-3-documents-schema-be`, 4c74ed4) inside a rolled-back transaction on a scratch copy of the real schema (Postgres 17, pgTAP 1.3.3): all pass (23, 47, 31, 22, 23 checks). Without the migration they fail at the documents fixture ("relation public.documents does not exist"). No UI, `.int` or e2e test belongs to this PR: S4-Q1 = A means no upload screen, and tests seed documents.

**Decisions (the test is the contract; the team lead can overrule).**
1. **A client update is "refused", by either route.** The backend gives clients no UPDATE privilege, so an update raises `42501`; STORY-059 says "affects 0 rows" and STORY-057 AC3 says "rejected". The tests accept either (`42501` or 0 rows) and require the row to be unchanged. **Story fix for the team lead:** say "refused (an error, or 0 rows) and the row is unchanged" in STORY-059's "Denied means" and STORY-057 AC3, so that a later PR that adds edit policies knows the rule. Edit cells 9-17, 19, 21 arrive with their own PR in this same file.
2. **Insert refusals are `42501`**, including for a profile id or document id that does not exist (an RLS refusal, never a foreign-key error that would tell a probe the id is missing).
3. **Columns the tests rely on.** `documents(id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, encryption_version)`; `document_pages(document_id, page_no)`; `lab_values(id, document_id, profile_id, raw_text, verification_status)`. Everything else nullable or defaulted. `id` may be supplied by the insert.
4. **Insert rights** = STORY-059 cells 1-8 and 18 for documents and document_pages, and the same rule for lab_values; plus STORY-092 AC3 and the consent rule for managed adults (a live `managed_adult` record) and for people with a login (live `privacy_notice` and `family_visibility`). A page or value may be added only for a document the caller may write for, and a value only to a document of its own profile. A client insert with `status = 'ready'` or a value that is already `confirmed` is refused (design, ADR-004 decision 2).
5. **No client DELETE or TRUNCATE** on the three tables; anon has no privilege at all (STORY-058 cell 11 is "refused, 42501", like the slice 3 file).
6. **Uploader.** A signed-in insert stores the caller as `uploaded_by` (a spoofed or null value is overwritten or refused: the tests accept either, and require that the caller, never the spoofed account, is what was stored). A statement with no signed-in caller (the table owner, the service role) keeps the value it is given. The service role may move a document (`update ... profile_id`).
7. **Activity entry (STORY-070 AC1).** One `upload` entry per document insert, in the same transaction: `actor_account_id` = the caller, `group_id` = the profile's group, `profile_id`, `document_id`, `at` = now, and no other id or role. Pages and values write nothing of their own. A failing log write fails the upload (checked with a temporary trigger).
8. **Fixture.** `backend/supabase/tests/fixtures/rls_documents.psql` (new, included after `rls_fixture.psql`): the six documents of the STORY-058 fixture (D_M_M d1, D_M_C d2, D_X_C d3, D_X_O d4, D_V_C d5, D_2 d6) plus three the cells need: d7 on P_Y (adult, consent withdrawn), d8 on P_K (child waiting for approval), d9 on P_K2 (approved child). Each has one page and one pending value. It empties `activity_log` afterwards, as the shared fixture promises. `rls_fixture.psql` is not changed.
9. **New files, not edits of protected ones:** the STORY-058 cells are in `STORY-058_rls_view_documents.test.sql` (not in the protected `STORY-058_rls_view.test.sql`), and STORY-070 AC1 in `STORY-070_upload_log.test.sql`. TRACEABILITY.md names the protected files for these cells; it should point at the new ones.

| Story criterion | Test |
| --- | --- |
| STORY-057 AC1 profile required | `STORY-057_document_uploader_profile.test.sql` (NOT NULL, a real insert without it fails for the owner and the table owner) |
| STORY-057 AC2 uploader set by the server | same file (own, spoofed, null, seeded) |
| STORY-057 AC3 no client move or uploader change | same file (four roles move, two claim; service role may move) and STORY-059 cell 20 |
| STORY-057 AC4 `encryption_version` 0, NOT NULL, no negatives | same file |
| STORY-059 cells 1-8 | `STORY-059_rls_upload_edit.test.sql` (document and page, each role, own and other, P_X and P_M) |
| STORY-059 cell 18, cell 20 | same file (four roles into P_O2, the reverse, a control; four moves) |
| STORY-058 cells 1-11, 14-16 on the three tables | `STORY-058_rls_view_documents.test.sql` |
| STORY-092 AC3 | `STORY-092_child_document_insert.test.sql` (waiting, approved, consent withdrawn then renewed, no record, the same rule for P_Y and a control for P_X) |
| STORY-070 AC1 | `STORY-070_upload_log.test.sql` |

**Protected-list additions for this branch (S4-3):** `backend/supabase/tests/STORY-057_document_uploader_profile.test.sql`; `STORY-059_rls_upload_edit.test.sql`; `STORY-058_rls_view_documents.test.sql`; `STORY-092_child_document_insert.test.sql`; `STORY-070_upload_log.test.sql`; `backend/supabase/tests/fixtures/rls_documents.psql`.
**Also checked:** the protected coverage guard `STORY-058_rls_all_tables.test.sql` (5 of 5) passes with the draft migration, so the three new tables have RLS enabled and forced and no client owner.

## S4-4 Withdraw consent in the app (STORY-101)

PENDING-S4-4
