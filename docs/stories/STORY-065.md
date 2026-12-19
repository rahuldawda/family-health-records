# STORY-065: Hand over a managed profile when the person signs up

- **Role:** owner; the father who finally gets a smartphone.
- **Goal:** the father signs up and takes over his existing profile with all its records.
- **Reason:** "Can be handed over when that person signs up" (REQ-024); no records are copied or lost.
- **Linked:** REQ-024, REQ-025, REQ-034
- **Size:** one PR (invite linked to a profile, handover inside `redeem-invite`; contract and pgTAP).

## Acceptance criteria
1. **Given** a managed profile P_X, **when** the owner creates an invite "for P_X", **then** the invite row stores `claim_profile_id` = P_X. Only the owner can do this (STORY-062). *(contract: `backend/supabase/functions/tests/STORY-065.handover.test.ts`)*
2. **Given** that invite, **when** a new Google account claims and redeems it within 7 days (consent first, STORY-067), **then** the new account's membership has own profile = P_X, P_X gets `account_id` = the new account, and no new profile is created. *(contract: same file)*
3. **Given** the handover, **then** every document, lab value, medicine, policy and emergency card on P_X is unchanged (same ids, same `uploaded_by`). *(pgTAP: `backend/supabase/tests/STORY-065_handover.test.sql`)*
4. **Given** the handover, **then** the new account's role is the one the owner chose on the invite, defaulting to member, and `managed_by` is kept as history but no longer grants anything beyond the caregiver's own role. *(pgTAP: same file)*
5. **Given** P_X already has an account, **when** an invite for P_X is created, **then** it is rejected. *(contract: same file)*
6. **Given** a handover invite that is expired or already used, **then** acceptance fails exactly as in STORY-067. *(contract: same file)*
7. **Given** the handover, **then** an `activity_log` entry `handover` is written. *(pgTAP: same file)*
8. **Given** the new user's first launch, **then** they see their existing records, and the offline cache now holds P_X as their own profile (STORY-079). *(UI-mobile: `e2e/mobile/STORY-065-handover.yaml`)*

## Edge cases
- Empty: handing over a profile with no documents works.
- Error: acceptance fails mid-way: the transaction rolls back; P_X stays managed.
- Offline: needs a connection.
- Permissions: only the owner creates handover invites.
- Older user (Calm Mode): the new user is asked to choose Calm Mode at setup (STORY-072).
- Doctor: not applicable.

## Out of scope
- Handover to a person in a different group. Automatic matching by name or phone.
