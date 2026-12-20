# STORY-085: Sign in with Google on Android and web

- **Role:** any family member.
- **Goal:** sign in with my Google account, the one I already use on my phone.
- **Reason:** REQ-033; owner decision "Google only in the MVP".
- **Linked:** REQ-033, REQ-034
- **Slice:** 2 (PR #11), all criteria; contract `docs/testing/SLICE2_ACCEPTANCE.md`. Updated 20 Dec 2026 to match what slice 2 decided and built.
- **Size:** one PR (Supabase Auth Google provider wiring, sign-in screens, session refresh, sign-out).

## Acceptance criteria
1. **Given** the sign-in screen, **then** it shows one "Continue with Google" button and no other sign-in method. *(UI-mobile: `apps/mobile/test/STORY-085.signin-screen.test.tsx`; UI-web: `apps/web/test/STORY-085.signin-screen.test.tsx`; both e2e files below)*
2. **Given** an account with a membership, **when** it completes Google sign-in, **then** a Supabase session is created and the app opens Home. End-to-end in CI against local Supabase with a stand-in OpenID Connect provider running as the Google issuer (OD-019); the owner also checks real Google sign-in by hand each release, outside the automated suite (release gate G17). On Android, sign-in goes through the project's own Credential Manager module. *(UI-mobile: `e2e/mobile/STORY-085-google-signin.yaml`; UI-web: `e2e/web/STORY-085-google-signin.spec.ts`; integration: `backend/supabase/functions/tests/STORY-085.standin-signin.int.test.ts`; unit: `packages/core/test/STORY-085.signin-flow.test.ts`)*
3. **Given** the user cancels the Google prompt, **then** the app returns to the sign-in screen with no error dialog. *(unit: same signin-flow file; UI-mobile, UI-web: same e2e files)*
4. **Given** an expired access token, **when** the app is used, **then** the session refreshes silently, with exactly one refresh even for concurrent callers. **If the server refuses the refresh**, the saved copy on the phone is wiped and the user goes to sign-in. **If the refresh fails for lack of network**, the session and the saved copy are both kept and the refresh is retried later. (Slice 2 decision, ADR-006 item 6; this replaces "the cache is kept until sign-out".) *(unit: `packages/core/test/STORY-085.session-refresh.test.ts`)*
5. **Given** sign-out on web or Android, **then** the refresh token is revoked (best effort), the session and any in-memory data are cleared, the saved copy is wiped even when offline, and the back button does not show records. Afterwards the old refresh token is refused by the server. *(unit: same session-refresh file; UI-web: `e2e/web/STORY-085-google-signin.spec.ts`)*
6. **Given** the auth tokens on Android, **then** they are stored in encrypted storage backed by the Keystore, never in plain AsyncStorage, and never logged. *(unit: `apps/mobile/test/STORY-085.token-storage.test.ts`)*
7. **Slice 2 outcome. Given** a sign-in attempt, **then** the app makes a new random nonce of at least 128 bits, gives Google only its SHA-256 hex, and sends the raw nonce to Supabase Auth and `prepare-invite`. The nonce is never logged and never returned. *(unit: `packages/core/test/STORY-085.google-nonce.test.ts`, `apps/mobile/test/STORY-085.google-adapter.test.ts`, `apps/web/test/STORY-085.google-adapter.test.ts`)*
8. **Slice 2 outcome. Given** any build, **then** the stand-in provider and its switches appear only in test builds and CI. A test-only signing-key override is accepted only for a loopback or private address. *(unit: `ops/test/STORY-085.standin-not-in-prod.test.ts`, `packages/core/test/STORY-085.oidc-override.test.ts`)*

## Edge cases
- Empty: no Google account on the phone: the system prompt offers to add one.
- Error: no network: "You need internet to sign in".
- Offline: already signed-in users still open their saved copy (STORY-080).
- Permissions: sign-in alone grants nothing; a membership does (STORY-086), and from slice 3 a saved adult date of birth too (STORY-100).
- Older user: one button, plain words, at the **Standard** scale (body 18 sp, 56 dp main button). Sign-in comes before anyone has chosen a look (OD-023, 20 Dec 2026).
- Doctor: not applicable.

## Out of scope
- Email code, Apple, Facebook, passkeys (REQ-206). Agents never type real credentials; any real-Google check is done by the owner.
