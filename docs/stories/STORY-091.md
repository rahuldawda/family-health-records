# STORY-091: Privacy policy and DPDP consent screens in the app and on the web

- **Role:** a new member joining the family.
- **Goal:** understand, before any of my data is stored, that everyone in the family sees every person's reports, and give consent.
- **Reason:** PRD cross-cutting item; DPDP Act (compliance-reviewer owns `docs/compliance/CONSENT.md` and the wording).
- **Linked:** XC-consent, REQ-023 (whole-family visibility), REQ-034, REQ-035
- **Slice:** 2 (PR #11), all criteria; contract `docs/testing/SLICE2_ACCEPTANCE.md`. Updated 20 Dec 2026 to match what slice 2 decided and built. Consent for people without a login (managed adults, children) is slice 3, in STORY-064 and STORY-092.
- **Size:** one PR (privacy policy page on web, in-app policy screen, consent step in the invite flow, `consent_records`, consent check in RLS).

Data (ADR-003, as built in slice 2): one table `consent_records` (`id`, `account_id`, `subject_profile_id` nullable, `kind` in `privacy_notice`, `family_visibility`, `parental`, `managed_adult`, `disclaimer`; `capacity` in `self`, `parent`, `caregiver_on_behalf`; `text_version`, `method` in `button`, `oral`, `signed_form`; `evidence_document_id` nullable, `granted_at`, `withdrawn_at`). `text_version` is `<label>-<8 hex>`, the hex being the SHA-256 prefix of the text file in `docs/compliance/consent-texts/`, and it must be published in `consent_text_versions`. `app.my_group_id()` returns null unless the caller has live `privacy_notice` and `family_visibility` consent, so RLS enforces consent. From slice 3 it also needs a saved adult date of birth (STORY-100).

## Acceptance criteria
1. **Given** the web app, **then** a privacy policy page is reachable without signing in at a stable URL, and the app links to it. *(UI-web: `e2e/web/STORY-091-privacy-policy.spec.ts`)*
2. **Given** an invite link is opened and the invite preview has been shown (STORY-067 steps 1-2), **then** the privacy notice and the family-visibility statement are shown next (CN-1 to CN-4), before Google sign-in and before any profile or account row exists. The statement says in plain words that everyone in the family, including viewers, can see every person and every report (wording per compliance-reviewer). *(UI-mobile: `e2e/mobile/STORY-091-consent.yaml`; UI-web: `e2e/web/STORY-091-consent.spec.ts`; unit: `packages/core/test/STORY-091.consent-flow.test.ts`)*
3. **Given** the consent screens, **then** each needs an explicit action (unticked checkbox plus "I agree"); "Not now" closes the screen and nothing is stored anywhere (no auth user, account, profile, claim or consent row). *(UI-web: same file, checking the database at every step; unit: same consent-flow file; contract: `backend/supabase/functions/tests/STORY-091.no-rows-before-consent.int.test.ts`)* On Android the UI steps are tested, and the "stores nothing" check waits for the decline-only flow `e2e/mobile/STORY-091-decline.yaml` (qa-lead follow-up, SLICE2_ACCEPTANCE section 11).
4. **Given** consent was given, **when** `redeem-invite` runs, **then** it writes two `consent_records` rows (`privacy_notice`, `family_visibility`) with `capacity` = `self`, the `text_version` the user saw, `method` = `button` and `granted_at`, in the same transaction as the account. An unpublished or malformed `text_version`, or a method outside the list, is refused with `consent_missing`. *(pgTAP: `backend/supabase/tests/STORY-091_consent_record.test.sql`, `STORY-067_redeem_invite.test.sql`)*
5. **Given** clients, **then** no client can insert, update or delete `consent_records` except through `withdraw_my_consent()`. That function sets `withdrawn_at` on the caller's own two live rows and nothing else; a second call changes nothing; an owner with other members is refused with `owner_must_transfer` (OD-010). In the app it is labelled "Withdraw consent and delete my account" (slice 2 decision Q5). *(pgTAP: same file)*
6. **Given** an account whose `privacy_notice` or `family_visibility` consent is missing or withdrawn, **then** `app.my_group_id()` returns null, every group-scoped table returns 0 rows and no write is accepted. Other members can no longer read that person's profile. *(pgTAP: same file)*
7. **Given** settings, **then** the policy and the date the user agreed are visible, with a link to delete the account (STORY-088). *(UI-mobile: `apps/mobile/test/STORY-091.consent-settings.test.tsx`; UI-web: `apps/web/test/STORY-091.consent-settings.test.tsx`)*
8. **Slice 2 outcome. Given** a sign-in that never finishes joining, **then** its auth user and claim are removed after 24 hours by `remove-orphan-auth-users`; a user with an `accounts` row is never removed by it; the privacy text says so. *(integration: `backend/supabase/functions/tests/STORY-091.orphan-purge.int.test.ts`)*
9. **Slice 2 outcome. Given** the shipped consent texts, **then** every version in `CONSENT_VERSIONS` has its file and matching hash, and the English catalogue equals the shipped text byte for byte. With release gates on, no `[OPEN` or "owner to fill in" remains. *(unit: `ops/test/STORY-091.release-texts.test.ts`)*

## Edge cases
- Empty: not applicable.
- Error: redeem fails after consent: no account, profile, membership or consent row is stored (the auth user from Google sign-in follows AC8); the user repeats the flow from the link.
- Offline: joining needs a connection.
- Permissions: every role must consent.
- Older user: short sentences, and the screen reader reads the whole statement. The consent screens come before a look is chosen, so they use the **Standard** scale (body 18 sp, 56 dp main buttons; OD-023, 20 Dec 2026), not the Calm scale.
- Doctor: not applicable.

## Out of scope
- Consent for profiles without a login: under-18 (STORY-092) and managed adults (STORY-064).
- Whether a new policy version forces re-consent (OPEN with compliance-reviewer; a skipped placeholder in the pgTAP file marks the place).
