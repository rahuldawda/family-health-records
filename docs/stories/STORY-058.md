# STORY-058: RLS - every member views every profile in the group; cross-group reads denied

- **Role:** any family member (owner, caregiver, member, viewer).
- **Goal:** see every profile in my group and nothing from any other group.
- **Reason:** owner decision: access is per group, per profile, never per document.
- **Linked:** REQ-023 (matrix row "View every profile in the group"), REQ-022
- **Size:** one PR (SELECT policies on all group-scoped tables; pgTAP). STORY-059 to STORY-063 reuse the fixture below.

## Shared RLS fixture (used by STORY-058 to STORY-063)
Seeded by `backend/supabase/tests/fixtures/rls_fixture.sql` (synthetic data only):
- Group **G1**: accounts **O** (owner, own profile P_O), **C** (caregiver, P_C), **M** (member, P_M), **V** (viewer, P_V); managed profile **P_X** (no account, `managed_by` = C).
- Group **G2**: accounts **O2** (owner, P_O2), **M2** (member, P_M2).
- Documents: D_M_M (on P_M, uploaded by M), D_M_C (on P_M, by C), D_X_C (on P_X, by C), D_X_O (on P_X, by O), D_V_C (on P_V, by C), D_2 (on P_O2, by O2). Each has one page, one pending lab value, and the profile has one medicine, one insurance policy and one emergency card.
- Profile-scoped tables **T** = `profiles`, `documents`, `document_pages`, `lab_values`, `medicines`, `insurance_policies`, `emergency_cards`.
- Group-scoped tables **G** = `memberships`, `activity_log`, `leave_requests`, `invites` (invites: see STORY-062).

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-058_rls_view.test.sql`)
| # | Cell | Given / When | Then |
| --- | --- | --- | --- |
| 1 | View - Owner - yes | O selects each table in T | rows for P_O, P_C, P_M, P_V, P_X are all returned (5 profiles, 5 groups of child rows) |
| 2 | View - Caregiver - yes | C selects each table in T | same 5 profiles' rows returned |
| 3 | View - Member - yes | M selects each table in T | same 5 profiles' rows returned, including P_X and others' documents |
| 4 | View - Viewer - yes | V selects each table in T | same 5 profiles' rows returned |
| 5 | View group tables | O, C, M, V each select `memberships` and `activity_log` | all G1 rows returned to each |
| 6 | Cross-group - Owner | O selects T and G filtered to G2 ids (P_O2, P_M2, D_2) | 0 rows |
| 7 | Cross-group - Caregiver | C, same | 0 rows |
| 8 | Cross-group - Member | M, same | 0 rows |
| 9 | Cross-group - Viewer | V, same | 0 rows |
| 10 | Cross-group - reverse | O2 and M2 select G1 ids | 0 rows |
| 11 | Anonymous | `anon` role selects every table in T and G | 0 rows |
| 12 | Removed member | M's membership is ended (STORY-069), M selects T | 0 rows |
| 13 | Coverage guard | a pgTAP check lists every table in `public` and fails if any has RLS disabled, or RLS not forced on any table other than `memberships` and `profiles`, or a client role owns a table | test fails on any violation |

Also: the app's profile switcher lists all 5 G1 profiles for each role. *(UI-mobile: `apps/mobile/test/STORY-058.profile-switcher.test.tsx`; UI-web: `apps/web/test/STORY-058.profile-switcher.test.tsx`)*

## Edge cases
- Empty: a group with only the owner returns one profile.
- Error: a query for a non-existent id returns 0 rows, not an error that reveals existence.
- Offline: cache scope is narrower (REQ-030, STORY-079); RLS is the server rule.
- Older user / Doctor: Doctor Mode shows one profile at a time but reads through the same policies.

## Out of scope
- Per-document visibility (owner decision: not offered). Doctor share links (REQ-103).
