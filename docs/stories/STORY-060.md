# STORY-060: RLS - confirm values and delete to trash per role

- **Role:** owner, caregiver, member, viewer.
- **Goal:** only people allowed to edit a profile can confirm its values or move its documents to trash.
- **Reason:** owner decision in the role matrix ("... confirm values, delete to trash": any / any / own profile only / no).
- **Linked:** REQ-023, REQ-031, REQ-008
- **Size:** one PR (UPDATE policies on `lab_values.verification_status` and `documents.deleted_at`; pgTAP). Fixture: STORY-058.

"Confirm values" = UPDATE `lab_values.verification_status` from pending to confirmed or rejected. "Delete to trash" = UPDATE `documents.deleted_at` from null to now().

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-060_rls_confirm_trash.test.sql`)
| # | Cell | Target | Expected |
| --- | --- | --- | --- |
| 1 | Confirm - Owner | own (value on P_O) | allowed |
| 2 | Confirm - Owner | other (values on D_X_C, D_M_M) | allowed |
| 3 | Confirm - Caregiver | own (P_C) | allowed |
| 4 | Confirm - Caregiver | other (D_X_O, D_M_M) | allowed |
| 5 | Confirm - Member | own profile (D_M_M, D_M_C) | allowed |
| 6 | Confirm - Member | other (D_X_C) | denied |
| 7 | Confirm - Viewer | own (D_V_C) | denied |
| 8 | Confirm - Viewer | other (D_X_C) | denied |
| 9 | Trash - Owner | own (a P_O document) | allowed |
| 10 | Trash - Owner | other (D_X_C, D_M_M) | allowed |
| 11 | Trash - Caregiver | own (a P_C document) | allowed |
| 12 | Trash - Caregiver | other (D_X_O, D_M_M) | allowed |
| 13 | Trash - Member | own profile (D_M_M, D_M_C) | allowed |
| 14 | Trash - Member | other (D_X_C) | denied |
| 15 | Trash - Viewer | own (D_V_C) | denied |
| 16 | Trash - Viewer | other (D_X_C) | denied |
| 17 | Cross-group confirm | O, C, M, V update D_2's value | denied for all four |
| 18 | Cross-group trash | O, C, M, V trash D_2 | denied for all four |
| 19 | No hard delete | O, C, M, V run DELETE on `documents` and `lab_values` (own and other) | denied for all four; only the purge job (service role, STORY-082) deletes |
| 20 | Trash rights do not restore | C sets `deleted_at` back to null on D_X_O | denied (restore is STORY-061) |
| 21 | Confirmed by | an allowed confirm | stores `verified_by` = caller and `verified_at` |

## Edge cases
- Error: denied action shows a plain message; nothing changes.
- Offline: confirm and trash need a connection.
- Older user (Calm Mode) / Doctor: Doctor Mode has no confirm or delete controls.

## Out of scope
- The review screen itself (REQ-008, other analyst).
