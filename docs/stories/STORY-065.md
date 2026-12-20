# STORY-065: Hand over a managed profile when the person signs up

- **Role:** owner; the father who finally gets a smartphone.
- **Goal:** the father signs up and takes over his existing profile with all its records.
- **Reason:** "Can be handed over when that person signs up" (REQ-024); no records are copied or lost.
- **Linked:** REQ-024, REQ-025, REQ-034, XC-parental-consent (CONSENT.md 4.2)
- **Slice:** 3, PR 5 (team lead, 20 Dec 2026). Slice 2 already built the redeem side: `redeem_invite` links `claim_profile_id` and refuses a profile that already has an account or is in another family (`handover_invalid`, pinned in `STORY-067_redeem_invite.test.sql`). This story adds handover invites (through STORY-066's `create-invite`), the under-18 refusal and the activity entry.
- **Size:** one PR (handover option in `create-invite`, under-18 checks; contract and pgTAP).

## Acceptance criteria
1. **Given** a managed adult P_X, **when** the owner creates an invite "for P_X", **then** the invite row stores `claim_profile_id` = P_X. Only the owner can do this (STORY-066 cells 8-12). *(contract: `backend/supabase/functions/tests/STORY-065.handover.int.test.ts`)*
2. **Given** that invite, **when** a new Google account claims and redeems it within 7 days (consent first, STORY-067), **then** the new account's membership has own profile = P_X, P_X gets `account_id` = the new account, and no new profile is created. *(contract: same file; slice 2 pgTAP already covers the database side)*
3. **Given** the handover, **then** the profile id and every row that points to it are unchanged. In slice 3 that means `consent_records` and `activity_log`; from slice 4 the check also covers documents, lab values, medicines, policies and emergency cards (same ids, same `uploaded_by`). *(pgTAP: `backend/supabase/tests/STORY-065_handover.test.sql`)*
4. **Given** the handover, **then** the new account's role is the one the owner chose on the invite. `managed_by` is kept as history but grants nothing beyond the caregiver's own role. *(pgTAP: same file)*
5. **Given** P_X already has an account, **when** a handover invite for P_X is created, **then** it is refused. *(contract: same file)*
6. **Given** a handover invite that is expired or already used, **then** acceptance fails exactly as in STORY-067. *(contract: same file)*
7. **Given** the handover, **then** one `activity_log` entry `handover` is written, holding ids only (STORY-070 AC12). *(pgTAP: same file)*
8. **Given** the new user's first launch, **then** FS-1 shows the profile's saved name and date of birth to confirm (STORY-100 AC11; S3-Q3, team lead, 20 Dec 2026), and then their existing profile. *(UI-mobile: `e2e/mobile/STORY-065-handover.yaml`)* That the offline cache then holds P_X as their own profile is tested when the offline cache is built (STORY-079, not in slice 3).
9. **Under 18 (CONSENT.md 4.2). Given** a managed profile whose date of birth is under 18 today, **when** the owner tries to create a handover invite for it, **then** it is refused and no invite row is written. **Given** a handover invite created earlier for a profile that is now found to be under 18 at redeem time (for example because its date of birth was edited), **then** `redeem-invite` refuses it, no account is created, and the profile stays managed. *(contract: same file; pgTAP: same file)*
10. **Given** the handover picker in SI-7, **then** it lists only managed adults with no account; child profiles are not offered. *(UI-mobile: `apps/mobile/test/STORY-066.invite-screen.test.tsx`; UI-web: `apps/web/test/STORY-066.invite-screen.test.tsx`)*

## Edge cases
- Empty: handing over a profile with no documents works.
- Error: acceptance fails mid-way: the transaction rolls back and P_X stays managed.
- Offline: needs a connection.
- Permissions: only the owner creates handover invites.
- Older user (Calm Mode): the new user meets Standard sizes until they choose a look (OD-023); choosing Calm is STORY-072 (slice 4).
- Doctor: not applicable.

## Out of scope
- Handover to a person in a different group. Automatic matching by name or phone.
- What happens to the earlier `managed_adult` consent record after handover (the person now gives their own consent at join; CONSENT.md does not say the old record changes).
