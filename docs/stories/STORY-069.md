# STORY-069: Owner removes a member

- **Role:** owner.
- **Goal:** remove someone from the family group.
- **Reason:** the role matrix gives the owner "remove members"; a removed person must lose access at once.
- **Linked:** REQ-023, REQ-025, REQ-030
- **Slice:** moved to slice 4 (team lead, 20 Dec 2026): removal is handled like an approved leave (STORY-068), which moves documents that arrive in slice 4. Built in PR S4-6, reusing the move of PR S4-5, with STORY-058 cell 12. A removed member's own profile, including one they took over by handover, goes with the person like a leave (S4-Q4, team lead, 20 Dec 2026).
- **Size:** one PR (remove-member Edge Function; contract and pgTAP).

## Acceptance criteria
1. **Given** the owner removes M, **then** M's G1 membership ends and M's next request for any G1 row returns 0 rows (STORY-058 cell 12). *(pgTAP: `backend/supabase/tests/STORY-069_remove_member.test.sql`)*
2. **Given** M was signed in on a phone, **when** the app next syncs, **then** it is told the membership ended, signs M out of the group view and wipes the encrypted cache (STORY-080). The offline cache (STORY-079, STORY-080) is not built yet, so in slice 4 the test checks the sign-out and the wipe of what the app stores at that time (the session); the cache part is tested with STORY-080 AC5. *(integration: `apps/mobile/test/STORY-069.removed-member-wipe.test.ts`)*
3. **Given** the owner tries to remove themself, **then** refused. *(contract: `backend/supabase/functions/tests/STORY-069.remove-member.int.test.ts`)*
4. **Given** removal, **then** an `activity_log` entry "<name> was removed" is written. *(pgTAP: same file)*
5. **Given** removal, **then** M's profile and documents are handled the same way as an approved leave (STORY-068) - working assumption, pending Q15. *(pgTAP: same file)*
6. **Given** a caregiver, member or viewer, **then** removal is denied (cells 8-10 below). *(contract: same file)*

### Matrix cells: Remove (moved from STORY-062 by A9, 20 Dec 2026)
pgTAP: `backend/supabase/tests/STORY-069_remove_member.test.sql`. Contract: `backend/supabase/functions/tests/STORY-069.remove-member.int.test.ts`. Fixture: STORY-058.
| # | Cell | Expected |
| --- | --- | --- |
| 7 | Remove - Owner (removes M) | allowed |
| 8 | Remove - Caregiver (removes M) | denied (403) |
| 9 | Remove - Member (removes V) | denied (403) |
| 10 | Remove - Viewer (removes M) | denied (403) |
| 11 | Cross-group: O removes M2; C, M, V remove M2; O2 removes M | denied with 404 |
| 12 | Audit | an allowed removal writes a `remove` entry, ids only (STORY-070 AC12) |

## Edge cases
- Error: failure leaves the membership in place.
- Offline: an offline phone keeps the cache until it next connects; the app lock still protects it (noted risk for the threat model).
- Older user / Doctor: not applicable.

## Out of scope
- Blocking a removed Google account from being invited again.
