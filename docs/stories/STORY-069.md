# STORY-069: Owner removes a member

- **Role:** owner.
- **Goal:** remove someone from the family group.
- **Reason:** the role matrix gives the owner "remove members"; a removed person must lose access at once.
- **Linked:** REQ-023, REQ-025, REQ-030
- **Size:** one PR (remove-member Edge Function; contract and pgTAP).

## Acceptance criteria
1. **Given** the owner removes M, **then** M's G1 membership ends and M's next request for any G1 row returns 0 rows (STORY-058 cell 12). *(pgTAP: `backend/supabase/tests/STORY-069_remove_member.test.sql`)*
2. **Given** M was signed in on a phone, **when** the app next syncs, **then** it is told the membership ended, signs M out of the group view and wipes the encrypted cache (STORY-080). *(integration: `apps/mobile/test/STORY-069.removed-member-wipe.test.ts`)*
3. **Given** the owner tries to remove themself, **then** refused. *(contract: `backend/supabase/functions/tests/STORY-069.remove-member.test.ts`)*
4. **Given** removal, **then** an `activity_log` entry "<name> was removed" is written. *(pgTAP: same file)*
5. **Given** removal, **then** M's profile and documents are handled the same way as an approved leave (STORY-068) - working assumption, pending Q15. *(pgTAP: same file)*
6. **Given** a caregiver, member or viewer, **then** removal is denied (STORY-062 cells 6-8). *(contract: same file)*

## Edge cases
- Error: failure leaves the membership in place.
- Offline: an offline phone keeps the cache until it next connects; the app lock still protects it (noted risk for the threat model).
- Older user / Doctor: not applicable.

## Out of scope
- Blocking a removed Google account from being invited again.
