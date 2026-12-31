# Threat model (MVP: Android APK + web app)

Status: Approved with discovery (OD-001 to OD-021, 19 Dec 2026) · Date: 19 Dec 2026, updated 20 Dec 2026 (S8, F12 and open item 1 from `docs/security/reviews/slice-3-pr1-2.md`; 6.12, R13 and R14 from the PR 3 and PR 4-5 reviews; R13 mitigated in the final slice 3 review) · Owner: security-engineer ·
Reviewers: team lead, backend-engineer, android-developer, react-developer, devops-release

Companion: `docs/adr/ADR-encryption-readiness.md` (encryption now and in v1.1, plus **backup
security** in its Part B). Team-lead ADRs this document checks against: ADR-003 (schema and RLS),
ADR-004 (storage and signed links), ADR-005 (keep-alive, backups), ADR-006 (offline cache),
ADR-009 (APK and update check).

Conventions: **OPEN** means not decided; it needs the owner or the team lead. "Proposal" means a
tool or name suggested by security, not yet chosen. Facts are cited as [Sn] (list at the end, all
read on 19 Dec 2026). Severity uses High / Medium / Low for likelihood x impact on this family
app (about 15 people, invite-only, public repo).

---

## 0. Items for the owner (escalations)

These follow from fixed owner decisions. On 19 Dec 2026 the owner accepted every
discovery recommendation (docs/OWNER_DECISIONS.md, OD-001 to OD-021). The table records what was
decided and the risk that remains.

| # | Decision | Residual risk before | Decided mitigation | Residual risk after |
| --- | --- | --- | --- | --- |
| E1 | Documents are not backed up beyond the 30-day trash | **High (availability).** Loss, suspension or compromise of the Cloudflare or Backblaze account, or a bug in the purge job, would destroy documents permanently. The database dump keeps the extracted values but not the PDFs. | Every quarter the owner exports the family's data to an offline drive, using an owner-only "export everything I can see" added to REQ-035 (**OD-003**, decided 19 Dec 2026; approved scope addition that does not widen who sees what). Considered and not chosen: R2-to-B2 replication, which doesn't fit the free tier. | **Medium.** The export does not remove the risk; it caps it. A provider loss now destroys at most the documents uploaded since the last export: up to one quarter, about **0.26 GB** at the owner's estimate of +1.05 GB a year, or roughly a quarter of a year's uploads. That assumes the export was done on time. A missed quarter doubles the window, and an export older than the trash also misses documents restored or replaced since then. The offline drive itself is a second single copy: it can fail, and it holds plaintext health data, so it should be an encrypted drive kept at home. Values stay safe in the nightly DB dump either way. |
| E2 | Doctor Mode has no lock | **Medium (confidentiality).** The phone is handed to someone else with one person's records open, and the danger is leaving Doctor Mode into the rest of the app. | **OD-004**, decided 19 Dec 2026. Doctor Mode opens from the unlocked app, has no lock and nothing editable while shown. Leaving it (button, system Back, home or recents) needs the app lock, and it closes to the lock screen after 10 minutes untouched. Web has no app lock: Back returns to the app, and 10 minutes idle signs the tab out. | **Low** on Android. **Low-Medium** on web: Back returns to the full app with no lock, so on web the decided controls are the idle sign-out and the user's own care. |
| E3 | Every member sees every profile | **Medium (privacy), growing**, as more families join. | Accepted and explained at consent. Relatives only until an Indian privacy lawyer has reviewed (**OD-009**, decided 19 Dec 2026). | **Medium**, by design; revisit before friends' families join (OD-008, OD-009). |

Restore test: **OD-001**, decided 19 Dec 2026. A monthly CI round trip uses a throwaway key and
prints pass/fail only, because Actions logs in a public repo are public. The owner restores a real
stored dump by hand every quarter. CI never holds a key that decrypts stored dumps. Details:
ADR-encryption-readiness Part B, section B6.

---

## 1. Scope and method

- In scope: the Android app (Expo, Kotlin modules), the web app (React + Vite on Cloudflare Pages),
  Supabase (Auth, Postgres with RLS, Edge Functions), Cloudflare R2 and Backblaze B2 buckets,
  GitHub (public repository, Actions, Releases), the nightly backup and restore.
- Out of scope for the MVP: iOS (REQ-209), on-device document encryption (v1.1, REQ-101),
  doctor share links (v1.1, REQ-103).
- Method: assets, actors, trust boundaries, then STRIDE per boundary. Each threat gets a
  mitigation mapped to a REQ ID or a security requirement (SR-xx, section 7) and a residual
  rating.
- Standards: OWASP MASVS v2 (current release v2.1.0) [S1][S2]. The old L1/L2/R levels were
  removed from MASVS in v2.0.0 and now live as testing profiles in the MASTG [S2]; the profiles
  are named MAS-L1, MAS-L2 and MAS-R in OWASP's material, and some sources also mention a privacy
  profile (MAS-P) that I could not confirm on an official page. **Target: MAS-L2** for the
  Android app (it holds health data) and the MASVS-PRIVACY controls; **not MAS-R** (no
  anti-tamper or anti-reversing: the code is public anyway, and security must not depend on
  hiding it). Web app and API: **OWASP ASVS 5.0.0** (stable, 30 May 2025) [S3] at level 2 as set
  in the security-engineer role file; I did not confirm the level definitions inside 5.0.0, so
  qa-lead should check the level mapping when writing test cases.

## 2. System and trust boundaries

```
 [Phone: Android app]──TLS──┐                      ┌──[Google OAuth]
   B1 device boundary       │                      │
                            ├──> [Supabase Auth + PostgREST + Postgres/RLS]  B2
 [Browser: web app]──TLS────┤          │
   served by Cloudflare     │          └──> [Edge Functions (secret key, storage creds)]  B3
   Pages  B6                │                         │ presign (<= 300 s)
                            └──PUT/GET signed URL──> [R2 bucket | B2 documents-overflow]  B4
 [GitHub: public repo, Actions, Releases]  B5
   keep-alive ──> Supabase REST (publishable key)
   backup ──pg_dump──> age (public key) ──> B2 db-backups
   release ──> signed APK ──> GitHub Releases ──> phones (update check)
   deploy ──> Cloudflare Pages
```

| ID | Boundary | What crosses it | Who is trusted inside |
| --- | --- | --- | --- |
| B1 | Device (Android app, its private storage, Keystore) | Shared files from WhatsApp/Gmail/Files, camera images, deep links, user input; session tokens; the offline cache | The app process and Android Keystore. Not trusted: other apps, files, links, anyone holding the phone. |
| B2 | Supabase Auth + database (PostgREST) | Every API call carries the publishable key, which is **public**, and a user JWT | Postgres RLS is the only authorisation boundary. Not trusted: the client, its key, anything the client claims. |
| B3 | Edge Functions | JWT-authenticated requests; secrets (Supabase secret key, R2/B2 keys); job secrets from GitHub | The function code. Not trusted: request bodies. |
| B4 | Object storage (R2, B2) | Presigned PUT/GET from clients; S3 API calls from Edge Functions; backups from GitHub | The provider at rest. Not trusted: anyone holding a signed URL. |
| B5 | GitHub (repo, Actions, Releases, secrets) | Code from agents/PRs, third-party actions and packages, scheduled jobs with secrets, the signing key | Protected `main` and reviewed workflows. Not trusted: PRs, forks, dependencies, issue/PR text. |
| B6 | Cloudflare Pages (web origin) | The web app's HTML/JS, its headers (CSP), the Android App Links file | The deploy pipeline. Not trusted: other origins, browser extensions. |

## 3. Assets

| ID | Asset | Where | Confidentiality / integrity / availability need |
| --- | --- | --- | --- |
| A1 | Documents (optimised PDFs and images) | R2 or B2 `documents-overflow`; own profile also in the encrypted offline cache | C: High (health, sensitive personal data under DPDP). I: High. A: High, **no backup** (E1). |
| A2 | Lab values, page text, medicines, insurance, profiles | Postgres; own profile in the offline cache | C: High. I: **High**: a wrong number shown to a doctor is a safety issue (every value traceable to its page, REQ-008). |
| A3 | Emergency card (blood group, allergies, conditions, medicines, contact) | Postgres; own profile cached offline (REQ-019) | C: Medium-High. I: High (safety). A: High (must work offline). |
| A4 | Session tokens (access JWT, refresh token) | Phone: secure store; browser: browser storage | C: High. A refresh token does not expire and is single use [S5]. |
| A5 | Invite tokens | In links and QR codes; hash in `invites` | C: High until used (it is the only gate to joining, REQ-034). |
| A6 | Backup dumps | GitHub runner (transient, plaintext in memory), B2 `db-backups` (age-encrypted) | C: High (whole database incl. `auth`). A: High (only DB recovery path). |
| A7 | Backup decryption key (age identity) | Owner's offline custody (Part B of the ADR) | C: Critical; I/A: loss = all backups useless. |
| A8 | APK signing key | GitHub environment secret + owner's offline copy | I: Critical (signs updates every phone accepts). A: loss = everyone reinstalls. |
| A9 | Provider credentials: Supabase secret key and DB password, R2 token, B2 keys, Cloudflare API token, job secret | Supabase Edge Function secrets, GitHub secrets | C: Critical (secret key bypasses RLS [S4]; DB URL reads everything). |
| A10 | Owner accounts: GitHub, Google, Supabase, Cloudflare, Backblaze, Android Developer Console | Owner | Compromise of any one = compromise of what it hosts. |
| A11 | Activity log | Postgres | I: High (who saw/deleted what, REQ-026). |
| A12 | Source code, fixtures | Public repo | C: none (public by design). I: High. Must never contain real PHI or secrets (CLAUDE.md). |

## 4. Actors

| ID | Actor | Capability | Goal |
| --- | --- | --- | --- |
| T1 | Finder or thief of a **locked** phone | Physical access, no PIN | Read records, resell phone |
| T2 | Someone with an **unlocked** phone (relative, clinic staff, child) | Uses the UI for minutes | Curiosity; read another member's records; delete things |
| T3 | Curious outsider with the **public APK and public repo** | Decompiles the APK, reads all code, the publishable key and the project URL; calls the API directly | Read or write data without an invite; enumerate users; abuse free quotas |
| T4 | **Malicious or curious group member** (any role, incl. viewer) | Valid account, valid JWT, the app and the raw API | Exceed role: edit others' values, restore/delete, read other groups, hide traces in the activity log, keep access after removal |
| T5 | **Compromised provider account** (Supabase, Cloudflare, Backblaze, Google) or **GitHub account** | Full control of what that account hosts; on GitHub: secrets, workflows, releases, Pages deploy | Exfiltrate everything; push a malicious APK or web build |
| T6 | Holder of a **leaked backup** | The encrypted dump file | Decrypt it |
| T7 | Sender of a **malicious shared file** (WhatsApp, email) | Crafted PDF/image that a family member shares into the app | Crash, code execution in the parser, script execution on web, prompt-inject Gemini Nano, plant false values |
| T8 | **Compromised dependency** (npm, Gradle, GitHub Action) | Code that runs in the app, in CI with secrets, or in the web origin | Steal tokens or secrets; exfiltrate data |
| T9 | Network attacker (public Wi-Fi) | Observe/modify traffic | Read tokens or documents |

## 5. STRIDE per boundary

Columns: threat, mitigation (REQ or SR, section 7), residual. "Owner decision" marks a constraint
that is fixed.

### B1 Device (Android app)

| ID | STRIDE | Threat | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| D1 | S | T2 uses an unlocked phone to open the app as the owner | App lock with biometric or device credential, locks after 5 min in background (REQ-029); lock on cold start | Low-Med |
| D2 | I | T1 extracts the offline cache from storage | SQLCipher DB + AES-GCM files, keys in Android Keystore (ADR-006, SR-10); cache holds own profile only (REQ-030); not in Android backup (`allowBackup=false`, SR-12) | Low |
| D3 | I | Session tokens copied from the device or from a cloud/device backup | Tokens only in `expo-secure-store` (Keystore-encrypted, not preserved on uninstall, must be kept out of Auto Backup [S24]; `allowBackup=false`, SR-12); never in AsyncStorage or logs (SR-11, SR-12) | Low |
| D4 | I | Records visible in the recent-apps thumbnail, screenshots, screen share | `FLAG_SECURE` on record screens, which blocks screenshots and non-secure displays [S25]; the visit summary is the way to share (REQ-018) (**OD-020**, decided 19 Dec 2026) | Low |
| D5 | T | A malicious app sends a crafted intent or deep link (fake invite, path traversal, `file://` URI) | Share target accepts only `ACTION_SEND`/`SEND_MULTIPLE` with allowed MIME types; copy the stream from the `content://` URI into app-private storage, ignore the provided file name, sniff magic bytes (REQ-002, SR-20); invite links via verified Android App Links (SR-31) | Low |
| D5a | S/T | A link takes a signed-in person past the "About you" step (the emergency link opens its screen; "already a member" has a Back that goes to Home) | **Open** (lost-link review L3, 23 Dec 2026). Screen order only: the server hides the family's data until the age is confirmed (STORY-100). Fix: act on these two links only after the start checks have passed | Low |
| D6 | T/E | Malicious PDF/image exploits the on-device parser (T7) | Section 6.8 (size, page and time limits; platform renderer; no JS; rewrite on optimisation) | Medium |
| D7 | I | Health data in logcat, JS console, crash reports | Section 6.7 (no crash SDK, log scrubbing, CI lint) | Low |
| D8 | R | User denies having deleted a document | Server-side activity log written by triggers, not by the client (REQ-026, SR-41) | Low |
| D9 | I | Gemini Nano output leaks or is manipulated by document text (prompt injection) | On device only; structured output only; every AI value goes to review, never straight to charts (REQ-010); the model gets no tools and no network | Low |
| D10 | S | A tampered or fake APK installed from elsewhere | Signed APK only from GitHub Releases; Android rejects updates with a different signer (ADR-009); package + cert registered in the Developer Console [S27]; install guide warns against other sources | Low-Med |
| D10a | S/T | The update check offers a wrong, older or foreign file (STORY-089) | The app offers only a higher version, and only an `.apk` from the release downloads of this repository under that version's tag, also when it reads its saved copy. It downloads and installs nothing itself: the browser and Android do, and Android refuses an update with another signing key. The request carries no account, token or cookie. **Residual:** whoever controls the GitHub repository can show a false offer, so the owner never renames, transfers or deletes the repository or the account while installed apps use this address, and nobody uninstalls the app to make an update fit | Low |
| D10b | T/I | Information of one person is saved for, or shown as, another person (state kept, or an answer that comes late, after the person on screen changed) | Every write names the person it is for, and the server checks the right to write. **Open:** P1 (High, emergency card on the web, before any release), P2 to P4 (Medium) in `reviews/2026-12-23-pr-reviews.md`. Report screen and Trends drop answers for another person. | High until P1 is fixed, then Low |
| D11 | I | Removed or leaving member keeps cached data | Cache wiped on membership removal and 401 (ADR-006 item 6); cache only ever holds the member's own profile, which a leaver takes anyway (REQ-025) | Low |

### B2 Supabase Auth + Postgres (RLS)

| ID | STRIDE | Threat | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| S1 | E | T3 calls PostgREST with the public key | **Expected.** The publishable key is safe to expose and only reaches what RLS allows [S4]; RLS enabled on every table in exposed schemas and forced on all except `memberships`/`profiles` (SR-01), default grants to `anon`/`authenticated` revoked [S6]; CI test that fails if any table lacks RLS (SR-01, SR-02) | Low |
| S2 | E | T4 exceeds role (member edits another profile, viewer writes, caregiver restores others' uploads) | Role matrix in RLS with pgTAP allowed/denied test per cell (REQ-023, ADR-003) | Low |
| S3 | E | Cross-group read via a view, RPC or `SECURITY DEFINER` function | Views `security_invoker = true`; definer functions with `search_path = ''`, not in an exposed schema, each with a pgTAP test [S6] (SR-03) | Low-Med |
| S4 | E | Authorisation based on user-editable data | Never `user_metadata` in policies [S6]; role read live from `memberships`, not from JWT custom claims, so removal takes effect on the next request (SR-04) | Low |
| S5 | S | T3 creates an account without an invite | The Before User Created hook (listed for Free and Pro [S8]) allows sign-up only for an email with a live `invite_claims` row written by `prepare-invite`. `accounts` and membership rows are created only by `redeem-invite`. An auth user without an `accounts` row still sees nothing, and orphan auth users are purged after 24 h (REQ-034, ADR-003, section 6.2). | Low |
| S5b | S | Someone gets into a member's login with **another Google account**. Auth (v2.199.0, read 31 Dec 2026) adds a second identity to an existing user, without asking the hook of S5, when (a) another Google account carries the member's email address (a company or family domain gives an address to a new person; `internal/models/linking.go`), or (b) `/token?grant_type=id_token` is called with `link_identity` and the member's access token (`internal/api/token_oidc.go`), which turns a stolen session into a login for good. **"Manual linking off" does not cover (b)** | Trigger `one_identity_per_user` on `auth.identities` refuses the second identity and Auth gives no session (migration `20261222113000`, STORY-086 AC9). With "Confirm email" off, Auth would also take an address Google has **not** verified for a verified one: it is on in `config.toml`, and `ops/deploy-smoke.ts` fails the deploy when the hosted project has it off. A passkey would be another way to keep a stolen session for good: passkeys stay off, and the same check fails when they are on. A real change of account goes through the operator, who confirms the person by voice and needs the old address (`docs/ops/NEW_GOOGLE_ACCOUNT.md`) | Low. An operator who is talked into a switch hands the login over. Until the first deploy it is not verified that the hosted project lets a migration create this trigger; if not, that deploy fails |
| S6 | S | Stolen refresh token used indefinitely | Refresh tokens do not expire; reuse outside the 10 s interval revokes the whole session [S5]. Session time-box and inactivity timeout are **Pro plan only** [S5], so they are not available at $0. Mitigations: keep reuse detection on; app lock; sign-out revokes; owner can remove a member (RLS blocks immediately) | Medium |
| S7 | I | Account enumeration (who is a member) | No public endpoint returns membership; `redeem-invite` gives one generic error for invalid/expired/used | Low |
| S8 | T | Member rewrites or deletes activity log | `activity_log`: RLS enabled and forced; `authenticated` has SELECT only (own group, `app.my_group_id()`), `anon` nothing; no role has UPDATE, DELETE or TRUNCATE, `service_role` included (SELECT and INSERT only, all its other privileges revoked explicitly because Supabase's default privileges grant it ALL on new `public` tables); entries are written only by `SECURITY DEFINER` functions in the same transaction as the action, and deleted only by `purge_activity_log`, which refuses a `p_now` in the future (SR-41; slice 3 review L3, L4, decided 20 Dec 2026). A holder of the secret key can still delete a family's group and its entries with it (S10) | Low |
| S9 | D | T3 floods the API to exhaust the free tier (0.5 GB DB, egress) | RLS returns nothing to non-members; inserts need membership; size caps on text columns; usage alert at 70% (ADR-005) | Medium |
| S10 | I | Leaked secret key or DB password = RLS bypass | Secret key only in Edge Function secrets [S4]; DB pooler URL only in the `ops` environment and `SUPABASE_DB_PASSWORD` only in `production` (canonical table, ADR B8); never in the app or repo; secret scanning (section 8); rotate on suspicion. Prefer new `sb_publishable_`/`sb_secret_` keys over the legacy `anon`/`service_role` JWTs, which Supabase is deprecating in early 2027 [S4] (SR-05) | Low-Med |
| S11 | T | A writer sends a false `text_source` or `confidence`, so a value read by OCR or in doubt is stored as `auto_accepted` (PR #120, migration 20261222080000) | The server stores `auto_accepted` only for a digital PDF, a `text_layer` page, a marker, value and unit, and confidence of at least 0.99; everything else becomes `pending`. The page source and the confidence are the client's own report, so this stops a fault or an old build, not a writer who lies. Accepted: the same person may confirm any value anyway, and an `auto_accepted` value is drawn hollow, "Unverified", until confirmed. Lost: the value names no account, only the upload does. **Revisit** if `auto_accepted` is ever drawn like `confirmed`, or if people outside the family get write access | Low |
| S12 | I | `find_duplicates(uuid, text[])` echoes a malformed argument (a document hash) in the error answer and the Postgres log, and also answers GET, which puts the hash in the URL | **Open**, for the next migration batch. It needs a signed-in caller who sends a malformed request with a hash they already hold; the app only calls it by POST with a proper array. Fix: take the hashes as `text`, check them inside the function and refuse GET, as `find_duplicate_documents` does (PR #121) | Low |

### B3 Edge Functions

| ID | STRIDE | Threat | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| F1 | E | A function uses the secret key and forgets the membership check | Functions query with the **caller's JWT** so RLS decides (ADR-004); the secret key is used only for admin flows (purge, deletion, invite redeem) and each such function has a contract test with a non-member and a wrong-role caller (SR-06) | Low-Med |
| F2 | S | Scheduled-job endpoints called by outsiders | `JOB_SECRET` compared in constant time; job endpoints do nothing useful without it; rotate yearly (SR-07) | Low |
| F3 | T | Invite redeemed twice / race | One transaction: `select ... for update`, check `used_at is null and expires_at > now()`, set `used_at` (ADR-003, section 6.2) | Low |
| F4 | I | Function logs contain request bodies, tokens or values | Log only route, status, duration and an error code; no bodies, no JWTs, no signed URLs (SR-50) | Low |
| F5 | D | Invocation quota exhausted by a member's script | Per-account rate limit on `sign-download`/`create-upload` (OPEN value, backend) | Low |
| F6 | S | `prepare-invite` gets a Google ID token minted for another app, or an expired or forged one | Verify the signature against Google's published keys; check `iss`, `exp`, `email_verified` and that `aud` equals our client ID (`GOOGLE_WEB_CLIENT_ID`). Check that the token's `nonce` matches the nonce the app generated for this attempt, the same nonce later passed to `signInWithIdToken`. Section 6.2. | Low |
| F7 | S/T | Replay of a captured ID token or invite token | A claim lives 10 min, is bound to one email and one invite, and is consumed by `redeem-invite`. The invite is single use. The nonce binds the ID token to one sign-in attempt. A second `prepare-invite` for an already used invite fails. | Low |
| F8 | I/D | Invite enumeration or brute force through the pre-auth endpoint | Tokens are 256-bit, so guessing is infeasible. Every failure returns one generic error, whether the invite is invalid, expired, used or the email is already a member. Rate limit per IP and per Google subject (proposal: 10 attempts an hour; value OPEN, backend). Log only an error code. | Low |
| F9 | E | A signed-in member redeems a second invite to join another group | Refused: one group per person (unique `memberships.account_id`, ADR-003) | Low |
| F10 | I | Invite enumeration through the pre-auth `invite-preview(token)` (shown before consent and sign-in, ADR-003) | 256-bit tokens make guessing infeasible. Rate limits apply per IP and per token (proposal: 20 an hour per IP, 10 an hour per token; values OPEN, backend). Expired, used, revoked and unknown tokens all get **one generic error** with the same status and body, and no response says why. Logs carry an error code only, never the token. | Low |
| F11 | I | A leaked invite link reveals family details before sign-in | The preview returns only the family display name, the inviter's first name and the member count. It never returns member names, profiles, roles or health data. Expiry (7 days) and single use limit the window, and the owner can revoke the link. Residual: a person holding a live link learns that the family exists, one first name and its size. | Low |
| F12 | D/T | A stolen owner session or a script floods `create-invite` (rows in `invites` and `activity_log`, database size, invocations) | Owner only; **20 invites an hour per account** (the HMAC-keyed limiter of slice 2, fails closed, 429 `rate_limited`) and **at most 20 open invites per group** (`create_invite`, error `too_many_open_invites`). Values decided by the team lead on 20 Dec 2026 (slice 3 review L5) | Low |

### B4 Object storage (R2, B2)

| ID | STRIDE | Threat | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| O1 | I | Signed URL leaks (shared, logged, in browser history, in `Referer`) | Expiry **300 s** (both providers allow far longer: R2 up to 7 days [S9]; B2 supports presigned URLs [S12], maximum not found in its docs); `Referrer-Policy: no-referrer` (section 6.9); never log URLs (SR-21) | Low |
| O2 | I | Object keys reveal PHI (names, dates, profile) | Random UUID keys only; no metadata headers with names; generic `Content-Disposition` (ADR-004, SR-22) | Low |
| O3 | I | Bucket made public by mistake | Private buckets, no custom domain (R2 presigned URLs don't work on custom domains anyway [S9]); usage job also checks that an unsigned GET returns 403 (SR-23) | Low |
| O4 | I | Provider-side breach of data at rest | R2 encrypts all objects and metadata with AES-256-GCM [S10]; B2 encrypts new uploads with SSE-B2 by default since 14 Sep 2026 [S13]. Provider holds the keys: v1.1 on-device encryption (ADR) closes this | Medium (accepted for MVP, owner decision) |
| O5 | T | Client uploads a different file than declared | PUT signed with content type and length; `complete-upload` HEADs and checks size, type, first bytes and hash (ADR-004, ADR-004 addendum slice 4). Accepted residual (20 Dec 2026, team lead): within the link's life (300 s or less) the uploader can replace the object with other bytes of the same length and type; revisit after the first hosted upload. Accepted gap: no antivirus scan (ASVS 5.4.3, level 2) | Low |
| O6 | D | Account suspension or purge bug destroys documents | No document backup (owner decision); quarterly owner export to an offline drive (OD-003); E1 | **Medium** |
| O7 | E | Storage credentials over-scoped | R2 token Object Read & Write on the documents bucket only [S11]; B2 keys restricted to one bucket each [S14] (ADR-004) | Low |

### B5 GitHub (repo, Actions, Releases)

| ID | STRIDE | Threat | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| G1 | I | Secret or real report committed to the public repo | Push protection on for the repo and the account [S19]; CI secret scan (section 8); `private-fixtures/` gitignored; pre-guard hook | Low-Med |
| G2 | E | Malicious PR or workflow change exfiltrates secrets | Ruleset on `main` (PR + review, no force-push); secrets only in the environments `ops` and `preview` (branch `main` only) and `production` (owner approval per run) (canonical table, ADR-encryption-readiness B8); no `pull_request_target` that checks out PR code; `GITHUB_TOKEN` read-only by default [S18] (SR-60) | Low-Med |
| G3 | T | Compromised third-party action (T8) | Pin actions to full commit SHA [S18]; minimal set of actions; Dependabot for action updates (SR-61) | Medium |
| G4 | S | Attacker signs and publishes a malicious APK | Signing secrets in `production` environment with required reviewer = owner; releases created as **draft**, owner publishes (ADR-009) | Low-Med |
| G5 | D | Scheduled workflows disabled after 60 days without repo activity [S17] → backups stop **and** Supabase pauses | Section 6.10 | Medium |
| G6 | E | Compromised GitHub account (T5) | 2FA with a passkey or security key; few collaborators; the secrets it exposes are listed in section 6.11 so rotation is fast | Medium |

### B6 Cloudflare Pages (web)

| ID | STRIDE | Threat | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| W1 | I/E | XSS or a malicious script steals the session from browser storage | Strict CSP in `_headers` (section 6.9); no `dangerouslySetInnerHTML`; PDF.js with `isEvalSupported: false` and a fixed version (section 6.8) | Medium |
| W2 | T | Malicious web build deployed (compromised CI or Cloudflare token) | Production Pages deploy only from `release.yml` in the `production` environment (owner approval); preview deploy from `main` in `preview`; token scoped to Pages edit (ADR-009) | Low-Med |
| W3 | I | Health data persisted in the browser on a shared family PC | No persistent caching of records on web (ADR-006 item 8); sign-out clears storage; a tab idle for 10 min is signed out (OD-004, decided 19 Dec 2026) | Low-Med |
| W4 | S | Clickjacking | `frame-ancestors 'none'` | Low |
| W5 | I | Preview deployments expose the app with production config | OPEN: disable branch previews, or build previews without production Supabase config | Low |

## 6. Specific analyses

### 6.1 The public publishable key in the APK is expected
The APK and the repo are public, so anyone can read the Supabase URL and key. Supabase documents
the publishable key as safe to expose in mobile apps, source code and CI, and says it does not
protect against reverse engineering; RLS is what decides access [S4]. Therefore:
- Every security property must hold for an attacker who calls PostgREST and Edge Functions
  directly with that key (T3). Hiding the key (obfuscation, MAS-R) adds nothing and is not done.
- Use the new `sb_publishable_...` key from the start; the legacy `anon` JWT is being deprecated
  in early 2027 and stays valid until disabled [S4]. Disable the legacy keys once nothing uses them.
- The `sb_secret_...` key bypasses every RLS policy [S4] and exists only in Edge Function secrets.

### 6.2 Invite tokens (REQ-025, REQ-034)
- Token: 32 bytes from a CSPRNG, base64url (256 bits). Stored only as SHA-256 (ADR-003). With a
  256-bit random token a plain hash is enough; no pepper secret is needed (one fewer secret).
- Expires 7 days after creation, single use, bound to one group and one role (and optionally a
  managed profile for handover, REQ-024). Owner can revoke an unused invite.
- Link form: `https://<web-origin>/join#t=<token>`. The **fragment** is not sent to Cloudflare
  Pages or logged by it; the app reads it. Android opens it through a verified App Link
  (`assetlinks.json` on the web origin) so another app cannot register for the link (SR-31).
  QR codes carry the same link.
- **Flow (ADR-003):**
  1. The app opens the link (token in the fragment, verified App Link).
  2. The app gets a Google ID token on the device, with a fresh random `nonce`.
  3. The pre-auth Edge Function `prepare-invite(token, google_id_token)` verifies both and writes
     `invite_claims` (email, invite, expires after 10 min).
  4. The app calls `signInWithIdToken` with the same ID token and nonce.
  5. The Before User Created hook allows sign-up only for an email with a live claim. The hook
     can reject sign-ups, including OAuth ones [S8a], and is listed for Free and Pro [S8].
  6. `redeem-invite` creates the account and membership and marks the invite used, in one
     transaction. Role and profile come from the invite row, never from the client.

  Consent (privacy notice and family visibility) is accepted **before** any account or profile
  row is created. An already signed-in member cannot redeem a second invite (one group per
  person, F9).
- **`invite-preview(token)`** (pre-auth, before consent and sign-in): threats F10 and F11, requirement SR-32.
- **`prepare-invite` threats (pre-auth, so anyone on the internet can call it):**
  - *ID token audience and nonce:* verify the signature with Google's published keys; `iss` is
    Google; `exp` is in the future; `aud` equals our client ID (`GOOGLE_WEB_CLIENT_ID`), so a
    token minted for another app is refused; `email_verified` is true. The app generates the
    `nonce` for this attempt, and the function stores its hash in the claim. The hook path then
    sees the same token through `signInWithIdToken`, so a token captured from another flow can't
    be used (F6). The exact nonce handling of `signInWithIdToken` must be confirmed against
    Supabase docs in slice 2; that was not verified today.
  - *Replay:* a claim is single use, bound to one email and one invite, and lives 10 minutes.
    A used or expired invite fails. Replaying the same ID token within its lifetime only rewrites
    the same claim for the same person (F7).
  - *Enumeration:* the function returns one generic error for every failure, never "invite
    exists but expired" or "email already a member". Tokens are 256-bit (F8).
  - *Rate limits:* per IP and per Google `sub`. The proposal is 10 attempts an hour; the value
    is OPEN for backend. The function stores no ID token, and its logs carry error codes only:
    no email, no token.
  - *Claim table:* `invite_claims` is not readable by `anon` or `authenticated`. Only the hook
    and `redeem-invite` read it. Expired claims are purged nightly.
- Show the invite in the owner's UI only once; never put it in the activity log, analytics or
  notification text. Sharing an invite over WhatsApp is accepted (it is how families share);
  mitigation is single use + 7 days + the owner seeing who joined (activity log `join`). A person
  who intercepts the link can join with their own Google account if they act first; the owner
  sees the `join` and can remove them (residual Low-Medium).
- Defence in depth stays in place: an auth user without an `accounts` row sees nothing, and
  orphan auth users are purged after 24 h.

### 6.3 Signed links and object keys
Presigned PUT/GET valid for at most 300 s, minted only after the RLS-checked row read (ADR-004).
No PHI in object keys, bucket names or object metadata. The R2 S3 endpoint
`<ACCOUNT_ID>.r2.cloudflarestorage.com` appears in every URL [S9]: the account ID is not a secret
but it is public. The web CSP `connect-src` must list the two storage endpoints. Downloads are
logged as `view` in the activity log, so a member mass-downloading is visible (REQ-026).

### 6.4 Doctor Mode has no lock (owner decision, REQ-017)
Exposure: the phone is handed over with one person's summary and trends open. Within Doctor Mode
that is the intended disclosure to a doctor. The risks are (a) the doctor, assistant or anyone in
the room leaving Doctor Mode and browsing other profiles or documents, (b) the phone left behind
in Doctor Mode, (c) Doctor Mode opened for the wrong person.
Decided controls (**OD-004**, decided 19 Dec 2026). None of them adds a lock to Doctor Mode itself:
1. Doctor Mode opens only from the unlocked app. It is a separate, read-only route stack: one
   profile, no navigation to other profiles, no document list beyond what the summary and trends
   need, and nothing to edit, delete or share.
2. **Leaving Doctor Mode needs the app lock** (biometric or device PIN, REQ-029), whether by the
   button, system Back, or home/recents. The doctor never meets a lock, and the rest of the
   family's data stays behind one.
3. It closes to the lock screen after **10 minutes untouched**, and the background-lock rules of
   REQ-029 still apply. Reason: a phone handed to a doctor can be left behind, while a
   consultation look is about 30 seconds (PRD "Users"), so 10 minutes doesn't cut off a longer
   discussion.
4. The person's name and photo are large at the top, so the wrong person is obvious.
5. Each Doctor Mode session writes one `view` entry for that profile (activity log, kept 12 months
   per OD-021).
6. Web has no app lock. Back returns to the app, and 10 minutes idle signs the tab out.

Residual: Low on Android, Low-Medium on web (E2).

### 6.5 Emergency card (REQ-019)
"Opens in two taps, works offline." The card sits behind the app lock like everything else; a
lock-screen emergency card is not in the MVP (team-lead position, never an owner decision).
Responders can use Android's own lock-screen emergency information; the design team confirms the
wording, which was not verified in docs today. Offline, the device caches the own profile and,
for profiles the user manages, the **emergency card only** (**OD-007**, decided 19 Dec 2026).
The web caches nothing.

### 6.6 Offline cache encryption and wipe (REQ-030)
Agree with ADR-006: SQLCipher via `expo-sqlite` with the `cipher_version` check, AES-GCM file
encryption with a non-exportable Keystore key, own profile only, wipe on sign-out, deletion, 401
and removal. Android backup is off (`allowBackup=false`, SR-12, team-lead decision). Additions:
- Do not use `androidx.security:security-crypto` (EncryptedFile/EncryptedSharedPreferences): all
  its APIs are deprecated in favour of platform APIs and direct Android Keystore use [S23].
- Keys are generated in the Keystore where possible so key material never enters the app process
  and is hardware-bound where the device supports it [S22]; StrongBox is optional, not required
  (Android notes it is slower and not needed for most apps [S22]).
- Wipe must also run when the app starts and finds a cache for a different account ID than the
  signed-in one.
- Residual: a phone that never comes online again keeps its cache until uninstall; it is
  encrypted and behind the device lock (Low).

### 6.7 No health data in logs, errors, analytics or crash reports
- No third-party crash or analytics SDK (CLAUDE.md). Crashes: Android's own reports only.
- App code logs error **codes** only. Release builds strip `console.*` (proposal:
  `babel-plugin-transform-remove-console`) and Kotlin `Log.d/v/i` (R8 rule); `Log.e` messages
  carry codes, never values, names, file names or URLs.
- Edge Functions and CI jobs: no request bodies, no SQL rows, counts and pass/fail only (ADR-005).
- Notifications and share sheets show no values. Error toasts show no values.
- CI gate: lint rule banning `console.*` in app/core code and a test that runs the golden
  extraction suite with log capture and fails if any expected value string appears in captured
  logs (SR-50, proposal for qa-lead).

### 6.8 Malicious PDFs and images (parsing on device; REQ-001 to REQ-004, REQ-010)
All reading happens on the device, so the parser runs in the app process with access to the
session. Controls:
- Before parsing: magic-byte check (`%PDF-`, JPEG, PNG, WebP), size cap (same as upload cap,
  ADR-004), page cap (proposal: 200), per-page render time-out, reject encrypted PDFs (REQ-201 is
  later).
- Android: render with the platform PDF renderer and ML Kit; parse in a background worker; catch
  out-of-memory and abort the file, not the app. No JavaScript, forms, attachments or links are
  executed or followed.
- Optimisation (REQ-004) rewrites the PDF; the output should keep only page content and the
  text layer and drop JavaScript, embedded files, launch actions and annotations with actions.
  This turns a stored malicious file into a cleaned one for every other member who opens it.
  If optimisation fails, the OD-013 "Not optimised" fallback keeps the original only after this
  stripping has succeeded. If stripping fails, the file is refused.
- Web: PDF.js in a Web Worker, served from our origin, pinned to a current version;
  **`isEvalSupported: false`**. Reason: CVE-2024-4367 let a crafted PDF run JavaScript in the page
  because eval was on by default; fixed in PDF.js 4.2.67 [S29]. Tesseract.js in a worker.
- Gemini Nano: document text is untrusted input; output is schema-validated, and every AI value
  waits for review (REQ-010).
- Fixtures: qa-lead adds hostile fixtures (huge page count, malformed xref, JS action, embedded
  file, zip bomb image) to the golden set.
Residual: Medium (a zero-day in the platform renderer is outside our control; keep the app and
Android updated; target API 36).

### 6.9 Web Content Security Policy (Cloudflare Pages `_headers`)
Pages applies headers from a `_headers` file; limits are 100 rules and 2,000 characters per line
[S28]. Proposed starting policy (react-developer verifies each source in slice 1):
```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https://<ref>.supabase.co wss://<ref>.supabase.co https://<ACCOUNT_ID>.r2.cloudflarestorage.com https://<b2-s3-endpoint>; img-src 'self' blob: data:; style-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
  Cross-Origin-Opener-Policy: same-origin
```
Reasons: no inline scripts or third-party script hosts (blocks most XSS token theft, W1);
`wasm-unsafe-eval` only because Tesseract/PDF.js use WebAssembly; `no-referrer` keeps signed URLs
and the invite page out of `Referer`; `frame-ancestors 'none'` for clickjacking. Google sign-in
is a top-level redirect, so it needs no CSP entry (to confirm in slice 2). A CI test fetches the
preview build and checks the header is present.

### 6.10 Public repo and the 60-day scheduled-workflow rule
"In a public repository, scheduled workflows are automatically disabled when no repository
activity has occurred in 60 days" [S17]. If the family uses the app but nobody commits for two
months, **both** the keep-alive and the backup stop; Supabase then pauses after about a week idle
(PRD limits). Agree with ADR-005: heartbeats table plus the Cloudflare Worker watchdog (**OD-002**, decided 19 Dec 2026). Security
notes on the watchdog: it holds **no database or B2 credentials**. It calls the Edge Function
`ops-status` with `WATCHDOG_SECRET`, and `ops-status` answers only late or on time per job: no
rows, no counts. Its `GITHUB_WATCHDOG_TOKEN` is fine-grained, limited to this repository, Issues
write and Actions write only, with an expiry, and stored as a Worker secret. Scheduled jobs reach
the database only through `SUPABASE_DB_POOLER_URL` (backup, in `ops`) or through `JOB_SECRET`-gated
Edge Functions (`ops-heartbeat`, `ops-usage`, the purge functions). Also: the owner app's settings screen shows "last backup: <date>" from
`job_heartbeats` (no extra secret, owner sees it).

### 6.11 Compromised GitHub account: what it exposes (blast radius)
Environment `ops`: `SUPABASE_DB_POOLER_URL` (full DB read), the B2 backup write key, the read-only
R2 and B2 usage keys and `JOB_SECRET`. Environment `production` (behind owner approval): the APK
signing key, the Cloudflare token, `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`. Environment
`preview`: a Pages-edit Cloudflare token. No GitHub secret decrypts stored dumps (OD-001).
Rotation order
on suspicion: DB password, signing environment lock, Cloudflare token, B2 keys, job secret.
Recommendation (OPEN, backend to verify on Supabase): a dedicated read-only backup role instead of
the `postgres` password, so the CI secret cannot write or drop.

### 6.12 Account deletion vs backups (REQ-035, 7-day retention)
- Deletion of the account removes DB rows and the documents on the person's own profile from
  R2/B2 immediately when the job runs; documents in object storage have no backup, so they are
  gone. The trash is skipped for a deletion request (OPEN with compliance: confirm that REQ-031
  doesn't apply to account deletion).
- **Timeline (DISCOVERY_SUMMARY D12, OD-012):** the account's live data is purged within **23 days** of
  the request. The B2 lifecycle rule (`daysFromUploadingToHiding = 5`, `daysFromHidingToDeleting = 1`,
  rules run once a day) removes every dump **at most 7 days** after upload. So everything, backups
  included, is gone within **30 days** of the request (REQ-035). Hidden B2 files still count
  toward storage until deleted [S15].
- **Restore resurrection risk:** restoring a dump taken before a deletion brings the person back.
  Restore procedure step (ADR Part B, B7): after restoring, re-run every `deletion_requests` row
  with `completed_at` after the dump's timestamp. Because the restored DB doesn't have those rows,
  `process-deletions` also writes a **tombstone** (account UUID and time only, no PHI) to the B2
  `db-backups` bucket under `tombstones/` (OPEN: or the owner keeps the list); restore replays it.
- Confirmation (REQ-035 "is confirmed"): shown at request time with the completion date, in the
  app and on the web. v1 sends no deletion email
  (**OD-012**, decided 19 Dec 2026; **OD-033**, 23 Dec 2026). No email is promised.
- The owner can't delete their account or leave until ownership is transferred (**OD-010**,
  decided 19 Dec 2026), so a group is never left without an owner.
- **Under-18 refusal at FS-1 (STORY-100 AC8):** the live rows go in the same transaction, including
  Auth's `auth.audit_log_entries` rows for the account (slice 3 PR 3 review, H1). A nightly dump
  taken between the join and the refusal still holds the person's rows (the email and Google name in
  the auth tables), and the same 7-day B2 lifecycle removes it. A restore from such a dump brings the
  person back, and the restored database can't know about the refusal. **OPEN:** either write a
  tombstone as `process-deletions` does (account UUID and time only), or have the restore step list
  the accounts with no `age_confirmed_at` for the owner to check (ADR Part B, B7). Until then the
  restore procedure must treat every unconfirmed account as suspect.

## 7. Security requirements (SR) for implementation
Each SR becomes acceptance criteria in stories (requirements-analyst) and tests (qa-lead).

| SR | Requirement | REQ |
| --- | --- | --- |
| SR-01 | RLS **enabled** on every table in exposed schemas, and **forced** on every table except `memberships` and `profiles`. Those two are read by the `SECURITY DEFINER` helpers, and FORCE would make the helpers recursive (Supabase RLS guide [S6]; ADR-003). No client role owns a table. A CI pgTAP test fails if any table has `relrowsecurity = false`, or if any table other than those two has `relforcerowsecurity = false`. | REQ-023 |
| SR-02 | Default grants to `anon` revoked; `anon` can call only `ping()` | REQ-023 |
| SR-03 | Views use `security_invoker`; definer functions `search_path = ''`, unexposed schema, each tested | REQ-023 |
| SR-04 | Role/group from `memberships` at query time; no authorisation from JWT custom claims or `user_metadata` | REQ-023 |
| SR-05 | New publishable/secret keys; legacy JWT keys disabled before release | — |
| SR-06 | Edge Functions use caller JWT; secret-key paths have non-member and wrong-role contract tests | REQ-023 |
| SR-07 | Job endpoints require `JOB_SECRET` (constant-time compare) | — |
| SR-10 | Offline cache: SQLCipher + Keystore-wrapped key, own profile only, `cipher_version` check | REQ-030 |
| SR-11 | Session tokens only in secure store; PKCE flow on web | REQ-033 |
| SR-12 | `android:allowBackup="false"` (team-lead decision, ADR-002 item 9: nothing in the app needs Android backup, and it is simpler to verify than exclusion rules) | REQ-030 |
| SR-13 | App lock: BiometricPrompt with strong biometric or device credential; 5 min background; cold start locked | REQ-029 |
| SR-14 | Doctor Mode opens only from the unlocked app; leaving it (button, Back, home/recents) goes through the app lock; it closes after 10 min untouched. Web: Back returns to the app, and 10 min idle signs out the tab (OD-004) | REQ-017 |
| SR-15 | Clients refuse documents with `encryption_version` other than 0 and ask for an app update (fail closed; ADR-encryption-readiness A3 item 6) | REQ-101 readiness |
| SR-20 | Share/import: content URI copy, ignore names, magic bytes, size/page caps | REQ-002, REQ-003 |
| SR-21 | Signed URLs <= 300 s, never logged or persisted | REQ-026 |
| SR-22 | Object keys random UUIDs; generic content disposition | — |
| SR-23 | Buckets private; daily unsigned-GET 403 check | — |
| SR-30 | Invite token 256-bit, SHA-256 stored, 7 days, single use; `prepare-invite` checks the ID token (signature, `iss`, `aud`, `exp`, `email_verified`, nonce), writes a 10-min single-use claim and is rate-limited; the Before User Created hook needs a live claim; `redeem-invite` runs in one transaction; generic errors everywhere | REQ-025, REQ-034 |
| SR-32 | `invite-preview` returns only family display name, inviter first name and member count; rate-limited per IP and per token; one generic error for unknown, expired, used or revoked tokens; token never logged | REQ-025, REQ-034 |
| SR-31 | Invite and deep links via verified App Links; app validates host and path | REQ-025 |
| SR-40 | PDF optimisation drops JS, embedded files and actions. Under the OD-013 "Not optimised" fallback, the original is stored only after this active-content stripping has succeeded; if stripping fails, the file is refused. | REQ-004 |
| SR-41 | Activity log append-only, written server-side; entries older than 12 months removed by the purge job only (OD-021) | REQ-026 |
| SR-42 | PDF.js pinned, `isEvalSupported: false`, worker | REQ-001 |
| SR-16 | `FLAG_SECURE` on every screen that shows records (OD-020) | REQ-030 |
| SR-17 | REQ-035 owner-only "export everything I can see": group RLS applies, export runs on the device, and each export writes an activity-log entry (OD-003) | REQ-035 |
| SR-63 | The staging Supabase project and CI's local Supabase hold synthetic data only; staging keys never reach production builds (OD-018) | — |
| SR-50 | No PHI in logs (app, functions, CI); CI log-capture test | cross-cutting |
| SR-51 | No third-party analytics/crash SDKs (CI dependency allow-list check) | cross-cutting |
| SR-60 | Workflows: `permissions: contents: read` default; secrets only in the `ops`, `preview` and `production` environments (ADR B8) | REQ-036 |
| SR-61 | Actions pinned to commit SHA | — |
| SR-62 | Web CSP and headers as section 6.9, tested in CI | — |
| SR-70 | Account deletion: tombstone, restore replay, confirmation after last dump expires | REQ-035 |

## 8. CI security gates (required; tools are proposals for devops-release)
| Gate | Required behaviour | Proposed tool | Source / note |
| --- | --- | --- | --- |
| Secret scanning | Block pushes with secrets; scan every PR | GitHub secret scanning + push protection (free on public repos) [S19]; plus `gitleaks` in CI as a second layer | Push protection at repo level must be enabled by an admin [S19] |
| Dependency audit | Fail on high/critical known vulnerabilities in npm and Gradle deps | Dependabot alerts and updates; `osv-scanner` or `pnpm audit` in CI (proposal) | — |
| Static analysis | JS/TS and Kotlin | CodeQL (free for public repos [S20]); ESLint security rules (proposal) | — |
| RLS tests | All pgTAP tests, incl. SR-01 "every table has RLS" | pgTAP via `supabase test db` | ADR-003 |
| SBOM | CycloneDX SBOM attached to each draft release | `cdxgen` or `syft` (proposal) | ADR-009 already attaches an SBOM |
| Workflow lint | Unpinned actions, excessive permissions, `pull_request_target` | `zizmor` or `actionlint` (proposal) | [S18] |
| APK checks | `apksigner verify`, certificate SHA-256 equals the registered one | Android build tools [S26] | ADR-009 |
| PHI-in-logs | Lint ban on `console.*`; golden-suite log capture | Custom (qa-lead) | SR-50 |
| No tracking SDKs | Dependency allow-list check for analytics/crash SDKs | Custom script (proposal) | CLAUDE.md |

## 9. Residual risk register (after the decisions of 19 Dec 2026)
| ID | Risk | Rating | Basis |
| --- | --- | --- | --- |
| R1 | Document loss from provider loss or a purge bug | **Medium** (was High). Loss capped at uploads since the last quarterly export, about 0.26 GB or one quarter; more if an export is missed. | OD-003 |
| R1a | The offline export drive is lost, stolen or fails | Medium (plaintext health data outside the app). Use an encrypted drive. | OD-003 |
| R2 | Providers can access plaintext documents, page text and pending values (provider-managed keys) | Medium, accepted for MVP; v1.1 covers document files only | Owner decision "Encryption"; OD-005 |
| R3 | Stolen refresh token valid until sign-out or removal (no time-box on the free plan) | Medium | Accepted; revisit if a paid plan is ever approved |
| R4 | Browsing past Doctor Mode on a handed-over phone | Low on Android, Low-Medium on web | OD-004 |
| R5 | GitHub account compromise exposes DB read and the signing environment; no key for stored dumps | Medium | OD-001; environments |
| R6 | Zero-day in PDF or image rendering | Medium | Accepted; keep updated |
| R7 | Scheduled jobs silently stop (60-day rule) | Low | OD-002 |
| R8 | Every member sees every profile | Medium, by design; relatives only for now | OD-009 |
| R9 | Supply-chain compromise (npm, actions) | Medium | Team (section 8) |
| R10 | Web session theft by XSS on a shared PC | Low-Medium (CSP, no web cache, 10-min idle sign-out) | OD-004, OD-007 |
| R11 | Screenshots or screen share of records | Low | OD-020 |
| R12 | Activity log holds who viewed what for 12 months | Low (ids and action words only) | OD-021 |
| R13 | An intercepted **handover** invite (STORY-065) used to give the interceptor more than an ordinary invite does: they became the subject of the managed person's profile, read its saved name and date of birth before FS-1, and could hide it from the whole family by withdrawing consent (`docs/security/reviews/slice-3-pr4-5.md`). **Mitigated 20 Dec 2026** (`docs/security/reviews/slice-3-final.md`): a handover invite made through `create-invite` is bound to the person's email. Only a keyed hash is stored: HMAC-SHA256 with `RATE_LIMIT_HMAC_KEY`, prefix `handover-email:`, column `invites.handover_email_hmac`, cleared on use, refusal and expiry (DATA_INVENTORY row 14). `prepare-invite` refuses any other Google-verified email with the generic `invite_unusable`, so no claim and no account can be made from a forwarded link. S3-Q3 kept (FS-1 shows the saved details, no typed-date check; team-lead decision 20 Dec 2026). What remains: (a) the owner types the wrong email (fails closed, or binds the wrong person); (b) a Gmail address typed in a different form from the one Google returns fails closed, and the owner reissues; (c) rotating `RATE_LIMIT_HMAC_KEY` invalidates open handover invites; (d) `service_role` can still make an unbound handover invite in SQL (the bootstrap founder's invite is one; the HTTP boundary is pinned by tests); (e) the rightful person can still withdraw consent and so hide the record from the family; that is their right, and an owner "undo handover" remains a slice 4 proposal | Low | Team lead, 20 Dec 2026 |
| R14 | The kind of a managed profile follows the date of birth the creator types, so a caregiver who types an adult date for a child skips the owner's approval and parental consent. No activity entry is written when a profile is created | Low (trusted relatives; self-declaration, as the age gate itself) | STORY-064, STORY-092 |

## 10. Open items (security view; none of these were owner decisions)
1. Rate limits for `prepare-invite`, `invite-preview` (F8, F10): decided 20 Dec 2026 (OD-025), 30 an hour per address for both, 10 an hour per subject (`prepare-invite`) and per token (`invite-preview`) and the other functions (F5): values for backend. Decided 20 Dec 2026: `create-invite` 20 an hour per account and 20 open invites per group (F12).
2. Supabase's nonce handling in `signInWithIdToken` (verify in slice 2).
3. Tombstones in B2 or an owner-kept list (6.12).
4. Read-only backup role on Supabase (6.11): feasibility not verified.
5. Preview deployments (W5).
6. Whether the trash is skipped for account deletion (6.12, compliance).
7. Object Lock on `db-backups` (ADR B5).

## Sources (all accessed 19 Dec 2026)
Numbering has gaps on purpose; backup, age, crypto-library and Object Lock sources are in the
ADR's list ([C1]-[C18]).
- [S1] OWASP MASVS, control groups: https://mas.owasp.org/MASVS/
- [S2] OWASP MASVS releases (v2.1.0; levels moved to MASTG profiles in v2.0.0): https://github.com/OWASP/owasp-masvs/releases
- [S3] OWASP ASVS 5.0.0 stable, 30 May 2025: https://asvs.owasp.org/
- [S4] Supabase API keys (publishable safe to expose; secret bypasses RLS; legacy keys deprecated early 2027): https://supabase.com/docs/guides/api/api-keys
- [S5] Supabase user sessions (1 h default JWT; refresh tokens single use, no expiry, 10 s reuse interval; time-box Pro only): https://supabase.com/docs/guides/auth/sessions
- [S6] Supabase RLS (enable on every exposed table, views, definer functions, user_metadata): https://supabase.com/docs/guides/database/postgres/row-level-security
- [S8] Supabase Auth hooks (Before User Created listed for Free and Pro): https://supabase.com/docs/guides/auth/auth-hooks (read 19 Dec 2026, reported by the team lead)
- [S8a] Supabase Before User Created hook (can reject sign-ups, incl. OAuth): https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- [S9] Cloudflare R2 presigned URLs (1 s to 7 days; not on custom domains): https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- [S10] Cloudflare R2 data security (AES-256-GCM at rest, TLS in transit): https://developers.cloudflare.com/r2/reference/data-security/
- [S11] Cloudflare R2 API tokens (bucket-scoped Object Read & Write): https://developers.cloudflare.com/r2/api/tokens/ (seen via search summary, page not opened)
- [S12] Backblaze B2 S3-compatible API (presigned URLs supported; SSE-B2/SSE-C; no presign maximum stated): https://www.backblaze.com/docs/cloud-storage-s3-compatible-api
- [S13] Backblaze: B2 encrypts new uploads by default from 14 Sep 2026: https://www.backblaze.com/blog/backblaze-b2-to-encrypt-new-uploads-by-default/
- [S14] Backblaze application keys (bucket restriction, capabilities, namePrefix): https://www.backblaze.com/docs/cloud-storage-application-keys
- [S15] Backblaze lifecycle rules (hidden files count toward storage): https://www.backblaze.com/docs/cloud-storage-lifecycle-rules and https://help.backblaze.com/hc/en-us/articles/360039296494-How-to-set-Lifecycle-Rules-on-B2 (via search summary)
- [S17] GitHub, events that trigger workflows (60-day rule): https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- [S18] GitHub Actions secure use (SHA pinning, least-privilege token, pull_request_target, environments): https://docs.github.com/en/actions/reference/security/secure-use
- [S19] GitHub push protection: https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection ; free on public repos: https://docs.github.com/en/code-security/getting-started/quickstart-for-securing-your-repository (via search summary)
- [S20] CodeQL code scanning (public repos eligible): https://docs.github.com/en/code-security/concepts/code-scanning/codeql/codeql-code-scanning (via search summary)
- [S22] Android Keystore: https://developer.android.com/privacy-and-security/keystore
- [S23] AndroidX Security release notes (security-crypto APIs deprecated, 1.1.0): https://developer.android.com/jetpack/androidx/releases/security
- [S24] Expo SecureStore (Keystore, Auto Backup exclusion, not kept on uninstall): https://docs.expo.dev/versions/latest/sdk/securestore/
- [S25] Android FLAG_SECURE: https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE
- [S26] apksigner (schemes v1-v4, key rotation): https://developer.android.com/tools/apksigner
- [S27] Android developer verification and limited distribution: https://developer.android.com/developer-verification , https://developer.android.com/developer-verification/guides/limited-distribution
- [S28] Cloudflare Pages headers (`_headers`, 100 rules, 2,000 chars/line): https://developers.cloudflare.com/pages/configuration/headers/
- [S29] PDF.js CVE-2024-4367 advisory (fixed in 4.2.67; `isEvalSupported`): https://github.com/advisories/GHSA-wgrm-67xf-hhpq (via search summary, advisory page not opened)

Not verified today: B2 presigned URL maximum expiry; MAS-P profile name; ASVS 5.0.0 level
definitions; whether Supabase Free allows a custom read-only role usable by `pg_dump`; Android
lock-screen emergency information wording.
