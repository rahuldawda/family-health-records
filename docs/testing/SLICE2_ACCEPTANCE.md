# Slice 2 acceptance contract (Google sign-in, invite-only sign-up, app lock, consent)

Owner: qa-lead. Status: tests written, all failing because the code does not exist yet (19 Dec 2026). Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit the tests: ask qa-lead and the team lead.
Stories: STORY-085 (all 6 criteria), STORY-086 (all 8), STORY-067 (16 of 17), STORY-078 (AC1-AC7 and the lock rules of AC8-AC11), STORY-091 (all 7), plus the stand-in provider (OD-019).

## 0. How to read the facts in this slice
**Official documentation was not reachable from the QA sandbox on 19 Dec 2026** (`supabase.com` and `docs.expo.dev` do not resolve from this session's network; the same hosts are blocked for `WebFetch`). So every statement below about Supabase Auth, expo modules or Maestro is either already in the repo's ADR-003, THREAT_MODEL (read by the team lead on 19 Dec 2026) or marked **UNVERIFIED** and collected in section 9. A test that depends on an unverified fact says so in its header comment. Nothing was invented as fact; where I had to choose a name or shape, it is labelled "contract (our design)".

## 1. Conventions
- Plain `*.test.ts(x)` need no network and no Docker (CI job `unit`). `*.int.test.ts` need `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`). pgTAP files run with `supabase test db` (job `db`). Playwright specs run in `web-e2e`, Maestro flows in `android`.
- Env for integration and e2e: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (the helpers throw if unset), `SUPABASE_DB_URL` (default local), `STANDIN_URL` (default `http://127.0.0.1:54990`), `FUNCTIONS_LOG_FILE` (section 5).
- Every test name carries its STORY id. Integration test files are named `STORY-xxx.<topic>.int.test.ts` (the story files list `.test.ts`; the `.int` suffix is how `vitest.int.config.ts` and the unit config tell them apart, as in slice 1).
- Test support code is protected with the tests (list in section 10): `e2e/support/*`, `e2e/web/support/app.ts`, `backend/supabase/functions/tests/helpers/flow.ts`, `apps/mobile/test/helpers/rn-stub.tsx`.
- Infra I added so the tests can run, which the team lead may change without asking me: `apps/mobile/vitest.config.ts` (react-dom alias, see 8), `workers: 1` in `apps/web/playwright.config.ts` (the slice 2 specs share one database and reset it per test, so projects run one at a time; cost: the three browsers no longer run in parallel).
- CI wiring that is devops-release's to write is listed in section 7; `ops/test/STORY-085.standin-not-in-prod.test.ts` fails until it is done.

## 2. Criterion to test map
`D` = deferred, see section 11.

### STORY-085 Sign in with Google
| AC | Test |
| --- | --- |
| 1 one "Continue with Google", no other method | `apps/mobile/test/STORY-085.signin-screen.test.tsx`, `apps/web/test/STORY-085.signin-screen.test.tsx`, `e2e/web/STORY-085-google-signin.spec.ts` (AC1, with axe), `e2e/mobile/STORY-085-google-signin.yaml` |
| 2 session created, app opens Home (stand-in, OD-019) | `backend/supabase/functions/tests/STORY-085.standin-signin.int.test.ts` (the spike: Supabase Auth accepts the stand-in's tokens and rejects wrong audience, expired, wrong issuer, bad signature, wrong nonce), `packages/core/test/STORY-085.signin-flow.test.ts`, `e2e/web/STORY-085-google-signin.spec.ts`, `e2e/mobile/STORY-085-google-signin.yaml`, harness self-test `ops/test/STORY-085.standin-oidc.test.ts` |
| 3 cancel returns to sign-in, no error dialog | `packages/core/test/STORY-085.signin-flow.test.ts`, screen tests (cancelled looks identical to idle), both e2e files |
| 4 silent refresh; if it fails go to sign-in, cache kept until sign-out | `packages/core/test/STORY-085.session-refresh.test.ts` (incl. single-flight, network failure is not a sign-out, no wipe on refusal), `STORY-085.standin-signin.int.test.ts` (refresh token works against the real server) |
| 5 web sign-out clears session; Back shows no records | `e2e/web/STORY-085-google-signin.spec.ts` |
| 6 tokens in Keystore-backed storage, never AsyncStorage, never logged | `apps/mobile/test/STORY-085.token-storage.test.ts` (round-trip incl. values over the store's size limit, no AsyncStorage import anywhere in app and core sources, `allowBackup: false`), `STORY-085.session-refresh.test.ts` (logger never gets a token), `STORY-085.signin-flow.test.ts` (result never holds the token), `STORY-067.no-token-in-logs.int.test.ts` (server logs) |

### STORY-086 Sign-up by invitation only
| AC | Test |
| --- | --- |
| 1 no claim means rejected, nothing created, message shown | `STORY-086.invite-only.int.test.ts`, `packages/core/test/STORY-085.signin-flow.test.ts` (client maps the `invite_only` marker), both `STORY-085.signin-screen.test.tsx` (invite-only screen words), `e2e/web/STORY-085-google-signin.spec.ts`, `e2e/mobile/STORY-085-google-signin.yaml` |
| 2 claim for A, identity B rejected | `STORY-086.invite-only.int.test.ts`, pgTAP `STORY-086_invite_only.test.sql` |
| 3 claim 10 min + 1 s rejected, 10 min - 1 s allowed | pgTAP `STORY-086_invite_only.test.sql` (exact, with an injected clock), `STORY-086.invite-only.int.test.ts` (20 s margins on the live server), `STORY-067.accept-invite.int.test.ts` (claim lifetime about 10 min) |
| 4 expired, used or unknown invite writes no claim | `STORY-086.invite-only.int.test.ts`, `STORY-067.accept-invite.int.test.ts` |
| 5 direct inserts into accounts, memberships, invite_claims denied | pgTAP `STORY-086_invite_only.test.sql` (privileges and real attempts as anon and authenticated; also `invites`) |
| 6 existing member needs no claim | `STORY-086.invite-only.int.test.ts` |
| 7 hook error fails closed | `STORY-086.invite-only.int.test.ts` (the hook function is replaced by one that raises, then restored). Timeout case: **D** |
| 8 first owner by admin script, not public sign-up | `STORY-086.bootstrap.int.test.ts` (**proposed contract, question Q3**), pgTAP `STORY-067_redeem_invite.test.sql` (owner invite for a family that has an owner is refused; bootstrap invite links the pre-made profile) |

### STORY-067 Accept an invite (AC12 and AC10 deferred)
| AC | Test |
| --- | --- |
| 1 order, nothing stored before consent and claim | `STORY-067.accept-invite.int.test.ts`, `STORY-091.no-rows-before-consent.int.test.ts`, `e2e/web/STORY-067-accept-invite.spec.ts`, `e2e/web/STORY-091-consent.spec.ts` (DB checked at every step), `e2e/mobile/STORY-091-consent.yaml` |
| 2 prepare-invite verifies ID token, writes one claim 10 min | `STORY-067.accept-invite.int.test.ts` (wrong audience, expired, wrong issuer, unverified email, bad signature, wrong nonce, garbage) |
| 3 redeem in one transaction | pgTAP `STORY-067_redeem_invite.test.sql`, `STORY-067.accept-invite.int.test.ts` (role from the invite, not the request) |
| 4 7-day expiry | `STORY-067.accept-invite.int.test.ts` (expired 1 s ago refused, 30 s left works), pgTAP (redeem on an expired invite). The 7-day length is set at creation (STORY-066, slice 3): the bootstrap test checks it for the owner invite |
| 5 used invite | pgTAP, `STORY-067.accept-invite.int.test.ts` |
| 6 two simultaneous redeems, one wins | `STORY-067.accept-invite.int.test.ts` (real concurrency) |
| 7 unknown token generic | pgTAP, `STORY-067.accept-invite.int.test.ts`, `e2e/web/STORY-067-accept-invite.spec.ts` (unknown, used, expired give the identical screen) |
| 8 claim older than 10 min refused | pgTAP, `STORY-067.accept-invite.int.test.ts` |
| 9 already a member | pgTAP, `STORY-067.accept-invite.int.test.ts`, `e2e/web/STORY-067-accept-invite.spec.ts` |
| 10 verified App Link, QR scanner | **D** |
| 11 web order | `e2e/web/STORY-067-accept-invite.spec.ts`; Android: `e2e/mobile/STORY-067-accept-invite.yaml` |
| 12 activity_log `join` | **D** |
| 13 token never in logs | `STORY-067.no-token-in-logs.int.test.ts`, `e2e/web/STORY-067-accept-invite.spec.ts` (token leaves the address bar, `referrer` meta), `packages/core/test/STORY-067.invite-link.test.ts` (fragment only) |
| 14-17 invite-preview | `STORY-067.invite-preview.int.test.ts` (exact key set, no leaks, identical errors, 429, no rows) |

### STORY-078 App lock (AC8-12 UI parts deferred)
| AC | Test |
| --- | --- |
| 1 locks at 5 min, not at 4:59 | `packages/core/test/STORY-078.lock-timer.test.ts` (fake clock, millisecond boundary, clock going backwards fails closed), `e2e/mobile/STORY-078-lock-after-5-min.yaml` (nightly, real time) |
| 2 cold start locked | `STORY-078.lock-timer.test.ts`, `e2e/mobile/STORY-078-app-lock.yaml` |
| 3 authenticate, back to where it was | `STORY-078.lock-timer.test.ts`, `STORY-078-app-lock.yaml` |
| 4 cancel or failure stays locked, nothing behind the prompt | same |
| 5 FLAG_SECURE | `apps/mobile/test/STORY-078.secure-window.test.ts` (reference-counted, fail closed). That the native call really sets the window flag: **D to android-qa**, section 11 |
| 6 no screen lock on the device | `packages/core/test/STORY-078.lock-settings.test.ts`, `apps/mobile/test/STORY-078.lock-settings.test.tsx` |
| 7 on/off, off needs authentication | `STORY-078.lock-settings.test.ts`, `STORY-078.lock-timer.test.ts`, the mobile screen test, `STORY-078-app-lock.yaml` |
| 8-11 Doctor Mode and the lock | state machine only: `STORY-078.lock-timer.test.ts` (Doctor Mode opens only unlocked, nothing editable, exit by button, Back or home asks for the lock, cancel keeps it, 10 min idle at 9:59 / 10:00, 5 min background). UI flow `STORY-078-doctor-mode-exit.yaml`: **D** (Doctor Mode is slice 7) |
| 12 web Doctor Mode | **D** (slice 7) |

### STORY-091 Privacy policy and consent
| AC | Test |
| --- | --- |
| 1 public policy page, linked | `e2e/web/STORY-091-privacy-policy.spec.ts` (no sign-in, h1, axe, link from sign-in, no third-party request) |
| 2 consent after preview, before Google, family-visibility statement | `e2e/web/STORY-091-consent.spec.ts` (order, step n of 4, Google not asked before the last screen, statement words), `e2e/mobile/STORY-091-consent.yaml`, `packages/core/test/STORY-091.consent-flow.test.ts` |
| 3 explicit action, unticked box, "Not now" stores nothing | consent-flow unit test, web spec and Maestro flow (UI), `STORY-091.no-rows-before-consent.int.test.ts` (server), harness `assert-no-rows.sh` after the Maestro flow |
| 4 redeem writes two consent records | pgTAP `STORY-091_consent_record.test.sql`, `STORY-067_redeem_invite.test.sql`, `STORY-067.accept-invite.int.test.ts` |
| 5 clients cannot update or delete consent | pgTAP `STORY-091_consent_record.test.sql` (delete, rewrite text version, rewrite granted_at, move to another account, withdraw someone else's). A client withdrawing its own: **D** (path open with compliance-reviewer) |
| 6 no live consent means no group | pgTAP `STORY-091_consent_record.test.sql` (`app.my_group_id()` null for a withdrawn or a missing consent; profiles and groups return 0 rows; no write accepted; the owner is unaffected; positive control first) |
| 7 settings show policy, date agreed, delete link | `apps/mobile/test/STORY-091.consent-settings.test.tsx`, `apps/web/test/STORY-091.consent-settings.test.tsx` |

## 3. packages/core contract (CI job `unit`)
All pure, no I/O, ES modules with `.ts` imports, exported from `packages/core/src/index.ts` as well. Tests import the files named here.

### 3.1 `src/app-lock.ts`
`BACKGROUND_LOCK_MS = 300_000`, `DOCTOR_IDLE_MS = 600_000`. `createAppLock({ now: () => number /* ms, monotonic */, enabled: boolean })` returns:
`snapshot(): { enabled, locked, promptOpen, dataVisible, doctorMode, editable }`; `background()`, `foreground()`; `requestUnlock()` (opens the system prompt, only when locked), `authSucceeded()`, `authCancelled()` (cancel or failure); `requestDisable()` (only when unlocked and enabled; opens the prompt, success sets `enabled=false`); `setEnabled(b)`; `openDoctorMode(): boolean` (false when locked); `exitDoctorMode('button'|'back'|'home')` (opens the prompt; success leaves Doctor Mode; cancel keeps it; with lock off it leaves at once); `doctorTouch()`, `tick()` (10 min without touch: Doctor Mode closes and the app locks).
Rules the tests pin: a cold start with `enabled` is locked and `dataVisible` false; `foreground()` locks when elapsed `>= 300_000` ms or when elapsed is negative (fail closed); each background period is measured alone; `authSucceeded()` with no prompt requested is ignored; while locked `requestDisable()` does nothing; `dataVisible` is false while locked and while the unlock prompt is open; `editable` is false in Doctor Mode.

### 3.2 `src/lock-settings.ts`
`decideLockToggle({ current, wantOn, deviceHasScreenLock, authenticate: () => Promise<'success'|'cancelled'|'failed'|'unavailable'> }): Promise<{ enabled: boolean; explain: 'needs_screen_lock' | null }>`: turning on without a device screen lock gives `{enabled:false, explain:'needs_screen_lock'}` and never calls `authenticate`; turning on otherwise is `{enabled:true}` with no prompt; turning off authenticates first and only `success` turns it off; turning off when already off asks nothing.

### 3.3 `src/session.ts`
`Session = { accessToken, refreshToken, expiresAt /* epoch seconds */ }`, `RefreshResult = {ok:true, session} | {ok:false, reason:'invalid'|'network'}`.
`createSessionManager({ store: {load, save, clear}, refresh(refreshToken), now(): ms, wipeCache(), log?(event: string) })`: `getAccessToken(): Promise<string|null>`, `state(): 'signed_in'|'needs_sign_in'|'signed_out'`, `signOut()`. An unexpired token is returned without a refresh; an expired one triggers exactly one refresh even for concurrent callers (single-use refresh tokens, THREAT_MODEL S6); `invalid` gives `needs_sign_in`, returns null, wipes nothing and clears nothing; `network` keeps `signed_in` and can be retried; only `signOut()` calls `wipeCache()` and `store.clear()`; no token appears in `log` events.

### 3.4 `src/signin.ts`
`signInWithGoogle({ google: { getIdToken(): Promise<{ok:true, idToken, nonce} | {ok:false, reason:'cancelled'|'no_network'|'no_account'|'failed'}> }, auth: { signInWithIdToken({provider:'google', token, nonce}): Promise<{ok:true} | {ok:false, error:{message, status?}}> } }): Promise<{status:'signed_in'|'cancelled'|'offline'|'invite_only'|'failed'}>`. Cancelled never calls `auth`. A thrown network error is `offline`. An auth error whose message contains `invite_only` is `invite_only`. The result never contains the token or nonce.

### 3.5 `src/consent-flow.ts`
`createConsentFlow({ textVersions: { privacy_notice, family_visibility } })`: steps `what_we_keep` (CN-1), `family_visibility` (CN-2), `where_data_lives` (CN-3), `please_read` (CN-4), then `done`, or `closed`. `step()`, `next()` (refused on `family_visibility`: only `agree()` leaves it), `back()`, `understood()` (false on every entry to CN-2), `setUnderstood(b)`, `agree()` (needs `understood`), `notNow()` and `decline()` (close; reset), `acknowledge()` (only on CN-4), `result()` (null until `done`, then `{privacy_notice:{text_version}, family_visibility:{text_version}}`, the body `redeem-invite` receives).

### 3.6 `src/invite-link.ts`
`parseInviteLink(input, { allowedOrigins }): { token } | null`: trims; exact origin match (so `http`, other hosts and `user@host` tricks fail); path exactly `/join`; token from the fragment `t=` only; token must be 43 base64url characters (256 bits). A token in the query string alone is refused.

## 4. Database contract (CI job `db`; `supabase test db`)
### 4.0 Tables and the columns the tests use
Tables per ADR-003 (`accounts`, `groups`, `profiles`, `memberships`, `invites`, `invite_claims`, `consent_records`); STORY-056 (full schema tests) stays in slice 3, but slice 2 needs these tables. Tests only insert: `accounts(id, display_name)`, `groups(id, name, created_by)`, `profiles(id, group_id, account_id, full_name)`, `memberships(account_id, group_id, role, own_profile_id)`, `invites(id, group_id, token_hash, role, claim_profile_id, created_by, expires_at, used_at, used_by)`, `invite_claims(email, invite_id, expires_at, display_name)`, `consent_records(account_id, kind, capacity, text_version, method, granted_at, withdrawn_at, ...)`. **Every other column must be nullable or have a default**, and `groups.created_by`, `invites.created_by` must allow null (the bootstrap family has no creator). Contract choices (ours): `invites.token_hash` is `bytea` = SHA-256 of the UTF-8 token string; `invite_claims.email` is unique (a second claim for the same email replaces the first, THREAT_MODEL "replay"); `invite_claims.display_name` (from the ID token `name`, else the email's local part) becomes the account and profile name; `consent_records.kind` also allows `disclaimer` (ADR-003).
Auth-user rows in tests are inserted directly (`insert into auth.users (id, email)`): UNVERIFIED that the local `auth.users` accepts that with only those two columns; if not, tell qa-lead which columns to add to the seed.

### 4.1 Functions
- `app.has_live_claim(p_email text, p_now timestamptz default now()) returns boolean`: true iff a claim for that email has `expires_at > p_now` AND its invite is unused AND `invites.expires_at > p_now`. Not executable by `anon` or `authenticated`. This is the decision the hook makes; the exact boundary is tested here.
- `public.hook_before_user_created(event jsonb) returns jsonb`: the Before User Created hook. Allows only when `app.has_live_claim(email)`; otherwise rejects with a message containing `invite_only`. Not executable by `anon` or `authenticated`. (The event JSON shape and the rejection shape are UNVERIFIED; the integration tests exercise them through the real Auth service.)
- `app.my_group_id() returns uuid` (ADR-003): the caller's group only while both `privacy_notice` and `family_visibility` records exist with `withdrawn_at is null`; executable by `authenticated`, not `anon`. `profiles` and `groups` are readable only through it (consent is enforced by RLS).
- `public.redeem_invite(p_token_hash bytea, p_account_id uuid, p_email text, p_privacy_text_version text, p_family_text_version text, p_method text, p_now timestamptz default now()) returns uuid` (the group id), `service_role` only. In one transaction, checking in this order and raising `P0001` with these messages: `invite_unusable` (no such hash), `invite_used`, `invite_expired` (`expires_at <= p_now`), `claim_expired` (no claim for this email and this invite with `expires_at > p_now`), `already_member`, `consent_missing` (either text version null or empty), `owner_exists` (owner invite for a family that has an owner). On success: inserts the account (name from the claim), the own profile (or links `claim_profile_id`: sets its `account_id`), the membership with the invite's role, two consent records (`privacy_notice`, `family_visibility`; capacity `self`; method `p_method`; `granted_at = p_now`), sets `used_at`/`used_by`, deletes the claim. A failure leaves no row and keeps the claim.
- `consent_records`: clients can only read: their own rows, or the whole group's if owner; they cannot delete or update anything (the client withdrawal path is open, Q5). `invites`, `invite_claims`: no client privileges at all.

## 5. Edge Functions (CI job `functions`)
All three set `verify_jwt = false` in `config.toml` and authenticate themselves, like the ops functions. Errors are `{"error": "<code>"}`; no body or token is ever logged.
| Function | Request | Success | Errors |
| --- | --- | --- | --- |
| `invite-preview` | POST `{token}` (no auth) | 200 `{family_name, inviter_first_name, member_count}` and nothing else | 400 `invite_unusable` identical for unknown, used, expired, and for a malformed body; 429 `rate_limited` |
| `prepare-invite` | POST `{token, google_id_token, nonce}` (no auth) | 200 `{ok:true}`; writes or replaces one claim for the verified email, `expires_at` about now + 10 min, with the ID token `name` | 400 `invite_unusable`; 409 `invite_used`; 410 `invite_expired`; 401 `id_token_invalid` for every ID token problem (signature, `iss`, `aud` = `GOOGLE_WEB_CLIENT_ID`, `exp`, `email_verified`, nonce); 429 `rate_limited`. Writes nothing on any error |
| `redeem-invite` | POST `{token, consent:{privacy_notice:{text_version}, family_visibility:{text_version}}, method:'button'}` with `Authorization: Bearer <access token>` | 200 `{ok:true}`; email and user id come from the verified session, role and family from the invite; other body fields are ignored | 401 `unauthorized` (no, garbage, or publishable-key-only bearer); 400 `consent_missing`, `invite_unusable`; 409 `invite_used`, `already_member`; 410 `claim_expired`, `invite_expired` |
Test-only trust: when `FHR_TEST_OIDC_ISSUER` and `FHR_TEST_OIDC_JWKS_URL` are set, `prepare-invite` verifies ID tokens against them instead of Google's issuer and keys; they are set only by `ci.yml` (guard test). `GOOGLE_WEB_CLIENT_ID` is `fhr-standin-client` in CI. Rate-limit hits are kept in `public.rate_limit_hits` (service role only; the tests clear it). Limit values are open (THREAT_MODEL proposes 20 an hour per IP and 10 per token for preview, 10 an hour per IP and per Google `sub` for prepare); the test needs only that a 429 shows within 60 calls.
`FUNCTIONS_LOG_FILE`: CI starts `supabase functions serve` with its output appended to this file; `STORY-067.no-token-in-logs.int.test.ts` throws if it is unset.
Admin script (proposal, Q3): `node backend/supabase/scripts/bootstrap-owner.ts --family-name <n> --display-name <n>` with `SUPABASE_DB_URL`, `WEB_ORIGIN`.

## 6. Stand-in OIDC provider (OD-019)
`e2e/support/standin-oidc.ts` (written and self-tested: `ops/test/STORY-085.standin-oidc.test.ts` passes today). `node e2e/support/standin-oidc.ts` listens on `0.0.0.0:$STANDIN_PORT` (54990), issuer `$STANDIN_ISSUER` or `http://127.0.0.1:<port>`. It generates an RSA key at start (nothing secret committed) and serves `/.well-known/openid-configuration`, `/jwks.json`, `POST /mint` (any claim, including bad ones), `GET /token?identity=<owner|sister|brother|stranger|cancel>&nonce=` and `POST /__identity`. Identities use `@example.test` addresses.
Open dependency (the spike, Q2): Supabase Auth must trust that issuer for provider `google`, and the functions must trust it through the two env vars. How is devops-release's and backend-engineer's call, e.g. an auth provider URL override in `config.toml` (the file already has a `url` key on other providers) pointed at the stand-in; **I could not verify that Supabase supports this for `google`**. `STORY-085.standin-signin.int.test.ts` is written to fail with the real response if it does not work.

## 7. UI contract (web and Android)
Route and test-id contract, so the same ids work in Vitest, Playwright and Maestro (web `data-testid`, React Native `testID`):
`/` signed out: sign-in screen (`signin-google`, `invite-link-input`, `invite-link-use`, `invite-link-error`, link to `/privacy`); signed in: Home (`home-title`, `signout-button`, `settings-open`). `/join#t=<token>`: `invite-preview` (contains inviter first name and family name), `invite-join`, then `consent-step` ("Step n of 4"), `consent-body`, `consent-next`, `consent-understood` (checkbox), `consent-agree`, `consent-not-now`, `consent-decline`, `consent-acknowledge` (CN-4 "I understand", starts Google); problems: `invite-problem` ("This invite can't be used", "You're already in a family"); invite-only: `invite-only-title`. `/privacy` and `/delete-account` are public. Android also: `lock-screen`, `lock-unlock`, `lock-toggle`, `lock-explain`, `lock-open-system-settings`, `settings-back`.
Components (names are what the unit tests import): `apps/{web,mobile}/src/SignInScreen.tsx` (`onContinueWithGoogle`, `onUseInviteLink` (web) / `onUseInvite`, `onOpenPrivacy` (mobile), `status?: 'idle'|'offline'|'cancelled'|...`), `InviteOnlyScreen.tsx`, `ConsentSettings.tsx` (`agreedAt`, `policyVersion`, `onDeleteAccount`, `onOpenPolicy` (mobile)), mobile `LockSettings.tsx` (`enabled`, `explain`, `onToggle`, `onOpenSystemSettings`), mobile `src/secure-window.ts` (`createSecureWindow({preventScreenCaptureAsync, allowScreenCaptureAsync})` with `enter(): Promise<boolean>`, `leave()`, `isSecure()`), mobile `src/token-storage.ts` (`createSecureTokenStorage(secureStore)` with `getItem/setItem/removeItem`; must cope with values over 2048 bytes and keys outside `[A-Za-z0-9._-]`, UNVERIFIED limits, defensive). All strings come from the catalogue (the pseudo-locale checks prove it).
E2E build flags (test builds only, never in a deploy workflow): web `VITE_E2E_STANDIN=1` makes the Google step call `window.__FHR_E2E_GOOGLE__.getIdToken(nonce)`, which rejects with an `Error('cancelled')` on a cancelled prompt; Android `EXPO_PUBLIC_E2E_STANDIN=1` asks the stand-in at `http://10.0.2.2:54990/token?nonce=` and handles `fhr-e2e://identity?name=<name>` by `POST /__identity`. The web build also needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` and a CSP `connect-src` for the Supabase URL (today `'self'` only). `<meta name="referrer" content="no-referrer">` on the join page (`vite preview` ignores `_headers`).
CI wiring to write (devops-release): start the stand-in in `functions`, `web-e2e` and `android`; set `FHR_TEST_OIDC_ISSUER`, `FHR_TEST_OIDC_JWKS_URL` (reachable from the functions container), `GOOGLE_WEB_CLIENT_ID`, `STANDIN_URL`, `SUPABASE_PUBLISHABLE_KEY`, `FUNCTIONS_LOG_FILE`; add `[auth.hook.before_user_created]` and the three `[functions.*]` blocks and `enable_signup = true` to `config.toml` (guard test `STORY-085.standin-not-in-prod.test.ts`); `scripts/ci/run-maestro.sh` seeds invites (`INVITE_LINK`, `USED_INVITE_LINK` with `-e`), sets the emulator PIN `1234` for the lock flows, sets the stand-in identity before the flows that say so, and runs `scripts/ci/assert-no-rows.sh <email>` after `STORY-091-consent.yaml` (zero auth user, account, profile, membership, claim, consent rows).

## 8. Test tooling notes
- Mobile screen tests render with `react-dom/server` and a `react-native` test double (`apps/mobile/test/helpers/rn-stub.tsx`, modules mocked with `vi.mock`). `react-dom` is not a dependency of `@fhr/mobile` and the lockfile cannot be updated offline, so `apps/mobile/vitest.config.ts` aliases the web app's copy. **Team lead: add `"react-dom": "19.3.0"` to `apps/mobile` devDependencies, update `pnpm-lock.yaml`, delete the alias.**
- The Maestro flows use `id:` for test ids, `assertVisible` with `enabled:`/`checked:`, `pressKey`, `openLink`, `${ENV}` from `-e`. All parse as valid YAML (checked with `yaml`); none has been executed (no emulator here).

## 9. Unverified facts (what I could not check, and which test relies on it)
Sources tried 19 Dec 2026: `https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook`, `https://supabase.com/docs/reference/javascript/auth-signinwithidtoken`, `https://supabase.com/docs/guides/local-development/cli/config`, `https://docs.expo.dev/versions/latest/sdk/local-authentication/`, `.../screen-capture/`, `.../securestore/`: all failed with `getaddrinfo ENOTFOUND` (hosts outside the session's allowed network). The team lead or devops-release must confirm each from an environment that can read them, and cite URL and date in the PR.
1. `POST /auth/v1/token?grant_type=id_token` body `{provider, id_token, nonce}` is the call behind `signInWithIdToken` (used by `flow.ts`).
2. How a rejection from the Before User Created hook reaches the client (we require only that the text `invite_only` is in the body), and the event JSON the hook receives (the pgTAP tests deliberately avoid it; the integration tests go through the real service).
3. That local Supabase Auth can trust a custom issuer for provider `google` (spike test, Q2) and that `enable_signup = false` blocks new Google users, so it must be `true` with the hook as gate.
4. The names `[auth.hook.before_user_created]` with a `uri` containing the function name (checked by `STORY-085.standin-not-in-prod.test.ts`).
5. How the `nonce` in the ID token relates to the nonce passed to `signInWithIdToken` (plain or hashed). THREAT_MODEL 6.2 says this must be confirmed in slice 2. **The stand-in puts the raw nonce in the token and the tests require equality**; if Google's real tokens carry a hash, the helper and the function change together via qa-lead.
6. `auth.users` accepts a seed row with only `id` and `email`.
7. expo-secure-store: the 2048-byte value limit and key character set (the fake store enforces them defensively); expo-screen-capture `preventScreenCaptureAsync` sets `FLAG_SECURE` on Android; expo-local-authentication or BiometricPrompt allowing device credential. Those three are behind adapters, so the unit tests do not depend on them; the Maestro flows do.
8. That Maestro can type into the system credential prompt (`STORY-078-app-lock.yaml`), and `extendedWaitUntil` with an invisible marker as a plain wait.
9. `supabase functions serve` output can be appended to a file by the CI step.

## 10. Protection proposal (for the team lead; I do not edit the protected list)
Add to `.claude/protected-tests.txt` (comment: "Slice 2 sign-in, invites, lock and consent, proposed by qa-lead 19 Dec 2026, contract docs/testing/SLICE2_ACCEPTANCE.md"):
```
apps/mobile/test/STORY-078.lock-settings.test.tsx
apps/mobile/test/STORY-078.secure-window.test.ts
apps/mobile/test/STORY-085.signin-screen.test.tsx
apps/mobile/test/STORY-085.token-storage.test.ts
apps/mobile/test/STORY-091.consent-settings.test.tsx
apps/mobile/test/helpers/rn-stub.tsx
apps/web/test/STORY-085.signin-screen.test.tsx
apps/web/test/STORY-091.consent-settings.test.tsx
backend/supabase/functions/tests/STORY-067.accept-invite.int.test.ts
backend/supabase/functions/tests/STORY-067.invite-preview.int.test.ts
backend/supabase/functions/tests/STORY-067.no-token-in-logs.int.test.ts
backend/supabase/functions/tests/STORY-085.standin-signin.int.test.ts
backend/supabase/functions/tests/STORY-086.bootstrap.int.test.ts      (after Q3 is decided)
backend/supabase/functions/tests/STORY-086.invite-only.int.test.ts
backend/supabase/functions/tests/STORY-091.no-rows-before-consent.int.test.ts
backend/supabase/functions/tests/helpers/flow.ts
backend/supabase/tests/STORY-067_redeem_invite.test.sql
backend/supabase/tests/STORY-086_invite_only.test.sql
backend/supabase/tests/STORY-091_consent_record.test.sql
docs/testing/SLICE2_ACCEPTANCE.md
e2e/mobile/STORY-067-accept-invite.yaml
e2e/mobile/STORY-078-app-lock.yaml
e2e/mobile/STORY-078-lock-after-5-min.yaml
e2e/mobile/STORY-085-google-signin.yaml
e2e/mobile/STORY-091-consent.yaml
e2e/support/flow.ts
e2e/support/seed.ts
e2e/support/standin-oidc.ts
e2e/web/STORY-067-accept-invite.spec.ts
e2e/web/STORY-085-google-signin.spec.ts
e2e/web/STORY-091-consent.spec.ts
e2e/web/STORY-091-privacy-policy.spec.ts
e2e/web/support/app.ts
ops/test/STORY-085.standin-not-in-prod.test.ts
ops/test/STORY-085.standin-oidc.test.ts
packages/core/test/STORY-067.invite-link.test.ts
packages/core/test/STORY-078.lock-settings.test.ts
packages/core/test/STORY-078.lock-timer.test.ts
packages/core/test/STORY-085.session-refresh.test.ts
packages/core/test/STORY-085.signin-flow.test.ts
packages/core/test/STORY-091.consent-flow.test.ts
```
Not proposed for protection until the open question is answered: `STORY-086.bootstrap.int.test.ts` (Q3) is listed but conditional. The three slice 1 smoke tests need an amendment, not new protection (Q1).

## 11. Deliberately deferred (with reasons)
| Criterion | Reason | Where it lands |
| --- | --- | --- |
| STORY-067 AC10 verified App Link, in-app QR scanner | needs the deployed web origin with `assetlinks.json` and the release signing fingerprint (OD-022 open); the QR scanner and its camera permission are UI not in slice 2 | slice 3 (invite UI) / 10 (release); manual check on the release APK |
| STORY-067 AC12 activity_log `join` | `activity_log` is STORY-070 (slice 3); forcing the table now widens slice 2 | slice 3, added to `STORY-067_redeem_invite.test.sql` by qa-lead then |
| STORY-066 (create-invite, QR, owner list) and STORY-065 handover for existing managed profiles | slice 3. Slice 2 seeds invites by SQL. The bootstrap path already covers one handover case | slice 3 |
| STORY-056 schema tests, STORY-058 behavioural RLS (cross-group), STORY-062 | slice 3. `STORY-058_rls_all_tables.test.sql` (slice 1, protected) already covers every new table automatically: RLS enabled, forced except `memberships`/`profiles` | slice 3 |
| STORY-086 AC7 hook timeout | the timeout value and behaviour are unverified (section 9); only the error case is tested | when verified |
| STORY-091 AC5 client withdrawal of own consent | the withdrawal path is open with compliance-reviewer (story, "Out of scope") | when decided |
| STORY-078 AC8-AC12 UI flows (`STORY-078-doctor-mode-exit.yaml`, `STORY-078-doctor-mode-web.spec.ts`) | Doctor Mode does not exist until slice 7. Its lock rules are fully unit-tested now | slice 7 |
| STORY-078 AC5 real window flag | a unit test cannot see `FLAG_SECURE`. android-qa to add an adb check (`dumpsys window` flags) to the lock flow, after verifying the exact output on API 36 | android-qa, this slice's PR |
| STORY-090 disclaimer (CN-4 text, acknowledgement stored with the account) | the CN-4 screen exists in the consent sequence and is asserted as step 4; STORY-090's own criteria (string, storage, footers) are not in the slice 2 list | its own slice |
| STORY-076 and STORY-077 all-routes accessibility | axe runs on the new sign-in, consent, preview, problem, invite-only and privacy pages (zero violations) but the all-routes list belongs to STORY-076 | slice 3 onwards |
| App lock on Android reading `FLAG_SECURE` on lock screen, biometric hardware fallback | adapter detail, unverified | android-qa |
| Rate-limit exact values | OPEN with backend-engineer | when set |

## 12. Questions for the team lead and owner
Q1 (team lead, blocks the web and Android smoke tests). Slice 1's protected smoke tests (`e2e/web/STORY-093-home-smoke.spec.ts`, `e2e/mobile/STORY-095-api36-smoke.yaml`, `STORY-093-pseudo-locale.yaml`) expect `home-title` and `home-pages` right after launch or at `/`. From slice 2, a signed-out visitor sees the sign-in screen at `/`. Options: A) keep the slice 1 Home content as the signed-in Home until real Home arrives, and amend the three smoke tests to sign in first as a seeded member through the stand-in (they then need Supabase, the stand-in and a seeded member in `web-e2e` and `android`); B) keep a signed-out smoke route `/smoke` (and a Maestro launch argument) only in the E2E build; C) leave `home-*` on the sign-in screen. Recommendation: A; it is the user's real first path, tests what ships, and costs only setup time. I will make the amendment as a reviewed change with you, since protected tests change only through you. Until you decide, the new specs assume A.
Q2 (team lead, blocks the integration tests). Can local Supabase Auth be made to accept the stand-in's ID tokens for `signInWithIdToken`? I could not verify (section 9, 3). Options: A) provider URL override in `config.toml` for `google`; B) Supabase custom OIDC provider if offered; C) skip the real Auth path in CI and prove sign-in only through `prepare-invite` plus the hook plus an admin-created session (weaker: it would not test the hook on the Google path). Recommendation: try A and B in a half-day spike by backend-engineer; accept C only with your written note, because G17 (RELEASE_GATES) then rests only on the owner's manual check.
Q3 (team lead; owner only if you widen it). How is the first owner created? Proposal tested: a script run by the owner creates the family, an account-less profile and an owner invite; the founder joins through the normal consent and claim flow, so the founder's consent is recorded properly. Alternative: the script creates the auth user, account and consent directly (the owner then "consents" by an admin's hand, which I advise against under DPDP). Recommendation: the proposal.
Q4 (team lead, with security-engineer). Error wording at `prepare-invite` and `redeem-invite`: the story requires distinct messages for expired, used and unknown ("This invite has expired...", "already been used"), while THREAT_MODEL F8 says one generic error for every failure. The tests follow the story (distinct codes at these two functions) and keep `invite-preview` fully generic (AC15). The holder of a valid-format token already knows it existed. Recommendation: keep as the story says; the security-engineer confirms or asks for the generic form, in which case 3 test files and the story change together.
Q5 (compliance-reviewer through the team lead). The client withdrawal path for consent (column update or function) so I can add the positive test for STORY-091 AC5.
Q6 (STORY-078 AC9 vs AC11). Leaving Doctor Mode "by home/recents" needs the lock, but AC11 says backgrounded Doctor Mode follows the normal 5-minute rule. I tested: `exitDoctorMode('home')` asks for the lock; returning to a backgrounded Doctor Mode within 5 minutes shows it unchanged; 5 minutes or more locks. Recommendation: keep; confirm.
Q7 (owner, not blocking). The Google OAuth client IDs (web and Android) for the real sign-in check each release (OD-019, G17). Nothing in CI needs them.

## 13. Known limits of these tests
- Nothing that needs Docker has been run (section 14). The pgTAP files were run against a scratch PostgreSQL 16 with a minimal pgTAP stand-in and a throwaway reference schema written only to prove that the tests are satisfiable and not contradictory: 39, 44 and 39 checks pass against it, and every file fails at the first missing table or function on an empty schema. That reference is not committed. Real pgTAP and the real Supabase `auth` schema may still surprise (section 9, items 6 and 3).
- The integration tests, the Playwright specs and the Maestro flows have not been executed anywhere. They type-check (`backend/supabase`) and lint, and the Playwright files list (`playwright test --list`), but their behaviour against the real stack is untested until the first CI run.
- The core and mobile/web screen tests were each run against throwaway reference implementations to prove they can pass (all 73 core checks and every mobile and web screen check green), then the references were deleted.
- The stand-in proves our code path, never Google's configuration (RELEASE_GATES G17 still needs the owner's manual sign-in).

## 14. How each layer was run on 19 Dec 2026
Docker is installed but its daemon is not running in the QA sandbox and cannot be started, so `supabase start`, `pnpm db:test` and `pnpm test:int` were NOT run. Output of what ran is in the report that accompanied this contract.
