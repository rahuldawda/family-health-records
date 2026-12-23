# STORY-059: RLS - upload and edit per role

- **Role:** owner, caregiver, member, viewer.
- **Goal:** owner and caregiver add and edit records for any profile; member only for their own; viewer never.
- **Reason:** owner decision in the role matrix ("Upload, edit ...": any / any / own profile only / no).
- **Linked:** REQ-023, REQ-022
- **Slice:** upload cells 1-8 and 18, and cell 20, in slice 4, PR S4-3: `create-upload` runs with the caller's JWT, so the insert policy decides (ADR-004 decision 2.1). S4-Q1 = A, team lead, 20 Dec 2026. The edit cells are in S5-A10 (merged). The UI controls for readings moved to v1 with OD-037 (23 Dec 2026): STORY-114 (correcting); deleting a reading, STORY-115, is v1.1 (OD-039). Those for report details stay in S5-B10 (v1.1), except the date if the owner wants it (STORY-119).
- **Size:** one PR (INSERT/UPDATE policies on T; pgTAP). Fixture: STORY-058.

"Upload" = INSERT into `documents` and `document_pages` for the target profile. "Edit" = UPDATE of document metadata (type, date, lab, doctor, labels) and INSERT/UPDATE of `lab_values` (other than `verification_status`, see STORY-060), `medicines`, `insurance_policies`, `emergency_cards` for the target profile. Each cell is tested on each of those tables. "Other profile" is tested with both P_X (managed) and a profile with its own account.

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-059_rls_upload_edit.test.sql`)
| # | Cell | Target | Expected |
| --- | --- | --- | --- |
| 1 | Upload - Owner | own (P_O) | allowed |
| 2 | Upload - Owner | other (P_X, P_M) | allowed |
| 3 | Upload - Caregiver | own (P_C) | allowed |
| 4 | Upload - Caregiver | other (P_X, P_M) | allowed |
| 5 | Upload - Member | own (P_M) | allowed |
| 6 | Upload - Member | other (P_X, P_C) | denied |
| 7 | Upload - Viewer | own (P_V) | denied |
| 8 | Upload - Viewer | other (P_X) | denied |
| 9 | Edit - Owner | own (P_O rows) | allowed |
| 10 | Edit - Owner | other (D_X_C, D_M_M and their rows) | allowed |
| 11 | Edit - Caregiver | own (P_C rows) | allowed |
| 12 | Edit - Caregiver | other (D_X_O, D_M_M and their rows) | allowed |
| 13 | Edit - Member | own profile, own upload (D_M_M) | allowed |
| 14 | Edit - Member | own profile, uploaded by someone else (D_M_C) | allowed (matrix grants by profile) |
| 15 | Edit - Member | other (D_X_C, P_C rows) | denied |
| 16 | Edit - Viewer | own (D_V_C, P_V rows) | denied |
| 17 | Edit - Viewer | other (D_X_C) | denied |
| 18 | Cross-group upload | O, C, M, V each insert for P_O2 | denied for all four |
| 19 | Cross-group edit | O, C, M, V each update D_2 and P_O2 rows | denied for all four |
| 20 | Move between profiles | O, C, M each update `profile_id` of a document | denied (STORY-057) |
| 21 | Role change takes effect | C is changed to viewer, then inserts for P_X | denied in the same session's next statement |

**OD-037 (23 Dec 2026).** Cells 9-17, 19 and 21 say who may edit, and do not change. Changing a value that is in the charts now also needs a reason (STORY-113 R1), so an allowed edit in these tests gives one.

Denied means: INSERT raises an RLS violation; a denied UPDATE is refused (an error, or 0 rows) and the row is unchanged; the tests accept either form.

UI: upload and edit controls are hidden where the cell is "denied" (a convenience only; RLS is the rule). *(UI-mobile: `apps/mobile/test/STORY-059.edit-controls.test.tsx`; UI-web: `apps/web/test/STORY-059.edit-controls.test.tsx`)*

## Edge cases
- Error: a denied save shows "You can't change this person's records" with no row data.
- Offline: no offline writes in the MVP.
- Older user / Doctor: Doctor Mode is read-only regardless of role.

## Out of scope
- Profile details editing (name, date of birth) and profile creation rights (open question Q8).
