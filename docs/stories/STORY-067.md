# STORY-067: Accept an invite: expires after 7 days and works once

- **Role:** the invited sister opening the link.
- **Goal:** join the family by tapping the link, or by scanning the QR code with the phone's own camera app (a scanner inside the app is v1.1, OD-042).
- **Reason:** "Invite expires after 7 days and works once" (REQ-025).
- **Linked:** REQ-025, REQ-034, REQ-033, XC-consent
- **Slice:** 2 (PR #11) for AC1-9, AC11 and AC13-17; contract `docs/testing/SLICE2_ACCEPTANCE.md`. **AC12 is slice 3**, PR 1, with STORY-070. AC10 is slice 10 (S3-Q5, team lead, 20 Dec 2026).
- **Release:** v1, except the scanner inside the app, which is v1.1 (OD-042, owner, 25 Dec 2026).
- **Size:** one PR (Edge Functions `invite-preview`, `prepare-invite` and `redeem-invite`, `invite_claims`, web route `/join`; verified App Link later).

Flow (ADR-003, claim then sign-in; as built in slice 2): 1 open link `/join#t=<token>` (token in the URL fragment) -> 2 `invite-preview(token)` (pre-auth, rate-limited) -> 3 consent screens CN-1 to CN-4 (STORY-091; nothing stored, "Not now" closes the screen) -> 4 Google sign-in on the device (ID token with the hashed nonce) -> 5 `prepare-invite(token, google_id_token, nonce)` checks the body, then the ID token, then the invite, and writes an `invite_claims` row (email, Google subject `google_sub`, invite, valid 10 minutes) -> `signInWithIdToken` -> 6 the Before User Created hook allows only an email with a live claim whose `google_sub` matches (STORY-086) -> 7 `redeem-invite` takes the account and email only from the verified session and creates the account, own profile (unless handover), membership and consent records in one transaction, and marks the invite used -> 8 (slice 3) FS-1 "About you" (STORY-100): no family data until an adult date of birth is saved.

## Acceptance criteria
1. **Given** a valid invite, **when** the invitee opens the link, **then** the invite preview is shown, then the consent screens, before Google sign-in. Until consent is given and the claim is made, no auth user, `accounts`, `profiles`, `memberships`, `invite_claims` or `consent_records` row exists. Google sign-in, which comes after consent, creates an auth user; if the join never completes, that user and its claim are removed after 24 hours (slice 2 decision; DATA_INVENTORY row 26). *(contract: `backend/supabase/functions/tests/STORY-067.accept-invite.int.test.ts`, `STORY-091.no-rows-before-consent.int.test.ts`; UI-web: `e2e/web/STORY-067-accept-invite.spec.ts`; UI-mobile: `e2e/mobile/STORY-067-accept-invite.yaml`)*
2. **Given** consent given and a Google ID token, **when** `prepare-invite` is called with a valid token, **then** it verifies the ID token (signature, issuer, audience, expiry, verified email, nonce) and the invite, and writes one `invite_claims` row for that email and Google subject, expiring 10 minutes later. Any ID token problem gives 401 `id_token_invalid` and writes nothing. *(contract: same file)*
3. **Given** a live claim, **when** sign-in completes and `redeem-invite` runs, **then** in one transaction it creates the account, the own profile (or links the claimed profile, STORY-065), the membership with the invite's role, and the `privacy_notice` and `family_visibility` consent records with the text versions the user accepted, and sets the invite's `used_at`. *(contract: same file; pgTAP: `backend/supabase/tests/STORY-067_redeem_invite.test.sql`)*
4. **Given** an invite created at time t, **when** `prepare-invite` is called at t + 7 days - 1 second, **then** it works; **at** t + 7 days + 1 second, **then** it fails with "This invite has expired; ask for a new one" and writes no claim. *(contract: same file, with an injected clock; the 7-day length is set at creation by STORY-066)*
5. **Given** an invite already used, **when** anyone calls `prepare-invite` or `redeem-invite` with it, **then** it fails with "This invite has already been used". *(contract: same file)*
6. **Given** two redeem requests for one invite at the same moment, **then** exactly one succeeds. *(contract: same file)*
7. **Given** a token that matches no hash, **then** it fails with the generic "This invite can't be used" (no hint whether it existed). *(contract: same file)*
8. **Given** a claim older than 10 minutes, **then** `redeem-invite` refuses it and the user starts again from the link. *(contract: same file)*
9. **Given** an already signed-in account with a membership (one group per person), **when** it tries to redeem an invite, **then** it fails with "You're already in a family". *(contract: same file)*
10. **Given** the Android app installed, **when** the link is opened from WhatsApp, **then** the verified App Link opens the app at the invite screen. **(Slice 10, v1.)** *(unit: `apps/mobile/test/STORY-067.app-link.test.ts`, `ops/test/STORY-067.release-app-link.test.ts`. By hand, on the signed release APK and a real phone: Android shows the host as verified, and a link tapped in WhatsApp opens the invite screen; ADR-013, "Left for release", step 4. The flow `e2e/mobile/STORY-067-accept-invite.yaml` opens the link on a debug build, so it does not prove this.)*
    - **What v1 still waits for:** the package id of OD-043 in `app.config.ts`; a step in `deploy-web.yml` that publishes `/.well-known/assetlinks.json` (ADR-013, step 3; not there yet); the web address and the signing key from the owner, as the repository variables `WEB_ORIGIN` and `ANDROID_APP_LINK_CERT_SHA256`; then the check by hand.
    - **v1.1 part (OD-042):** the QR scanner inside the app opens the same invite screen. In v1 the phone's own camera app reads the same code. The branch `feat/story-067-invite-scanner` is kept for v1.1 and is not merged for v1.
11. **Given** the web app, **when** the link is opened, **then** the same order (preview, consent, Google, claim, hook, redeem) lands the user in the family. From slice 3, "lands in the family" means FS-1 first (STORY-100). *(UI-web: `e2e/web/STORY-067-accept-invite.spec.ts`)*
12. **(Slice 3.) Given** redemption, **then** one `activity_log` entry `join` is written in the same transaction, holding ids only: the new account, the group and the invite. No email or name (STORY-070 AC12). *(pgTAP: `backend/supabase/tests/STORY-067_join_activity.test.sql`, a new slice 3 file; the protected slice 2 redeem-invite file is not changed for this)*
13. **Given** the invite token, **then** it never appears in server logs: it travels in the URL fragment and the functions do not log it. *(contract: `STORY-067.no-token-in-logs.int.test.ts`; unit: `packages/core/test/STORY-067.invite-link.test.ts`)*
14. **Given** a valid token, **when** `invite-preview` is called without a session, **then** the response holds exactly three fields: the family's display name, the inviter's first name and the member count. No member names, emails, roles, profile data or ids. *(contract: `backend/supabase/functions/tests/STORY-067.invite-preview.int.test.ts`, asserting the exact key set)*
15. **Given** an expired, used or unknown token, **then** `invite-preview` returns one identical generic error for all three (same status and body). *(contract: same preview file)*
16. **Given** repeated calls, **then** `invite-preview` is rate-limited per IP and per token: calls over the configured limit get 429 and no data. The limit values are still open with the backend-engineer. *(contract: same preview file)*
17. **Given** `invite-preview` is called, **then** it writes no row and does not mark the invite used. *(contract: same preview file)*

## Edge cases
- Empty: not applicable.
- Error: network failure after the claim: retrying within 10 minutes works; the invite stays unused until redeem succeeds.
- Offline: the invite screen says a connection is needed.
- Permissions: anyone holding a valid link can claim; the role comes from the invite, not the client.
- Older user: one "Join" button and the inviter's name, at the **Standard** scale (body 18 sp, 56 dp main button), because no look has been chosen yet (OD-023, 20 Dec 2026). Calm sizes start only after Calm is chosen (STORY-072).
- Doctor: not applicable.
- Under 18: a person who joins and then gives a date of birth under 18 is removed at FS-1 (STORY-100 AC8). The invite is then used, with the reason `under_18`.

## Out of scope
- Joining a second family (REQ-207).
- In v1: the QR scanner inside the app (v1.1 part of AC10, OD-042).
