# Test plan: correct and delete, with a reason (OD-036 to OD-038)

Owner: qa-lead. Written 23 Dec 2026, before any code. Sources: STORY-113 to 117, 081 and 087 AC10 (`docs/stories-corrections` ba606839), ADR-012 (`docs/adr-012-change-history`
b3298526), team lead decisions of 23 Dec 2026 (below), `docs/design/contracts/CORRECTIONS.md` (`docs/design-corrections` 9b347f48, final for v1), security review of ADR-012 (`docs/security-dec23` f366b316: H1 to H3), clinical
ruling on High/Low after a correction (23 Dec 2026). STORY-118 (delete all values of a report) and STORY-119 (correct a report's date) wait for the owner: named here, no tests.

Levels: db = pgTAP; int = against the local stack through PostgREST and Edge Functions; unit = `packages/core`; web = Vitest component; and = Jest component; e2e-web = Playwright; e2e-and = Maestro (CI only).

## 1. Synthetic data

Database: the shared fixtures (`rls_fixture.psql`, `rls_documents.psql`, `trash_docs.psql`) and `fixtures/corrections.psql`. Values are CHOL `1820` mg/dL, corrected to `182`. Accounts a1 owner, a2 caregiver, a3 member,
a4 viewer, a5/a6 another family; people c7 managed, c8 consent withdrawn, c9 child waiting for approval. Marker strings for log checks: reason `CanaryReason`, value `98765`.
Apps and browsers: the made-up family of the e2e seeds; one report "City Lab, 14 Jun 2026, for Asha", 3 pages, 12 values, one value `412 H` with range `< 200` (to be corrected to `142`); a second copy of the same report for "added twice".
No real report, name or number anywhere.

## 2. What exists now (red)

Split on 23 Dec 2026 (OD-039): v1 is "correct a value with a reason, recorded" (STORY-113 v1 part, 114, 087 AC10). Deleting a reading (115), deleting a report and Trash (081) and the Changes screen (116) are v1.1. Sections 3 to 5 below
list both; only the v1 files are on this branch. The v1.1 database cells are on `qa/corrections-tests-v11` (built on this branch, nothing skipped or marked todo).

| File (v1) | Covers |
| --- | --- |
| `backend/supabase/tests/STORY-113_change_history.test.sql` | 113 AC1-4, 6, 7, 10, 12-14 for corrections and "Values to check"; H1 |
| `backend/supabase/tests/STORY-113_history_rls.test.sql` | 113 AC5, 8 (correct), 9, 11 |
| `backend/supabase/tests/STORY-113_report_details_reason.test.sql` | ADR-012 "Reports too": a report's type, date, lab, doctor after the first check (not in the story's v1 table; team lead's decision) |
| `backend/supabase/tests/STORY-114_source_deleted.test.sql` | 114 AC11 |
| `packages/core/test/STORY-087.export-corrections.test.ts` | 087 AC10: `corrections.json` in both downloads, and the real source's read. 14 of 14 fail today |

| File (v1.1, other branch) | Covers |
| --- | --- |
| `STORY-113_v11_change_history.test.sql`, `STORY-113_v11_history_rls.test.sql` | 113 R3, R6, AC3 (direct rejection and Trash), AC8 (Trash), H1 for deletions |
| `STORY-115_delete_reading.test.sql`, `STORY-115_source_deleted_delete.test.sql` | 115 AC2-14 (server) |

The database files have NOT been run since the split. Before it, the four first files (309 assertions) were red on main and all passed against a throw-away reference migration.
Not written: the app-level `STORY-087.export-corrections.test.tsx` of both apps (both spread the source into `runExport` unchanged).

Contract these tests fix beyond the ADR, for the builder: the trigger that forbids the way back to `pending` is named `lab_values_never_back_to_pending`; refusals by the functions carry the fixed word as the message;
a reason made only of zero-width characters is refused (the edit guard's list must gain U+200B); deleting an already deleted value is refused.

Team lead decisions (23 Dec 2026), which these tests follow; where ADR-012 says otherwise, its line is being changed:
- H1: the reason is bound to table, row and action and cleared right after the UPDATE. The UPDATE grants stay in v1 (removing them is later hardening), so a refused direct write answers `reason_required` only. The narrowed helper has not been re-run either.
- A report's details: the first check of a new report needs no reason, a later change does (`documents.details_checked_at`). Screens for correcting them wait for the owner (STORY-119); a change with a reason goes
  through `edit_report`, whose signature is not in the ADR, so no test calls it yet. No app screen on the default branch writes these fields after upload (they are set once, by `create-upload`).
- A pending value's PATCH keeps working with no reason; the trigger still writes history.

## 3. Per story and criterion

### STORY-113 record and reason
| AC | Level and file | Cases |
| --- | --- | --- |
| 1, 7 | db `_change_history` | who, server time, person, report, value, kind, old and new, reason; `raw_text` unchanged; two entries after two changes |
| 2 | db `_change_history`, `_delete_reading` | no code; `other` without text; unknown code; a code of another action; 2, 3, 200, 201 characters; only spaces; only invisible; line break, tab, C1, bidirectional override |
| 2, 3 (report details) | db `_report_details_reason` | first check free; then type, date, removing the date, lab, doctor each need a reason; the mark cannot be taken away by a signed-in caller; two reports in one write |
| 3 | db `_change_history`; int `STORY-113.direct-write.int.test.ts` (with the build) | PATCH, bulk PATCH, upsert, service role, owner SQL; back to `pending`; PostgREST offers no `set_config`; H1: every changed value needs its own reason, also inside one request |
| 4 | db | history write made to fail: the change fails too, also a change that needs no reason |
| 5 | db `_history_rls` | insert, update, delete, truncate as authenticated, service role, anon |
| 6 | db; unit `STORY-113.history-client.test.ts` | stale version refused; read again and save; lost answer then retry writes no second entry (read-back, unit) |
| 8 | db `_history_rls` | 13 cells: every role, own and other person, other family; correct and Trash |
| 9 | db `_history_rls` | every role of the family; other family; anon; withdrawn consent and waiting child hidden exactly like the values; removed member (int, with the build) |
| 10 | db; int `STORY-113.no-reason-in-logs.int.test.ts` (with the build) | activity_log and error messages (db); database, PostgREST and function logs of the local stack searched for the two markers after success and every refusal (int) |
| 11 | db `_history_rls` (keys); db with the build | cascade with the person; actor set null; `purge_account`, `purge_profile`, `decline_child_profile`, under-18 refusal; leaving with records (STORY-068) |
| 12, 13 | db `_change_history` | entries survive the report's purge with type and date; "source deleted", page unlink and date follow-through write nothing |
| 14 | db `_change_history` | erase by service role only; content gone, who/when/kind stay |

### STORY-114 correct a value
| AC | Level and file | Cases |
| --- | --- | --- |
| 1, 2, 3 | web and Android `STORY-114.correct-value.test.tsx`; e2e-web `STORY-114-correct-value.spec.ts`; e2e-and `STORY-114-correct-value.yaml` | entry from chart point, "Show as list", report row; picture of the row, whole page; value, unit, test editable, range not |
| 4, 5, 6, 9, 13 | unit `STORY-114.correct-value.test.ts` | nothing sent for no number, wrong unit, no change, no reason; typed text kept; no Undo; chip "Corrected"; retry after lost answer; no value or reason in address, log, storage |
| 6 | e2e-web | chart, latest, Home, report list update without reload |
| 6 (High/Low) | db `STORY-014_flag_cleared_on_correction.test.sql` (branch `fix/flag-cleared-on-correction`, cases 1 to 6 of the ruling); unit and web with the build | flag cleared when the number changes, kept for unit only, test only, confirmation; `before.flag` holds the dropped mark and the history says "It was marked High"; case 7 (no correction) unchanged. Add after ADR-012: the same rule through `correct_reading` |
| 7 | unit; web and Android | conflict text with the value as it is now; typed value and reason stay |
| 8 | web and Android `STORY-059.edit-controls.test.tsx` | each role; role changed meanwhile |
| 10 | web and Android | picture fails: message, retry, correcting still possible |
| 11 | db `_source_deleted`; web and Android | report in Trash and purged |
| 12 | e2e-web (320x640, 200% text, Calm, axe, keyboard); e2e-and | scrollUntilVisible both directions; 48/64 dp |

### STORY-115 delete a value
| AC | Level and file | Cases |
| --- | --- | --- |
| 1, 2, 15 | web and Android `STORY-115.delete-reading.test.tsx`; e2e-web `STORY-115-delete-reading.spec.ts`; e2e-and `.yaml` | button apart from "Correct"; effect lines; Cancel changes nothing |
| 3, 4 | db `_delete_reading`; unit `STORY-115.delete-reading.test.ts` | reason by status; hidden; gone from `chart_values`, `trends_counts`, Home, report list, export |
| 5 | db; e2e | restore gives the same status and value (confirmed, auto-accepted, waiting); day 29 yes, day 31 no; Undo 8 s |
| 6-10 | db (12 cells: report present, purged, adder unknown); web and Android | who may restore; words "Only Ravi or the owner"; no Undo button for those who may not |
| 11 | db (12 cells) | who may delete |
| 12 | db `_source_deleted` | delete with the report in Trash or purged |
| 13 (purge order) | db | value deleted first, report purged inside 30 days: kept, restorable; report purged first, value deleted after; Trash and restore of the report does not bring a value back. **Open:** the second purge (30 days after the deletion) has no function name in ADR-012 |
| 14 | db; unit | stale version; deleted twice |

### STORY-116 look up changes
| AC | Level and file | Cases |
| --- | --- | --- |
| 1, 2, 5, 7 | unit `packages/core/test/STORY-116.changes.test.ts` | one sentence per kind; both units; "No reason was asked"; "A former member"; first-read line; erased entry |
| 3, 4, 6, 8 | web and Android `STORY-116.changes-screen.test.tsx`; e2e-web `STORY-116-changes.spec.ts`; e2e-and `.yaml` | link only when changed; gone values and purged reports listed; no edit control; 200 entries, 20 at a time |
| 9 | unit/int `STORY-116.export-changes.test.ts` | own and family export hold the file, README lists it; a deleted value is marked, not a result; protected export tests gain the file (amendment) |
| 10 | unit; e2e-web | nothing in address, log, storage |

### STORY-081 report to Trash
| AC | Level and file | Cases |
| --- | --- | --- |
| 1 | e2e-web `STORY-081-trash-restore.spec.ts`; e2e-and `.yaml` | reason step, no second question, gone from lists, Undo restores exactly |
| 2 | web and Android `STORY-081.trash-confirm.test.tsx` | may delete, may not restore: words, no Undo |
| 3 | unit `STORY-081.days-left.test.ts` | day 0, 29, 30; time zone |
| 4, 6 | web and Android `STORY-081.trash-screen.test.tsx` | per role, adder account gone |
| 5 | e2e | back in lists and charts |
| 7 | unit `STORY-081.trash-reason.test.ts`; db `_change_history` | codes; typed reason kept after refusal or no answer; restore without reason |
| 8 | web and Android trash-confirm | "values stay, marked Source deleted", "See its values", warnings for `twice` and `other_person` |

### STORY-117 (switch on)
db `STORY-117_auto_accept_on.test.sql` and two flows, written when 113 to 116 are merged (the story's own condition).

## 4. Existing tests that fail by design

Found by running the whole pgTAP suite (98 files, 3862 assertions, all pass at c67b2425) with the planned rule simulated. Every unit, web, int, e2e and Maestro test that writes a value or `deleted_at` today does so with owner SQL or a mocked
server, so none of those fails from the reason rule (read, not run). Protected files change through one amendment per group, approved by the qa-lead, applied by the team lead.

### A. Reason required (74 assertions; P = protected)
| File | Assertions | Replaced by |
| --- | --- | --- |
| `STORY-060_rls_trash` P, `trash_docs.psql` P | 1-7, 25-30 | `try_trash` calls `delete_report(id, 'mistake', null)` and maps `not_allowed` to denied; 25-28: a direct back-dated PATCH is refused `reason_required`, and `delete_report` stores now() and the caller |
| `STORY-070_trash_log` P | 1-6, 9-12, 14-18, 20 | trash through `delete_report`; restores stay a PATCH |
| `STORY-083_source_deleted` P | 2-4, 14, 18 | same |
| `STORY-083_chart_source_deleted` P | 2-5 | same |
| `STORY-013_chart_eligibility` P | 40, 41 | same |
| `STORY-060_policy_combination` P | 9, 10, 30, 32 | same |
| `STORY-060_trash_hardening` | 1, 2, 6, 7 | same; the 30-an-hour limit is asserted through the function |
| `STORY-059_rls_edit` P, `edit_confirm.psql` P | 12, 14, 16, 18, 20, 22, 24, 26, 52, 55 | `edit_val_cell` calls `correct_reading(..., 'read_wrong', null)` |
| `STORY-059_edit_hardening` P | 56, 66, 67, 78, 79, 87 | reject a chart value: `delete_reading`; change: `correct_reading`; 87: `delete_report` |
| `STORY-059_edit_guard_backend` | 46, 51 | same |
| `STORY-059_guard_independence_backend` | 14, 16, 17, 19, 24 | `correct_reading` (the bounds must hold there too) |
| `STORY-070_edit_confirm_log` P | 11, 12, 14 | `correct_reading`; the Activity assertions stay |
| `STORY-014_flag_cleared_on_correction` (other branch) | 14 of 22 | its auto-accepted corrections go through `correct_reading` |

### B. Never back to `pending` (the seed statement raises and the file stops)
`edit_confirm.psql` P `seed_val`, and the owner-SQL resets in `STORY-013_chart_eligibility` P (line 76), `STORY-014_confirm_values_rls` P, `STORY-059_edit_guard_backend`, `STORY-059_edit_hardening` P, `STORY-059_rls_edit` P,
`STORY-060_rls_confirm` P, `STORY-060_policy_combination` P, `STORY-070_edit_confirm_log` P. Replacement: the reset disables `lab_values_never_back_to_pending` around its own statement (inside the rolled-back test). No assertion changes.

### C. New columns `version` and `report_added_by` (67 assertions)
| File | Count | Replaced by |
| --- | --- | --- |
| users of `edit_confirm.psql` P: `STORY-008` P 13, `STORY-014` P 16, `STORY-059_rls_edit` P 20, `STORY-060_rls_confirm` P 9, `STORY-060_policy_combination` P 1, `STORY-059_edit_hardening` P 6 | 65 | "nothing else changed" lists gain `version`, and assert it is the old one plus 1 |
| `STORY-057_documents_backend` | 2 | the two pinned column lists gain the new columns |

### D. Report details after the first check
With `details_checked_at` in place, an existing test fails only where a signed-in caller changes the same report's type, date, lab or doctor a second time (STORY-059, 008 and 070 detail edits). To be counted against the
migration and put in the same amendment as A to C. The take-away of the UPDATE grants (470 assertions) and a move of the pending PATCH are decided against for v1.

The amendment for A to D and the seed changes is written when STORY-113's migration is on its branch, not before.

## 5. Named gaps
- G1: the 30-day purge of deleted values, also of a report that still exists (H3): the function has no name yet.
- G2: H2, the trigger that keeps `change_history` append-only against the table owner and TRUNCATE.
- G3: system changes should raise `version` (security Low); not in the ADR, not asserted.
- G4: codes of `erase_change_entry` (compliance); the test uses `wrong_person`. Erasing by report id has no signature yet.
- G7: whether the details given at upload already count as the first check, and what reports that exist before the migration get (ADR-012 says neither); not asserted.
- G5: High/Low through `correct_reading` and in the history line: add with the ADR-012 build (section 3, 114 AC6).
- G6: hosted project logging settings and pg_graphql (ops check before release, not a test).
