# STORY-091: Privacy policy and DPDP consent screens in the app and on the web

- **Role:** a new member joining the family.
- **Goal:** understand, before any of my data is stored, that everyone in the family sees every person's reports, and give consent.
- **Reason:** PRD cross-cutting item; DPDP Act (compliance-reviewer owns `docs/compliance/CONSENT.md` and the wording).
- **Linked:** XC-consent, REQ-023 (whole-family visibility), REQ-034, REQ-035
- **Size:** one PR (privacy policy page on web, in-app policy screen, consent step in the invite flow, `consent_records`, consent check in RLS).

Data (ADR-003): one table `consent_records` (`id`, `account_id`, `subject_profile_id` nullable, `kind` in `privacy_notice`, `family_visibility`, `parental`, `managed_adult`; `capacity` in `self`, `parent`, `caregiver_on_behalf`; `text_version`, `method`, `evidence_document_id` nullable, `granted_at`, `withdrawn_at`). `app.my_group_id()` returns null unless the caller has live `privacy_notice` and `family_visibility` consent, so RLS enforces consent.

## Acceptance criteria
1. **Given** the web app, **then** a privacy policy page is reachable without signing in at a stable URL, and the app links to it. *(UI-web: `e2e/web/STORY-091-privacy-policy.spec.ts`)*
2. **Given** an invite link is opened and the invite preview has been shown (STORY-067 steps 1-2), **then** the privacy notice and the family-visibility statement are shown next, before Google sign-in and before any profile or account row exists; the statement says in plain words that everyone in the family, including viewers, can see every person and every report (wording per compliance-reviewer). *(UI-mobile: `e2e/mobile/STORY-091-consent.yaml`; UI-web: `e2e/web/STORY-091-consent.spec.ts`)*
3. **Given** the consent screens, **then** each needs an explicit action (unticked checkbox plus "I agree"); "Not now" closes the screen and nothing is stored anywhere (no auth user, account, profile, claim or consent row). *(UI-mobile, UI-web: same files; contract: `backend/supabase/functions/tests/STORY-091.no-rows-before-consent.test.ts`)*
4. **Given** consent was given, **when** `redeem-invite` runs, **then** it writes two `consent_records` rows (`privacy_notice`, `family_visibility`) with `capacity` = `self`, the `text_version` the user saw, `method` and `granted_at`, in the same transaction as the account. *(pgTAP: `backend/supabase/tests/STORY-091_consent_record.test.sql`)*
5. **Given** clients, **then** they cannot update or delete `consent_records` except through `withdraw_my_consent()` (which sets `withdrawn_at` on the caller's own two live rows and nothing else). *(pgTAP: same file)*
6. **Given** an account whose `privacy_notice` or `family_visibility` consent is missing or withdrawn, **then** `app.my_group_id()` returns null, every group-scoped table returns 0 rows and no write is accepted. *(pgTAP: same file)*
7. **Given** settings, **then** the policy and the date the user agreed are visible, with a link to delete the account (STORY-088). *(UI-mobile: `apps/mobile/test/STORY-091.consent-settings.test.tsx`; UI-web: `apps/web/test/STORY-091.consent-settings.test.tsx`)*

## Edge cases
- Empty: not applicable.
- Error: redeem fails after consent: nothing is stored; the user repeats the flow from the link.
- Offline: joining needs a connection.
- Permissions: every role must consent.
- Older user (Calm Mode): large text, short sentences; screen reader reads the whole statement.
- Doctor: not applicable.

## Out of scope
- Consent for under-18 profiles (STORY-092). Whether a new policy version forces re-consent, and the withdrawal path (compliance-reviewer).
