# STORY-086: Sign-up by invitation only

- **Role:** a stranger who finds the APK; an invited relative.
- **Goal:** nobody gets an account without a valid invite.
- **Reason:** REQ-034 "No account without a valid invite".
- **Linked:** REQ-034, REQ-025, REQ-033
- **Size:** one PR (Before User Created auth hook checking `invite_claims`; contract and pgTAP).

Mechanism (ADR-003): the Before User Created hook (listed for the Free plan on https://supabase.com/docs/guides/auth/auth-hooks, read 19 Dec 2026 by the team lead) allows a new auth user only if a live `invite_claims` row exists for that email (written by `prepare-invite`, STORY-067, after consent).

## Acceptance criteria
1. **Given** a Google identity with no account and no claim, **when** `signInWithIdToken` runs, **then** the hook rejects it, no `auth.users`, `accounts` or membership row is created, and the app shows "This app is invite-only. Ask your family for an invite link". *(contract: `backend/supabase/functions/tests/STORY-086.invite-only.test.ts`)*
2. **Given** a claim for email A, **when** a Google identity with email B signs in, **then** rejected. *(contract: same file)*
3. **Given** a claim created 10 minutes + 1 second ago, **then** rejected; at 10 minutes - 1 second, allowed. *(contract: same file, injected clock)*
4. **Given** an expired, used or unknown invite, **then** `prepare-invite` writes no claim (STORY-067 criteria 4, 5, 7), so the outcome is criterion 1. *(contract: same file)*
5. **Given** a client calls the database directly to insert into `accounts`, `memberships` or `invite_claims`, **then** denied for every authenticated role and for `anon`. *(pgTAP: `backend/supabase/tests/STORY-086_invite_only.test.sql`)*
6. **Given** an existing member signs in again, **then** no claim is needed (the hook only runs for new users). *(contract: same file)*
7. **Given** the hook errors or times out, **then** sign-up fails closed (no user created). *(contract: same file)*
8. **Given** the very first owner of a new family, **then** they are created by an admin bootstrap script run by the owner, not by a public sign-up path. *(integration: `backend/supabase/functions/tests/STORY-086.bootstrap.test.ts`)*
9. **Given** a member, **when** another Google account signs in with the member's email address, or is added to the login from a session of the member, **then** it is refused and gets no session, and the member's login stays as it was; the same Google account with a new address still gets in. A person who moved to a new Google account is switched over by the operator (`docs/ops/NEW_GOOGLE_ACCOUNT.md`). *(contract: `backend/supabase/functions/tests/STORY-086.one-google-account.int.test.ts`; pgTAP: `backend/supabase/tests/STORY-086_one_google_account.test.sql`; the hosted setting: `ops/test/STORY-086.auth-settings.test.ts`)*

## Edge cases
- Empty: not applicable.
- Error: see criterion 7.
- Offline: not applicable.
- Permissions: the check is server-side only; the app's own check is just for messaging.
- Older user (Calm Mode): the invite-only message is plain and offers no further steps that could confuse.
- Doctor: not applicable.

## Out of scope
- Waiting lists, requesting an invite from inside the app.
