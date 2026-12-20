# STORY-061: RLS - restore from trash per role

- **Role:** owner, caregiver, member, viewer.
- **Goal:** owner restores anything; caregiver and member restore only what they uploaded; viewer never.
- **Reason:** owner decision in the role matrix ("Restore from trash": anything / own uploads / own uploads / no) and REQ-031 ("restorable by the uploader or the owner").
- **Linked:** REQ-023, REQ-031
- **Size:** one PR (restore function or UPDATE policy on `documents.deleted_at` to null; pgTAP). Fixture: STORY-058, with every fixture document first moved to trash.

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-061_rls_restore.test.sql`)
| # | Cell | Target (trashed) | Expected |
| --- | --- | --- | --- |
| 1 | Restore - Owner - anything | D_X_O (own upload) | allowed |
| 2 | Restore - Owner - anything | D_X_C (caregiver's upload) | allowed |
| 3 | Restore - Owner - anything | D_M_M (member's upload) | allowed |
| 4 | Restore - Caregiver - own uploads | D_X_C | allowed |
| 5 | Restore - Caregiver - not own upload | D_X_O, D_M_M | denied |
| 6 | Restore - Member - own uploads | D_M_M | allowed |
| 7 | Restore - Member - not own upload, other profile | D_X_C | denied |
| 8 | Restore - Member - not own upload, own profile | D_M_C | denied (matrix as written: OD-011, decided 19 Dec 2026) |
| 9 | Restore - Viewer - no | D_V_C (on own profile) | denied |
| 10 | Restore - Viewer - no | D_X_C | denied |
| 11 | Restore - demoted uploader | C is changed to viewer, then restores D_X_C | denied (viewer: no) |
| 12 | Cross-group restore | O, C, M, V restore D_2 | denied for all four |
| 13 | Cross-group restore, reverse | O2 restores D_X_C | denied |
| 14 | After purge | a document purged by STORY-082 | restore finds no row; nothing is recreated |
| 15 | Restore clears label | allowed restore | `deleted_at` null and its lab values' `source_deleted` false (pending Q12) |

## Edge cases
- Error: denied restore shows "Only the person who uploaded this, or the owner, can restore it".
- Offline: restore needs a connection.
- Due for purge (team lead, 20 Dec 2026): once a document has been in Trash for 30 days it can no longer be restored, by anyone including the owner, because the nightly purge may already have deleted its file. At 30 days minus a minute restore still works. Tested in `STORY-061_rls_restore.test.sql`.
- Older user / Doctor: no trash in Calm Mode tabs or Doctor Mode.

## Out of scope
- Trash screen and purge (STORY-081, STORY-082).
