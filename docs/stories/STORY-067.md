# STORY-067: Accept an invite: expires after 7 days and works once

- **Role:** the invited sister opening the link.
- **Goal:** join the family by tapping the link or scanning the QR code.
- **Reason:** "Invite expires after 7 days and works once" (REQ-025).
- **Linked:** REQ-025, REQ-034, REQ-033, XC-consent
- **Size:** one PR (Edge Functions `prepare-invite` and `redeem-invite`, `invite_claims`, verified App Link on Android, web route).

Flow (ADR-003, claim then sign-in): 1 open link (token in the URL fragment) -> 2 `invite-preview(token)` (pre-auth, rate-limited) -> 3 consent screens (STORY-091; nothing stored, "Not now" closes the screen) -> 4 Google sign-in on the device (ID token) -> 5 `prepare-invite(token, google_id_token)` verifies both and writes an `invite_claims` row (email, invite, valid 10 minutes) -> `signInWithIdToken` -> 6 the Before User Created hook allows only emails with a live claim (STORY-086) -> 7 `redeem-invite` creates the account, own profile (unless handover), membership and consent records in one transaction and marks the invite used.

## Acceptance criteria
1. **Given** a valid invite, **when** the invitee opens the link, **then** the invite preview is shown, then the consent screens, before Google sign-in; until consent is given and the claim is made, no auth user, `accounts`, `profiles`, `memberships` or `invite_claims` row exists until consent is given. *(contract: `backend/supabase/functions/tests/STORY-067.accept-invite.test.ts`; UI-mobile: `e2e/mobile/STORY-067-accept-invite.yaml`)*
2. **Given** consent given and a Google ID token, **when** `prepare-invite` is called with a valid token, **then** it verifies the ID token and the invite and writes one `invite_claims` row for that email expiring 10 minutes later; with an invalid ID token it writes nothing. *(contract: same file)*
3. **Given** a live claim, **when** sign-in completes and `redeem-invite` runs, **then** in one transaction it creates the account, the own profile (or links the claimed profile, STORY-065), the membership with the invite's role, and the `privacy_notice` and `family_visibility` consent records with the text versions the user accepted, and sets the invite's `used_at`. *(contract: same file; pgTAP: `backend/supabase/tests/STORY-067_redeem_invite.test.sql`)*
4. **Given** an invite created at time t, **when** `prepare-invite` is called at t + 7 days - 1 second, **then** it works; **at** t + 7 days + 1 second, **then** it fails with "This invite has expired; ask for a new one" and writes no claim. *(contract: same file, with an injected clock)*
5. **Given** an invite already used, **when** anyone calls `prepare-invite` or `redeem-invite` with it, **then** it fails with "This invite has already been used". *(contract: same file)*
6. **Given** two redeem requests for one invite at the same moment, **then** exactly one succeeds. *(contract: same file)*
7. **Given** a token that matches no hash, **then** it fails with the generic "This invite can't be used" (no hint whether it existed). *(contract: same file)*
8. **Given** a claim older than 10 minutes, **then** `redeem-invite` refuses it and the user starts again from the link. *(contract: same file)*
9. **Given** an already signed-in account with a membership (one group per person), **when** it tries to redeem an invite, **then** it fails with "You're already in a family". *(contract: same file)*
10. **Given** the Android app installed, **when** the link is opened from WhatsApp, **then** the verified App Link opens the app at the invite screen; the in-app QR scanner does the same. *(UI-mobile: `e2e/mobile/STORY-067-accept-invite.yaml`)*
11. **Given** the web app, **when** the link is opened, **then** the same order (preview, consent, Google, claim, hook, redeem) lands the user in the family. *(UI-web: `e2e/web/STORY-067-accept-invite.spec.ts`)*
12. **Given** redemption, **then** an `activity_log` entry `join` is written. *(pgTAP: same file)*
13. **Given** the invite token, **then** it never appears in server logs: it travels in the URL fragment and the functions do not log it. *(contract: same file)*
14. **Given** a valid token, **when** `invite-preview` is called without a session, **then** the response holds exactly three fields: the family's display name, the inviter's first name and the member count; no member names, emails, roles, profile data or ids. *(contract: `backend/supabase/functions/tests/STORY-067.invite-preview.test.ts`, asserting the exact key set)*
15. **Given** an expired, used or unknown token, **then** `invite-preview` returns one identical generic error for all three (same status and body). *(contract: same preview file)*
16. **Given** repeated calls, **then** `invite-preview` is rate-limited per IP and per token: calls over the configured limit get 429 and no data. *(contract: same preview file)*
17. **Given** `invite-preview` is called, **then** it writes no row and does not mark the invite used. *(contract: same preview file)*

## Edge cases
- Empty: not applicable.
- Error: network failure after the claim: retrying within 10 minutes works; the invite stays unused until redeem succeeds.
- Offline: the invite screen says a connection is needed.
- Permissions: anyone holding a valid link can claim; the role comes from the invite, not the client.
- Older user (Calm Mode): one large "Join" button and the inviter's name.
- Doctor: not applicable.

## Out of scope
- Joining a second family (REQ-207).
