# ADR-003 addendum: slice 4 consent withdrawal (STORY-101)

Status: **Proposed** (draft by backend-engineer, 20 Dec 2026; the team lead accepts) · Amends ADR-003 · Stories: STORY-101 AC1-11, AC14 · Rules: CONSENT.md 4.1 ·
Migration: `20261221040000_slice4_consent_withdrawal.sql` (PR S4-4) · Not here: the deletion job and its log clean-up (AC12, AC13, S4-10).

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

## Decided (team lead, 20 Dec 2026)
A withdrawn profile stays visible only to the owner and its creator (`managed_by`; STORY-058 cell 14 unchanged). The owner, any caregiver, or whoever recorded the consent may **withdraw**.
**Undo is limited to the owner and the creator**, so nobody undoes what they cannot see; any other caller gets `forbidden`. STORY-101 AC6 reads "the caregivers" as the creating caregiver.

## Security review of PR #19 (20 Dec 2026): H2, L15 to L18
- **H2, no handover of a withdrawn profile.** `create_invite` (claim branch) answers `handover_invalid` and `redeem_invite` (claim branch) answers `invite_unusable` when the profile's managed consent is withdrawn
  (helper `app.managed_consent_live`, migration `20261221040300`; nobody can execute it). "Live" here means: the profile has no managed record at all (the bootstrap founder's pre-made profile, STORY-086 AC8),
  or it has a live `managed_adult` or `parental` record. A child still waiting for approval is not blocked here; the `under_18` check answers it.
  **S4-10 must pick the profiles to delete by their withdrawn consent (a `managed_adult` or `parental` record with `withdrawn_at` set and none live), not by `account_id is null`.** If a profile with a withdrawn consent
  has an account anyway (it was handed over some other way), do not skip it silently: log the count only.
- **L15.** The withdrawal sets `withdrawn_at = greatest(p_now, granted_at)`, so the check constraint can never fire with a whole row in the error. Undo records `granted_at = greatest(p_now, the withdrawn record's withdrawn_at)`.
- **L16.** 20 withdrawals and 20 undos an hour per account (`rate_limit_hit`, keys `consent_withdraw:` and `consent_undo:`), checked after every other check; over the limit the function raises `rate_limited` (429).
- **L17 (not adopted).** Hiding every entry about a profile the reader cannot see would contradict STORY-071 AC5, which shows such an entry without the person's name. The approved story wins (team lead, 20 Dec 2026): the nameless rendering protects the name. Only `consent_withdraw` and `consent_undo` entries are restricted (H1: owner and creator). Security's condition: entries with a `document_id` (S4-7, S4-8) stay ids-only, and the activity screen never resolves a name from cached or offline data.
- **L18 (decided).** Undo is allowed for the owner, or for the profile's creator only while they are owner or caregiver. A creator demoted to member or viewer still sees the profile (STORY-058 cell 14) but gets `forbidden` on undo.
