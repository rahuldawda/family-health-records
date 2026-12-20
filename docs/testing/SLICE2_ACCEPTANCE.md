# Slice 2 acceptance contract (Google sign-in, invite-only sign-up, app lock, consent)

Owner: qa-lead. Status: tests written, all failing because the code does not exist yet (19 Dec 2026). Implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead. Do not edit the tests: ask qa-lead and the team lead.
**Revision 2, 19 Dec 2026**, after security, compliance and the backend spike (GoTrue v2.199.0, CLI 3.7.0). pgTAP now runs for real (section 14). Section 1a lists the decisions and what changed; where it contradicts an older line below, section 1a wins.
Stories: STORY-085 (all 6 criteria), STORY-086 (all 8), STORY-067 (16 of 17), STORY-078 (AC1-AC7 and the lock rules of AC8-AC11), STORY-091 (all 7), plus the stand-in provider (OD-019).

## 0. How to read the facts in this slice
Official documentation was not reachable from the QA sandbox on 19 Dec 2026 (`supabase.com` and `docs.expo.dev` do not resolve from the session's network). The backend spike on real local Supabase (GoTrue v2.199.0, CLI 3.7.0, team lead, 19 Dec 2026) settled the Auth facts by reading the GoTrue source; they are cited in section 9. What is still not checked is marked **UNVERIFIED** in section 9 and in the header of the test that depends on it. Where I chose a name or shape, it is labelled "contract (our design)".

## 1a. Decisions recorded 19 Dec 2026 (team lead) and what they changed
- **Q1 = A**: signed-in Home keeps the slice 1 content (`home-title`, `home-pages`) until real Home arrives; the three slice 1 smoke tests are amended by the team lead in a separate step. Exact replacement text for the two stale slice 1 passages is in the report (those files are protected).
- **Q3 = the bootstrap design**, with conditions: the profile holds only `full_name`, `group_id` and defaults; stdout and stderr never contain the DB URL; a second run makes a separate family (tests added).
- **Q4 accepted** with the ordering condition M1: `prepare-invite` checks the body shape, then the ID token (any problem is 401 `id_token_invalid`), and only then the invite state. A malformed body is 400 `invite_unusable` and writes nothing.
- **Q5 = `public.withdraw_my_consent()`**: the only client path to withdraw. STORY-091 AC5 now reads "no client can insert, update or delete `consent_records` except through `withdraw_my_consent()`". The UI label says both "withdraw" and "delete". An owner with other members present is refused with `owner_must_transfer` (OD-010). Moved out of section 11.
- **Q6 = my reading** (confirmed).
- **Refused refresh = wipe** (ADR-006 item 6, THREAT_MODEL D11). STORY-085 AC4 reads: "if the server refuses the refresh, the cache is wiped and the user goes to sign-in; a network failure keeps both". `invalid` calls `wipeCache()` once and `store.clear()` once and returns `needs_sign_in`; `network` keeps both. The earlier "cache kept until sign-out" rule in section 3.3 is withdrawn.
- **Sign-out revokes** (M11): `signOut()` calls `revoke(refreshToken)` best effort, then clears and wipes even when offline; afterwards the old refresh token gets 400 from the server.
- **OPEN, parked for the owner: Doctor Mode with app lock off.** `exitDoctorMode` with the lock off leaves at once (the test pins that today). Whether a phone with no app lock should still require something to leave Doctor Mode (OD-004 assumes the lock exists) is the owner's call; the test stays as written until they answer.
- **Orphan auth users.** A person who signs in with Google but never completes redeem leaves one `auth.users` row and one `invite_claims` row. `remove-orphan-auth-users` purges such users after **24 hours** (THREAT_MODEL S5, section 6.2, REQ-034). Compliance/requirements own `docs/compliance/DATA_INVENTORY.md`: it needs a row for "auth user without account, 24 h". The "nothing is stored" wording is therefore: no account, profile, membership or consent record is stored before consent and join; Google sign-in itself, which happens after the consent screens, creates an auth user (name and email from Google) that is deleted after 24 hours if the join does not finish (`STORY-091.no-rows-before-consent.int.test.ts` pins the real state: one auth user and one claim, nothing else). The privacy page must say this (privacy-policy spec).
- **Nonce** (spike, `token_oidc.go:302-304`): Auth compares `sha256hex(request nonce)` with the token's `nonce` claim. The client makes a raw CSPRNG nonce (at least 128 bits) per attempt, gives Google `sha256hex(raw)`, and gives `signInWithIdToken` and `prepare-invite` the raw one. `prepare-invite` applies the same rule and does not store the nonce. `flow.ts` mints `nonce = sha256hex(raw)`; the stand-in puts in whatever it is given.
- **Stand-in on the real Google issuer**: CI runs the stand-in as `STANDIN_ISSUER=https://accounts.google.com` behind a per-run CA and DNS shim (backend-engineer). The functions' only override is `FHR_TEST_OIDC_JWKS_URL`; the issuer is always Google's; the override is refused unless the URL is `http://` on loopback, a private address or `host.docker.internal` (unit test). `FHR_TEST_OIDC_ISSUER` no longer exists.
- **Hook contract**: `[auth.hook.before_user_created] enabled = true`, `uri = "pg-functions://postgres/public/hook_before_user_created"`; function `(event jsonb) returns jsonb` with EXECUTE for `supabase_auth_admin`. Allow returns `{}`; reject returns `{"error":{"http_code":403,"message":"invite_only"}}`, which the client sees as 403 `{"code":403,"error_code":"unknown","msg":"invite_only"}` (assert on `msg`, not `error_code`). An error object without `http_code` makes Auth answer 500 and still creates no user. The hook never raises on a null event, a missing `user` or a missing `email`: it rejects. The hook runs only on user creation. `enable_signup` must be `true`: `false` answers 422 `signup_disabled` before the hook.
- **M4**: `redeem_invite` no longer takes an email; it reads it from `auth.users` for `p_account_id`. The Edge Function takes the account and email only from the verified session; `email` and `account_id` in the body are ignored.
- **Consent texts**: `text_version` is `<label>-<8 hex>`, the hex being the SHA-256 prefix of `docs/compliance/consent-texts/<version>.md`; `consent_text_versions(kind, text_version)` lists the published ones; `redeem_invite` refuses anything else with `consent_missing`; `consent_records.method` is one of `button`, `oral`, `signed_form`; `withdrawn_at >= granted_at`. `packages/core/src/consent-versions.ts` exports `CONSENT_VERSIONS`; the directory `docs/compliance/consent-texts/` does not exist yet, so `ops/test/STORY-091.release-texts.test.ts` fails until compliance writes it. The same file has the release gate that fails while any `[OPEN` or "owner to fill in" remains in the catalogue, the consent texts or the public pages.
- **Texts and publication**: `ops/test/STORY-091.release-texts.test.ts` checks on every PR that each version in `CONSENT_VERSIONS` has its file and hash, and that the English catalogue equals every entry of every shipped consent text file byte for byte (`## <catalogue key>` then one line). The placeholder gates run only with `FHR_RELEASE_GATES=1` (the release workflow sets it, RELEASE_GATES.md Process step 1). Draft versions are published into `consent_text_versions` only by the local and CI seed, never by a migration, so no version is published on the hosted project until the owner publishes one; no test here assumes a migration does it (the pgTAP and integration seeds insert their own versions).
- **Profile visibility after withdrawal**: other members cannot read the profile of a person whose consent is withdrawn (pgTAP; it needs the `profiles` select policy to check the subject's consent as well as the reader's).
- **Claim bound to the Google subject** (accepted for slice 2): `invite_claims.google_sub`, written by `prepare-invite` from the verified token's `sub`. The hook requires `claim.google_sub = event->'user'->'user_metadata'->>'provider_id'` (null on either side rejects, 403 `invite_only`). `redeem_invite` requires an `auth.identities` row for `p_account_id` with `provider = 'google'` and `provider_id = claim.google_sub`, else `claim_mismatch` (P0001; the function answers 403 `claim_mismatch`); it never reads `user_metadata`, which users can edit (SR-04). The pgTAP seeds use a rolled-back trigger that fills `google_sub` as `sub-<local part>`.
- **Orphan definition**: an orphan is an auth user with **no `public.accounts` row** and `created_at` older than 24 h (ADR-003, THREAT_MODEL S5). It is not "no membership": a member removed by the owner (STORY-069) keeps their accounts row and is deleted only through STORY-088 with a tombstone. Test: `STORY-091.orphan-purge.int.test.ts` (old orphan and its claim removed, young kept, an accounts row without membership kept, member kept, exact counts, no or wrong secret gives 401).
- **`ci-only/` rule** (guard test): `guard.sh` checks `CI` and `GITHUB_ACTIONS` and exits 78; every other `.sh` there sources it as its first command (only `set` lines and the line that locates the directory may precede it); every non-`.sh` file there (e.g. `tls-proxy.mjs`, which runs in a container with no CI variables) is referenced only from a `ci-only/*.sh` file. Checked against the backend spike's four files (`guard.sh`, `trust-standin.sh`, `tls-proxy.mjs`, `signin.sh`): they satisfy it.
- **Auth with a nonce in the token and none sent** is refused (400, "Passed nonce and nonce in id_token should either both exist or not"); `STORY-085.standin-signin.int.test.ts` pins it.
- **M9 wiring**: `apps/mobile/src/supabase.ts` creates the client with `createClient(EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: createAuthOptions(SecureStore) })` where `createAuthOptions` is `src/supabase-auth-options.ts` (`storage: createSecureTokenStorage(SecureStore)`, `persistSession: true`, `detectSessionInUrl: false`, `autoRefreshToken: true`); `@supabase/supabase-js` must be a dependency of `@fhr/mobile`.
- **Not done, listed in section 11**: the under-18 handover refusal.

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
| 4 silent refresh; if the server refuses it the cache is wiped and the user goes to sign-in, a network failure keeps both | `packages/core/test/STORY-085.session-refresh.test.ts` (incl. single-flight, network failure is not a sign-out, no wipe on refusal), `STORY-085.standin-signin.int.test.ts` (refresh token works against the real server) |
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
| 3 explicit action, unticked box, "Not now" stores nothing | consent-flow unit test, web spec and Maestro flow (UI), `STORY-091.no-rows-before-consent.int.test.ts` (server). The Android flow ends on the positive path and the harness runs `assert-joined` (1 auth user, 1 account, 1 profile, 1 membership, 2 consent records with the `CONSENT_VERSIONS` versions); that "Not now" stores nothing is proved on web and on the server, not on Android (section 11) |
| 4 redeem writes two consent records | pgTAP `STORY-091_consent_record.test.sql`, `STORY-067_redeem_invite.test.sql`, `STORY-067.accept-invite.int.test.ts` |
| 5 no client insert, update or delete except through `withdraw_my_consent()` | pgTAP `STORY-091_consent_record.test.sql` (privileges, real attempts as the account itself and as another account, rewriting text version, granted_at, account; withdrawal sets only `withdrawn_at` on the caller's two rows, repeat is harmless, others untouched, owner with members refused, anon refused, the withdrawer's profile disappears for other members) |
| 6 no live consent means no group | pgTAP `STORY-091_consent_record.test.sql` (second family isolation both ways, `app.my_group_id()` null for a withdrawn or a missing consent; profiles and groups return 0 rows; no write accepted; the owner is unaffected; positive control first) |
| (privacy text: sign-ins that never join are removed after 24 hours) | `backend/supabase/functions/tests/STORY-091.orphan-purge.int.test.ts`: orphan older than 24 h removed with its claims older than 24 h, a claim younger than 24 h survives even for an old orphan (L10), younger orphan kept, a member never removed, exact counts, secret-gated. Fails until `remove-orphan-auth-users` is implemented (a stub today; the protected `STORY-082.purge-stubs` still holds on an empty database) |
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
`createSessionManager({ store: {load, save, clear}, refresh(refreshToken), revoke(refreshToken), now(): ms, wipeCache(), log?(event: string) })`: `getAccessToken(): Promise<string|null>`, `state(): 'signed_in'|'needs_sign_in'|'signed_out'`, `signOut()`. An unexpired token is returned without a refresh; an expired one triggers exactly one refresh even for concurrent callers (single-use refresh tokens, THREAT_MODEL S6); `invalid` gives `needs_sign_in`, returns null, and calls `wipeCache()` once and `store.clear()` once (asking again wipes nothing more); `network` keeps `signed_in`, wipes and clears nothing, and can be retried; `signOut()` calls `revoke(refreshToken)` (best effort; a failure is swallowed) then clears and wipes. The constructor also takes `revoke`. No token appears in `log` events.

### 3.4 `src/signin.ts`
`signInWithGoogle({ google: { getIdToken(): Promise<{ok:true, idToken, nonce} | {ok:false, reason:'cancelled'|'no_network'|'no_account'|'failed'}> }, auth: { signInWithIdToken({provider:'google', token, nonce}): Promise<{ok:true} | {ok:false, error:{message, status?}}> } }): Promise<{status:'signed_in'|'cancelled'|'offline'|'invite_only'|'failed'}>`. Cancelled never calls `auth`. A thrown network error is `offline`. An auth error whose message contains `invite_only` is `invite_only`. The result never contains the token or nonce. The Google adapter (`packages/core/src/google-nonce.ts`: `newNonce()`, `getGoogleIdToken({ requestIdToken(hashedNonce), log? })`, and `src/google-adapter.ts` in each app) gives Google `sha256hex(raw)` and returns `{ok:true, idToken, nonce: raw}`; the raw nonce is at least 128 bits, new per attempt, never logged.

### 3.5 `src/consent-flow.ts`
`createConsentFlow({ textVersions: { privacy_notice, family_visibility } })`: steps `what_we_keep` (CN-1), `family_visibility` (CN-2), `where_data_lives` (CN-3), `please_read` (CN-4), then `done`, or `closed`. `step()`, `next()` (refused on `family_visibility`: only `agree()` leaves it), `back()`, `understood()` (false on every entry to CN-2), `setUnderstood(b)`, `agree()` (needs `understood`), `notNow()` and `decline()` (close; reset), `acknowledge()` (only on CN-4), `result()` (null until `done`, then `{privacy_notice:{text_version}, family_visibility:{text_version}}`, the body `redeem-invite` receives).

### 3.6 `src/invite-link.ts`
`parseInviteLink(input, { allowedOrigins }): { token } | null`: trims; exact origin match (so `http`, other hosts and `user@host` tricks fail); path exactly `/join`; token from the fragment `t=` only; token must be 43 base64url characters (256 bits). A token in the query string alone is refused.

## 4. Database contract (CI job `db`; `supabase test db`)
### 4.0 Tables and the columns the tests use
Tables per ADR-003 (`accounts`, `groups`, `profiles`, `memberships`, `invites`, `invite_claims`, `consent_records`); STORY-056 (full schema tests) stays in slice 3, but slice 2 needs these tables. Tests only insert: `accounts(id, display_name)`, `groups(id, name, created_by)`, `profiles(id, group_id, account_id, full_name)`, `memberships(account_id, group_id, role, own_profile_id)`, `invites(id, group_id, token_hash, role, claim_profile_id, created_by, expires_at, used_at, used_by)`, `invite_claims(email, invite_id, expires_at, display_name)`, `consent_records(account_id, kind, capacity, text_version, method, granted_at, withdrawn_at, ...)`. **Every other column must be nullable or have a default**, and `groups.created_by`, `invites.created_by` must allow null (the bootstrap family has no creator). Contract choices (ours): `invites.token_hash` is `bytea` = SHA-256 of the UTF-8 token string; `invite_claims.email` is unique (a second claim for the same email replaces the first, THREAT_MODEL "replay"); `invite_claims.display_name` (from the ID token `name`, else the email's local part) becomes the account and profile name; `consent_records.kind` also allows `disclaimer` (ADR-003).
Auth-user rows in tests are inserted directly (`insert into auth.users (id, email)`): UNVERIFIED that the local `auth.users` accepts that with only those two columns; if not, tell qa-lead which columns to add to the seed.

### 4.1 Functions
- `invite_claims.google_sub text`: see section 1a. The claim insert by `prepare-invite` sets it; seeds that insert claims directly must set it too or the hook refuses.
- `app.has_live_claim(p_email text, p_now timestamptz default now()) returns boolean`: true iff a claim for that email has `expires_at > p_now` AND its invite is unused AND `invites.expires_at > p_now`. Not executable by `anon` or `authenticated`. This is the decision the hook makes; the exact boundary is tested here.
- `public.hook_before_user_created(event jsonb) returns jsonb`: the Before User Created hook (shape in section 1a). Event `{"user":{email, app_metadata{provider}, user_metadata{sub,...}},"metadata":{...}}`. Not executable by `anon` or `authenticated`; EXECUTE for `supabase_auth_admin`, which has no direct privilege on `invite_claims`. `to_regclass('public.spike_hook_events')` is null.
- `public.withdraw_my_consent() returns void`: for the signed-in caller sets `withdrawn_at = now()` on their live `privacy_notice` and `family_visibility` rows and nothing else; a second call changes nothing; `owner_must_transfer` (P0001) for an owner with other members; 42501 for anon; `authenticated` only.
- `public.consent_text_versions(kind, text_version)` and `public.rate_limit_hits` exist; clients have no privilege on either. Every `SECURITY DEFINER` function in `public` and `app` sets an empty `search_path`; the only function `anon` can execute is `public.ping()`; `authenticated` has no column privilege to INSERT or UPDATE `accounts`, `memberships`, `invite_claims`, `consent_records`.
- `app.my_group_id() returns uuid` (ADR-003): the caller's group only while both `privacy_notice` and `family_visibility` records exist with `withdrawn_at is null`; executable by `authenticated`, not `anon`. `profiles` and `groups` are readable only through it (consent is enforced by RLS).
- `public.redeem_invite(p_token_hash bytea, p_account_id uuid, p_privacy_text_version text, p_family_text_version text, p_method text, p_now timestamptz default now()) returns uuid` (the group id), `service_role` only. In one transaction, checking in this order and raising `P0001` with these messages: `invite_unusable` (no such hash), `invite_used`, `invite_expired` (`expires_at <= p_now`), `already_member`, `claim_expired` (no claim for this account's email, read from `auth.users`, and this invite with `expires_at > p_now`), `claim_mismatch` (the claim's `google_sub` does not equal the `provider_id` of the account's `auth.identities` row with provider google), `consent_missing` (a text version not published, not `<label>-<hash>`, or a method outside the list), `owner_exists` (owner invite for a family that has an owner), `handover_invalid` (`claim_profile_id` already has an account or is in another family). On success: inserts the account (name from the claim), the own profile (or links `claim_profile_id`: sets its `account_id`), the membership with the invite's role, two consent records (`privacy_notice`, `family_visibility`; capacity `self`; method `p_method`; `granted_at = p_now`), sets `used_at`/`used_by`, deletes the claim. A failure leaves no row and keeps the claim.
- `consent_records`: clients can only read: their own rows, or their own family's if owner (never another family's); no client INSERT, UPDATE or DELETE (withdrawal is only through `withdraw_my_consent()`). `invites`, `invite_claims`: no client privileges at all.

## 5. Edge Functions (CI job `functions`)
All three set `verify_jwt = false` in `config.toml` and authenticate themselves, like the ops functions. Errors are `{"error": "<code>"}`; no body or token is ever logged.
| Function | Request | Success | Errors |
| --- | --- | --- | --- |
| `invite-preview` | POST `{token}` (no auth) | 200 `{family_name, inviter_first_name, member_count}` and nothing else; `inviter_first_name` is `''` for a bootstrap invite (the family has no creator yet) | 400 `invite_unusable` identical for unknown, used, expired, and for a malformed body; 429 `rate_limited` |
| `prepare-invite` | POST `{token, google_id_token, nonce}` (no auth) | 200 `{ok:true}`; writes or replaces one claim for the verified email, `expires_at` about now + 10 min, with the ID token `name` | 400 `invite_unusable`; 409 `invite_used`; 410 `invite_expired`; 401 `id_token_invalid` for every ID token problem (signature, `iss`, `aud` = `GOOGLE_WEB_CLIENT_ID`, `exp`, `email_verified`, nonce); 429 `rate_limited`. Writes nothing on any error |
| `redeem-invite` | POST `{token, consent:{privacy_notice:{text_version}, family_visibility:{text_version}}, method:'button'}` with `Authorization: Bearer <access token>` | 200 `{ok:true}`; email and user id come from the verified session, role and family from the invite; other body fields are ignored | 401 `unauthorized` (no, garbage, or publishable-key-only bearer); 400 `consent_missing`, `invite_unusable`; 409 `invite_used`, `already_member`; 410 `claim_expired`, `invite_expired`; 403 `claim_mismatch` |
Test-only trust: when `FHR_TEST_OIDC_JWKS_URL` is set (and passes `isAllowedJwksOverride`, `backend/supabase/functions/_shared/oidc-override.ts`, unit-tested), `prepare-invite` fetches signing keys from it instead of Google's; the issuer is always Google's; the variable is set only by `ci.yml` (guard test). `prepare-invite` also checks `nonce`: the token's claim must equal `sha256hex(request nonce)`, and a token without a nonce claim is refused. `GOOGLE_WEB_CLIENT_ID` is `fhr-standin-client` in CI. Rate-limit hits are kept in `public.rate_limit_hits` (service role only; the tests clear it). Limit values are open (THREAT_MODEL proposes 20 an hour per IP and 10 per token for preview, 10 an hour per IP and per Google `sub` for prepare); the test needs only that a 429 shows within 60 calls.
`FUNCTIONS_LOG_FILE`: CI starts `supabase functions serve` with its output appended to this file; `STORY-067.no-token-in-logs.int.test.ts` throws if it is unset.
Admin script (proposal, Q3): `node backend/supabase/scripts/bootstrap-owner.ts --family-name <n> --display-name <n>` with `SUPABASE_DB_URL`, `WEB_ORIGIN`.

## 6. Stand-in OIDC provider (OD-019)
`e2e/support/standin-oidc.ts` (written and self-tested: `ops/test/STORY-085.standin-oidc.test.ts` passes today). `node e2e/support/standin-oidc.ts` listens on `$STANDIN_HOST:$STANDIN_PORT` (default `127.0.0.1:54990`; set `STANDIN_HOST=0.0.0.0` only where a container must reach it), issuer `$STANDIN_ISSUER` (CI sets `https://accounts.google.com`, behind a per-run CA and DNS shim owned by backend-engineer under `backend/supabase/scripts/ci-only/`, which refuses to run unless `CI=true` and `GITHUB_ACTIONS=true`). It generates an RSA key at start (nothing secret committed) and serves `/.well-known/openid-configuration`, `/jwks.json`, `POST /mint` (any claim, including bad ones: wrong audience or issuer, expired, no email, no nonce, bad signature), `GET /token?identity=<owner|sister|brother|stranger|cancel>&nonce=` and `POST /__identity`. The `nonce` claim is whatever it is given (callers pass the sha256 hex). Identities use `@example.test`.
The guard test `STORY-085.standin-not-in-prod.test.ts` pins where all of this may appear (section 1a) and the Supabase configuration (Google only, everything else off, hook on, sign-up on only with the hook).

## 7. UI contract (web and Android)
Consent screen numbering: the design's CN-1..CN-4 are CONSENT.md's C2, C3, C4, C6 (CN-1 = C2 what we keep, with the policy link, the "18 or over" sentence, the data list and purposes, no ads and no sale; CN-2 = C3 family visibility; CN-3 = C4 where data lives; CN-4 = C6 please read). Assertions follow the CN numbers.
Route and test-id contract, so the same ids work in Vitest, Playwright and Maestro (web `data-testid`, React Native `testID`):
`/` signed out: sign-in screen (`signin-google`, `invite-link-input`, `invite-link-use`, `invite-link-error`, link to `/privacy`); signed in: Home (`home-title`, `signout-button`, `settings-open`). `/join#t=<token>`: `invite-preview` (contains inviter first name and family name), `invite-join`, then `consent-step` ("Step n of 4"), `consent-body`, `consent-next`, `consent-understood` (checkbox), `consent-agree`, `consent-not-now`, `consent-decline`, `consent-acknowledge` (CN-4 "I understand", starts Google); problems: `invite-problem` ("This invite can't be used", "You're already in a family"); invite-only: `invite-only-title`. `/privacy` and `/delete-account` are public. Also: `consent-back`, `consent-policy-link` (the CN-1 link to the policy), `signin-privacy-link` (mobile, opens the in-app policy with no session), `privacy-policy-title` (mobile in-app policy). Android also: `lock-screen`, `lock-unlock`, `lock-toggle`, `lock-explain`, `lock-open-system-settings`, `settings-back`.
Components (names are what the unit tests import): `apps/{web,mobile}/src/SignInScreen.tsx` (`onContinueWithGoogle`, `onUseInviteLink` (web) / `onUseInvite`, `onOpenPrivacy` (mobile), `status?: 'idle'|'offline'|'cancelled'|...`), `InviteOnlyScreen.tsx`, `ConsentSettings.tsx` (`agreedAt`, `policyVersion`, `onDeleteAccount`, `onOpenPolicy` (mobile)), mobile `LockSettings.tsx` (`enabled`, `explain`, `onToggle`, `onOpenSystemSettings`), mobile `src/secure-window.ts` (`createSecureWindow({preventScreenCaptureAsync, allowScreenCaptureAsync})` with `enter(): Promise<boolean>`, `leave()`, `isSecure()`), mobile `src/token-storage.ts` (`createSecureTokenStorage(secureStore)` with `getItem/setItem/removeItem`; must cope with values over 2048 bytes and keys outside `[A-Za-z0-9._-]`, UNVERIFIED limits, defensive). All strings come from the catalogue (the pseudo-locale checks prove it).
E2E build flags (test builds only, never in a deploy workflow; `scripts/ci/check-no-standin-in-artefacts.ts <folder>...` fails any release or deploy build that contains them): web `VITE_E2E_STANDIN=1` makes the Google step call `window.__FHR_E2E_GOOGLE__.getIdToken(hashedNonce)` (the app passes `sha256hex(raw nonce)`), which rejects with an `Error('cancelled')` on a cancelled prompt; Android `EXPO_PUBLIC_E2E_STANDIN=1` asks the stand-in at `http://10.0.2.2:54990/token?nonce=<hashed nonce>` and handles `fhr-e2e://identity?name=<name>` by `POST /__identity`. The web build also needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` and a CSP `connect-src` for the Supabase URL (today `'self'` only). `<meta name="referrer" content="no-referrer">` on the join page (`vite preview` ignores `_headers`).
CI wiring to write (devops-release): start the stand-in in `functions`, `web-e2e` and `android`; set `STANDIN_ISSUER=https://accounts.google.com`, `FHR_TEST_OIDC_JWKS_URL` (reachable from the functions container), `GOOGLE_WEB_CLIENT_ID`, `STANDIN_URL`, `SUPABASE_PUBLISHABLE_KEY`, `FUNCTIONS_LOG_FILE`; change `config.toml` as pinned by the guard test `STORY-085.standin-not-in-prod.test.ts` (Google on with `env()` client id and secret, every other provider, email, phone, web3, third-party off, hook on, three `[functions.*]` blocks, `enable_signup = true`); ci jobs that use the stand-in have no environment, no secrets and `permissions: {contents: read}`; no job uploads the PKI folder; the deploy and release workflows run `check-no-standin-in-artefacts`; `scripts/ci/run-maestro.sh` seeds invites (`INVITE_LINK`, `USED_INVITE_LINK` with `-e`), sets the emulator PIN `1234` for the lock flows, sets the stand-in identity before the flows that say so, and runs `assert-joined` after `STORY-091-consent.yaml` (exactly 1 auth user, 1 account, 1 profile, 1 membership and 2 consent records with the `CONSENT_VERSIONS` versions). `assert-no-rows <email>` (zero auth user, account, profile, membership, claim and consent rows) is for the decline-only flow, which is deferred (section 11).

## 8. Test tooling notes
- Mobile screen tests render with `react-dom/server` and a `react-native` test double (`apps/mobile/test/helpers/rn-stub.tsx`, modules mocked with `vi.mock`). `react-dom` 19.3.0 is now a devDependency of `@fhr/mobile` (lockfile updated, alias removed).
- The Maestro flows use `id:` for test ids, `assertVisible` with `enabled:`/`checked:`, `pressKey`, `openLink`, `${ENV}` from `-e`. All parse as valid YAML (checked with `yaml`); none has been executed (no emulator here).

## 9. Facts: settled by the spike, and still unverified
**Settled by the backend spike (GoTrue v2.199.0, CLI 3.7.0, 19 Dec 2026; team lead's citations):**
1. HTTP shape: `POST /auth/v1/token?grant_type=id_token`, body `{provider, id_token, nonce}`, headers `apikey` and `content-type` (`flow.ts` matches).
2. The Google issuer is hard-coded (`internal/api/token_oidc.go:69-73`, `provider/google.go:29`); the stand-in therefore runs as `https://accounts.google.com` behind a per-run CA and DNS shim.
3. Nonce: Auth compares `sha256hex(request nonce)` with the token's `nonce` claim (`token_oidc.go:302-304`).
4. Hook: `[auth.hook.before_user_created] enabled, uri = "pg-functions://postgres/public/<fn>"`, a `function(event jsonb) returns jsonb` granted to `supabase_auth_admin`; reject with `{"error":{"http_code":403,"message":"invite_only"}}`; the client sees 403 `{"code":403,"error_code":"unknown","msg":"invite_only"}`; the hook runs only on user creation.
5. `enable_signup = false` blocks before the hook (`hooks.go:100-104`, 422 `signup_disabled`), so it must be `true`.
6. Seeding `auth.users (id, email)` works (also shown by the pgTAP runs on 19 Dec 2026).
7. Hook event fields, confirmed by the backend engineer on the real stack (GoTrue v2.199.0): provider is `event->'user'->'app_metadata'->>'provider'` (`google`; also `providers = ["google"]`); the Google subject is `event->'user'->'user_metadata'->>'provider_id'` (= `sub`); email is `event->'user'->>'email'`; issuer is `user_metadata.iss`; `identities` is empty at hook time and must not be used. pgTAP pins: a claimed email through provider `apple`, or with no provider, is rejected.
8. Auth accepts a sign-in when neither the request nor the token has a nonce (`token_oidc.go:296-300`, real 200). So `prepare-invite` refusing a token with no nonce claim and a request with no nonce is the only nonce enforcement; `STORY-067.accept-invite.int.test.ts` pins it.
**Still UNVERIFIED (nobody could read the vendor pages):**
9. expo-secure-store: the 2048-byte value limit and the key character set (the fake enforces them defensively); expo-screen-capture `preventScreenCaptureAsync` setting `FLAG_SECURE`; the device-credential fallback of expo-local-authentication or BiometricPrompt. All three are behind adapters.
10. That Maestro can type into the system credential prompt (`STORY-078-app-lock.yaml`), and `extendedWaitUntil` with an invisible marker as a plain wait.
11. That `supabase functions serve` output can be appended to `FUNCTIONS_LOG_FILE` by the CI step.
12. Whether Auth invalidates a short-lived access token at logout (the H2 post-logout test is marked UNVERIFIED and may need to expect the token to stay valid until it expires; the refresh token is revoked, which the M11 tests pin).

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
backend/supabase/functions/tests/STORY-086.bootstrap.int.test.ts
backend/supabase/functions/tests/STORY-086.invite-only.int.test.ts
backend/supabase/functions/tests/STORY-091.no-rows-before-consent.int.test.ts
backend/supabase/functions/tests/STORY-091.orphan-purge.int.test.ts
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
packages/core/test/STORY-085.google-nonce.test.ts
packages/core/test/STORY-085.oidc-override.test.ts
apps/mobile/test/STORY-085.google-adapter.test.ts
apps/web/test/STORY-085.google-adapter.test.ts
ops/test/STORY-091.release-texts.test.ts
```
All of the above are unconditional now (Q3 decided). The four slice 1 files amended for Q1 (`STORY-093-home-smoke.spec.ts`, `STORY-095-api36-smoke.yaml`, `STORY-093-pseudo-locale.yaml`, `SLICE1_ACCEPTANCE.md`) are already protected and go back on the list unchanged in name.

## 11. Deliberately deferred (with reasons)
| Criterion | Reason | Where it lands |
| --- | --- | --- |
| STORY-067 AC10 verified App Link, in-app QR scanner | needs the deployed web origin with `assetlinks.json` and the release signing fingerprint (OD-022 open); the QR scanner and its camera permission are UI not in slice 2 | slice 3 / 10; manual check on the release APK |
| STORY-067 AC12 activity_log `join` | `activity_log` is STORY-070 (slice 3) | slice 3, added to `STORY-067_redeem_invite.test.sql` then |
| STORY-066 create-invite, QR, owner list; STORY-065 handover for existing managed profiles | slice 3. Slice 2 seeds invites by SQL. **Slice 3 `create-invite` must refuse `role = owner`** (L6): owner invites exist only through the bootstrap script. `redeem_invite` already refuses a second owner and a handover of a claimed or foreign profile (pgTAP) | slice 3 |
| Under-18 handover refusal (compliance: a profile of a person under 18 cannot be handed over to a new account) | needs `profiles.date_of_birth`/`is_minor` and the child-profile flow (STORY-064, STORY-092) | slice 3 |
| STORY-056 schema tests, STORY-058 behavioural RLS (cross-group), STORY-062 | slice 3. `STORY-058_rls_all_tables.test.sql` already covers every new table (RLS enabled, forced except `memberships`/`profiles`) and failed on my first reference schema, which shows it works | slice 3 |
| STORY-086 AC7 hook timeout | the timeout value and behaviour are unverified; only the error case is tested | when verified |
| STORY-078 AC8-AC12 UI flows (`STORY-078-doctor-mode-exit.yaml`, `STORY-078-doctor-mode-web.spec.ts`) | Doctor Mode does not exist until slice 7. Its lock rules are fully unit-tested now. Doctor Mode with app lock off is OPEN for the owner (section 1a) | slice 7 |
| STORY-078 AC5 real window flag | a unit test cannot see `FLAG_SECURE`; android-qa adds an adb check (`dumpsys window`) to the lock flow after verifying the output on API 36 | android-qa |
| STORY-090 disclaimer criteria | CN-4 is step 4 of the consent sequence; STORY-090's own criteria (string, storage, footers) are not in slice 2 | its own slice |
| STORY-076 and STORY-077 all-routes accessibility | axe runs on the new pages (zero violations) but the route list belongs to those stories | slice 3 onwards |
| `consent_records.account_id` cascades on account deletion | OPEN decision for STORY-088 and counsel: deleting an account removes its consent records, which are the DPDP proof of notice and consent (CONSENT.md section 6, s.6(10)); whether a tombstone or a retained record is needed is not decided. No slice 2 test pins either way | STORY-088 (slice 9), with compliance-reviewer and counsel |
| STORY-091 AC3 on Android: "Not now" and "No, do not join" store nothing | Decision 20 Dec 2026 (qa-lead, agreed with the team lead and android-qa): record the gap now because the Android job is over its time budget. **Coverage meanwhile:** `e2e/web/STORY-091-consent.spec.ts` checks the database at every consent step and after "Not now" and "No, do not join", in three browsers; `STORY-091.no-rows-before-consent.int.test.ts` proves the server writes none of those rows before redeem; the Android flow still proves the UI steps (Not now returns to sign-in, Back, unticked box, the decline button). **Follow-up:** a small decline-only flow `e2e/mobile/STORY-091-decline.yaml` (open the link, Join, CN-1 "Not now", reopen, CN-2 "No, do not join") ending in the harness's `assert-no-rows <email>`; qa-lead writes it when the team lead wires the harness step | the follow-up, when the Android run time allows |
| Rate-limit exact values | OPEN with backend-engineer | when set |
| Re-consent after a new policy version | OPEN with compliance-reviewer; a skipped placeholder in `STORY-091_consent_record.test.sql` marks the place | when decided |

## 12. Questions
Resolved 19 Dec 2026 (team lead): Q1 = A; Q2 = the spike answered it (stand-in as the Google issuer behind a CA and DNS shim, backend-engineer); Q3 = the bootstrap design with conditions; Q4 accepted with the ordering condition; Q5 = `withdraw_my_consent()`; Q6 = my reading; Q7 unchanged (owner, not blocking: Google OAuth client IDs for the manual release check).
Open now:
- **Doctor Mode with app lock off** (owner; section 1a). Options: A) leaving is immediate (tested today); B) leaving needs the device credential even when app lock is off; C) Doctor Mode cannot be opened while app lock is off. Recommendation: B for a health app handed to a stranger, but it changes OD-004, so the owner decides.
- **Whether Auth invalidates an access token at logout** (section 9, item 12).
- **Disagreements with the team lead's list, none blocking:** (1) the "post-logout token cannot redeem" test is kept but marked UNVERIFIED because a short-lived JWT may stay valid until it expires; if so, the test should expect 200 and the control becomes server-side session revocation. (2) `ops/backup.sh` is explicitly allowed in the stand-in scan: it says "stand-in" about the S3 double; the scan also proves it carries no sign-in switch. (3) I kept `FHR_TEST_OIDC_JWKS_URL` only; there is no issuer variable any more.

## 13. Known limits of these tests
- **Run for real on 19 Dec 2026:** the pgTAP files (against the local Supabase stack, real pgTAP 3.36 runner), the unit tests, lint and the stand-in self-test. **Never run:** the integration tests, the Playwright specs and the Maestro flows (no Edge Function runtime, no CI shim, no emulator in the QA container). They type-check, lint, and Playwright lists them.
- The pgTAP files pass 211 checks against a throwaway reference schema written only to prove the tests are satisfiable and consistent (not committed); against the empty schema each file stops at the first missing table or function. The reference caught three defects in my tests (a non-existent `has_any_table_privilege`, two plan counts) and showed that `STORY-058` fails for a table without FORCE RLS.
- The core and screen tests were each run against throwaway reference implementations to prove they can pass, then the references were deleted.
- The stand-in proves our code path, never Google's configuration (RELEASE_GATES G17 still needs the owner's manual sign-in).

## 14. How each layer was run on 19 Dec 2026
`supabase start --workdir backend` (excluding studio, mailpit, imgproxy, vector, logflare, edge-runtime, realtime, postgres-meta) and `pnpm db:test` ran for real. Without the implementation: STORY-058 and STORY-097 pass (slice 1); STORY-067, 086 and 091 fail at the first missing table or function. With a reference implementation applied by hand: all five files pass, 211 checks. Output is in the report that accompanied this revision.

