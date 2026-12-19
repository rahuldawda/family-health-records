# STORY-085: Sign in with Google on Android and web

- **Role:** any family member.
- **Goal:** sign in with my Google account, the one I already use on my phone.
- **Reason:** REQ-033; owner decision "Google only in the MVP".
- **Linked:** REQ-033, REQ-034
- **Size:** one PR (Supabase Auth Google provider wiring, sign-in screens, session refresh, sign-out).

## Acceptance criteria
1. **Given** the sign-in screen, **then** it shows one "Continue with Google" button and no other sign-in method. *(UI-mobile: `apps/mobile/test/STORY-085.signin-screen.test.tsx`; UI-web: `apps/web/test/STORY-085.signin-screen.test.tsx`)*
2. **Given** an account with a membership, **when** it completes Google sign-in, **then** a Supabase session is created and the app opens Home. End-to-end in CI against local Supabase with a stand-in OpenID Connect provider (OD-019, decided 19 Dec 2026); the owner also checks real Google sign-in by hand each release, outside the automated suite. *(UI-mobile: `e2e/mobile/STORY-085-google-signin.yaml`; UI-web: `e2e/web/STORY-085-google-signin.spec.ts`)*
3. **Given** the user cancels the Google prompt, **then** the app returns to the sign-in screen with no error dialog. *(UI-mobile, UI-web: same e2e files)*
4. **Given** an expired access token, **when** the app is used, **then** the session refreshes silently; if refresh fails, the user is sent to sign-in and the offline cache is kept until they sign out (STORY-080). *(integration: `packages/core/test/STORY-085.session-refresh.test.ts`)*
5. **Given** sign-out on web, **then** the session and any in-memory data are cleared and the back button does not show records. *(UI-web: same e2e file)*
6. **Given** the auth tokens on Android, **then** they are stored in encrypted storage backed by the Keystore, never in plain AsyncStorage, and never logged. *(integration: `apps/mobile/test/STORY-085.token-storage.test.ts`)*

## Edge cases
- Empty: no Google account on the phone: the system prompt offers to add one.
- Error: no network: "You need internet to sign in".
- Offline: already signed-in users still open their cache (STORY-080).
- Permissions: sign-in alone grants nothing; a membership does (STORY-086).
- Older user (Calm Mode): one large button, plain words.
- Doctor: not applicable.

## Out of scope
- Email code, Apple, Facebook, passkeys (REQ-206). Agents never type real credentials; any real-Google check is done by the owner.
