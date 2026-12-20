# ADR-003 addendum: slice 4 consent withdrawal (STORY-101)

Status: **Proposed** (draft by backend-engineer, 20 Dec 2026; the team lead accepts) · Amends ADR-003 · Stories: STORY-101 AC1-11, AC14 · Rules: CONSENT.md 4.1 ·
Migration: `20261220190000_slice4_consent_withdrawal.sql` (PR S4-4) · Not here: the deletion job and its log clean-up (AC12, AC13, S4-10).

## Decision
- **Functions** (SECURITY DEFINER, empty `search_path`, `service_role` only; Edge Functions `withdraw-consent` and `undo-consent-withdrawal` pass the verified account id):
  `withdraw_managed_consent(actor, profile, now)` and `undo_managed_consent_withdrawal(actor, profile, method, attested, now)`; shared checks in `app.managed_consent_target`.
- **Order of checks:** `not_found` (the profile is not in the actor's family: 404, also for another family and unknown ids), `forbidden` (not the owner, a caregiver, or a person
  who recorded a consent for this profile, whatever their role now: 403), `invalid_target` (the profile has a login, so STORY-088 governs; or it has no managed consent; or it is a
  child still waiting for approval, which the owner declines instead). Undo then answers `not_withdrawn` (a live consent exists), `undo_expired` (at or after t + 7 days), `consent_missing`.
  `not_withdrawn` and `undo_expired` are 409.
- **Withdraw:** sets `withdrawn_at = now` on the live record, deletes every unused handover invite for the profile (an unknown token answers `invite_unusable`; its claims go with it),
  writes one entry, all in one transaction. Nothing else changes. A repeat call changes nothing and answers the first withdrawal's dates. The answer is `{undo_until, delete_by,
  backups_gone_by}` = t + 7, + 23, + 30 days (OD-012), computed in the database.
- **Undo:** a new `consent_records` row, same `kind`, `capacity` and `text_version` as the withdrawn one, recorded by the person who undoes it, `granted_at = now`, under the creation
  rules (adult: `oral` or `signed_form` plus attestation; child: `button` plus attestation; the text version must still be published). The old record keeps `withdrawn_at`; the profile row
  is untouched, so a child keeps the owner's approval. The deleted invite is not restored; the owner makes a new one.
- **Activity log:** two new action words, **`consent_withdraw`** and **`consent_undo`** (the check now allows fifteen), and one new column **`consent_record_id uuid`** (no foreign key,
  so the entry outlives the record, like the other ids). An entry holds actor, group, `profile_id`, `consent_record_id`, `at` and the word, nothing else. The STORY-070 AC8 column
  whitelist test must list the new column. S4-10 deletes these entries with the profile (AC13), by `profile_id`.

## Open point for the team lead
STORY-101 AC6 says the caregivers still see a withdrawn profile. The existing rule (STORY-058 cell 14, `app.managed_profile_visible`) shows it only to the owner and the creator
(`managed_by`). A second caregiver who withdraws or must undo cannot see the profile afterwards, though the API still lets them undo. Either AC6 means "the creating caregiver" (no change), or
the policy widens to every caregiver (a change to a protected STORY-058 cell). Not decided here.
