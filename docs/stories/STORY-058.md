# STORY-058: RLS - every member views every profile in the group; cross-group reads denied

- **Role:** any family member (owner, caregiver, member, viewer).
- **Goal:** see every profile in my group and nothing from any other group.
- **Reason:** owner decision: access is per group, per profile, never per document.
- **Linked:** REQ-023 (matrix row "View every profile in the group"), REQ-022, XC-consent (CONSENT.md 4.1)
- **Slice:** 3, PR 6 (team lead, 20 Dec 2026), for the tables that exist in slice 3. Cell 13 shipped in slice 1. Cell 12 moves to slice 4 with STORY-069 (PR S4-6). PR S4-3 adds the documents tables it creates to cells 1-11 and 14-16. Each later slice adds the profile-scoped tables it creates to cells 1-11, in the same test file.
- **Size:** one PR (SELECT policies on the group-scoped tables; pgTAP). STORY-059 to STORY-063 reuse the fixture below.

## Shared RLS fixture (used by STORY-058 to STORY-063)
Seeded by `backend/supabase/tests/fixtures/rls_fixture.psql` (synthetic data only), included by each test with `\ir fixtures/rls_fixture.psql`. It is `.psql`, not `.sql`, because `supabase test db` runs every `.sql` file under `tests/` as a test. Every account in the fixture has live `privacy_notice` and `family_visibility` consent and an own profile with a saved date of birth of 18 or more (STORY-100).
- Group **G1**: accounts **O** (owner, own profile P_O), **C** (caregiver, P_C), **M** (member, P_M), **V** (viewer, P_V).
- Managed profiles in G1 (no account, `managed_by` = C):
  - **P_X**, an adult with a live `managed_adult` consent (STORY-064);
  - **P_Y**, an adult whose `managed_adult` consent is withdrawn;
  - **P_K**, a child with a `parental` consent, waiting for the owner's approval (STORY-092);
  - **P_K2**, a child with a `parental` consent, approved by O.
- Group **G2**: accounts **O2** (owner, P_O2), **M2** (member, P_M2).
- From slice 4 on: documents D_M_M (on P_M, uploaded by M), D_M_C (on P_M, by C), D_X_C (on P_X, by C), D_X_O (on P_X, by O), D_V_C (on P_V, by C), D_2 (on P_O2, by O2). Each has one page and one pending lab value; each profile has one medicine, one insurance policy and one emergency card.
- Profile-scoped tables **T**: in slice 3, `profiles` only. Later slices add `documents`, `document_pages`, `lab_values`, `medicines`, `insurance_policies` and `emergency_cards` as they create them.
- Group-scoped tables **G**: in slice 3, `memberships` and `activity_log`. `leave_requests` joins in slice 4. `invites` has no client privilege at all (slice 2); its admin rules are in STORY-066.

"Visible set" below means P_O, P_C, P_M, P_V, P_X and P_K2, and from slice 4 their child rows.

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-058_rls_view.test.sql`)
| # | Cell | Given / When | Then |
| --- | --- | --- | --- |
| 1 | View - Owner - yes | O selects each table in T | the visible set, plus P_Y and P_K (cells 14 and 15) |
| 2 | View - Caregiver - yes | C selects each table in T | the visible set, plus P_Y and P_K (C created them) |
| 3 | View - Member - yes | M selects each table in T | exactly the visible set, including P_X and others' rows |
| 4 | View - Viewer - yes | V selects each table in T | exactly the visible set |
| 5 | View group tables | O, C, M, V each select `memberships` and `activity_log` | all G1 rows returned to each |
| 6 | Cross-group - Owner | O selects T and G filtered to G2 ids (P_O2, P_M2, and D_2 from slice 4) | 0 rows |
| 7 | Cross-group - Caregiver | C, same | 0 rows |
| 8 | Cross-group - Member | M, same | 0 rows |
| 9 | Cross-group - Viewer | V, same | 0 rows |
| 10 | Cross-group - reverse | O2 and M2 select G1 ids, including P_X, P_Y, P_K and P_K2 | 0 rows |
| 11 | Anonymous | `anon` selects every table in T and G | 0 rows |
| 12 | Removed member (slice 4, STORY-069) | M's membership is ended, M selects T | 0 rows |
| 13 | Coverage guard (slice 1) | a pgTAP check lists every table in `public` and fails if any has RLS disabled, or RLS not forced on any table other than `memberships` and `profiles`, or a client role owns a table | test fails on any violation |
| 14 | Managed adult without live consent (CONSENT.md 4.1) | M and V select P_Y; C and O select P_Y | M and V: 0 rows. C (its creator) and O: 1 row each, so the record can be fixed or the profile removed |
| 15 | Child waiting for approval (A2, 20 Dec 2026) | M and V select P_K; C and O select P_K | M and V: 0 rows. C and O: 1 row each |
| 16 | Consent restored | inside the test's transaction, P_Y gets a new live `managed_adult` record | M and V now see P_Y |

Cells 14-16 also run against every child table of T as later slices add them: a hidden profile hides its rows too.

Also: the app's profile list shows exactly the profiles the server returns for each role: the visible set for M and V, and the visible set plus P_Y and P_K for O and C. P_K is marked "Waiting for the owner to approve" (STORY-092). *(UI-mobile: `apps/mobile/test/STORY-058.profile-switcher.test.tsx`; UI-web: `apps/web/test/STORY-058.profile-switcher.test.tsx`)*

## Edge cases
- Empty: a group with only the owner returns one profile.
- Error: a query for a non-existent or hidden id returns 0 rows, not an error that reveals existence.
- Offline: cache scope is narrower (REQ-030, STORY-079); RLS is the server rule.
- Permissions: an account that has joined but not yet saved an adult date of birth sees nothing at all (STORY-100 AC6).
- Older user / Doctor: Doctor Mode shows one profile at a time but reads through the same policies.

## Out of scope
- Per-document visibility (owner decision: not offered). Doctor share links (REQ-103).
- Withdrawing a managed person's consent from the app (slice 4, team lead, 20 Dec 2026): STORY-101. In slice 3 the fixture sets `withdrawn_at` directly.
