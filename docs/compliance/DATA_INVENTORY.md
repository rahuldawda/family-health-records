# Data inventory

Owner: compliance-reviewer. Slice 0 draft, 19 Dec 2026. Locations follow the team lead's working architecture assumptions, approved at the end of discovery (19 Dec 2026).

**This is compliance guidance, not legal advice. Have a qualified Indian privacy lawyer review it before friends' families are invited.**

Rule for the team: if code collects, stores or logs anything not listed here, the compliance-reviewer blocks the change until this file is updated.

## 1. Terms and roles

- Data principal (DPDP Act): the person the data is about. In this app that is the profile subject, who may or may not hold an account.
- Data fiduciary: whoever decides why and how data is processed. Who that is here (the owner who runs the service) stays OPEN for the privacy lawyer's review (OD-009): see section 6, item 1.
- Locations: **SB** = Supabase Postgres, Mumbai region (project to be created by owner); **R2** = Cloudflare R2 bucket; **B2-docs** = Backblaze B2 `documents-overflow`; **B2-bak** = Backblaze B2 `db-backups`; **DEV** = the person's phone or browser; **GH** = GitHub (CI logs, Releases).
- Legal basis: DPDP Act s.4 allows processing for a lawful purpose with the data principal's consent or for listed "legitimate uses". We rely on **consent** for everything below unless stated. "Medical emergency" is a legitimate use under s.7 of the Act (from general knowledge, section letter not re-verified): we do NOT rely on it, because the emergency card is shared in advance by consent.

## 2. Inventory

Visibility key: "group" = every member of the family group (owner decision: every member sees every profile; access is per profile, not per document). Roles per docs/PRD.md matrix; viewers are read-only, not hidden.

| # | Data item | Why collected | Basis | Where stored | Who can see it | Retention | Deletion path |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Google account email, display name, profile picture URL (from Google sign-in; only `openid email profile`) | Sign in, match invite, show who uploaded | Consent at sign-in notice (CONSENT.md C1 to C4; accepted before any account row is created) | SB (`accounts`, Supabase auth tables) | Email: owner only (the owner alone issues invites, per the PRD matrix); name: group | While account exists | Account deletion (REQ-035). Google's own account is untouched |
| 2 | Google auth tokens | Session | Same | SB auth (refresh tokens); DEV secure storage | Nobody (system) | Until sign-out or deletion | Sign-out clears DEV; deletion clears SB |
| 3 | Profile fields: name, date of birth or age, sex, blood group, relation label, `managed_by` flag, language | Identify the person on documents; age-based reference context | Consent (own profile) or caregiver on behalf: see CONSENT.md sections 3 and 4 | SB (`profiles`) | group | While profile exists | Profile deletion request (owner approves) or account deletion if the person's own profile |
| 4 | Documents (PDF, photos) after on-device optimisation (blank, graph, summary pages removed; only optimised copy kept) | Core purpose: store and show reports | Consent | R2 until about 9 GB used, then B2-docs. Object key is a random UUID, no name or date in key | group (access via 5-minute signed link after membership check) | Until deleted; then 30-day trash; then purged | Delete to trash (REQ-031), purge after 30 days, or immediate purge on account deletion. NOT in database backups. Provider-side residual: see row 21 |
| 5 | Document pages and page metadata (page count, removed page count, sha256) | Show pages, link values to source, detect duplicates | Consent | SB (`document_pages`, `documents`) | group | With document | With document |
| 6 | Local copies of originals during import | Optimise, extract | Consent | DEV temp storage only; original is not uploaded | The user's phone | Deleted after upload completes or fails (queue resumes REQ-003) | App clears temp files; also on sign-out |
| 7 | OCR / extracted page text (`document_pages.text`) and pending (unreviewed) values | Search (REQ-012), cross-device review of uncertain values | Consent | SB. Produced on DEV (ML Kit; web: PDF.js and Tesseract.js from our origin); the TEXT is uploaded, not images beyond the optimised file and no OCR intermediates. Not sent to any cloud AI. Storing text and pending values server-side widens what the provider holds: decided (OD-005, 19 Dec 2026), for family-wide search (REQ-012) and review on another device | group | With document, plus "source deleted" rule below | With document, EXCEPT confirmed values (row 6a) |
| 6a | Confirmed lab values labelled "source deleted" after document deletion (REQ-032) | Keep trends | Consent, disclosed at upload and delete time | SB (`lab_values`, `source_deleted=true`) | group | Until profile or account deletion, or until the person asks to remove it | CONFLICT RISK: a deletion request must also remove these. Account or profile deletion removes them; "delete this document" alone keeps them with a clear warning. Compliance wants an explicit "also delete the values" choice (recommendation, see section 6 item 5) |
| 8 | Lab values: raw text, marker, original and normalised value/unit, printed reference range, flag, confidence, verification status, page and bounding box | Trends, summary, Doctor Mode | Consent | SB (`lab_values`) | group | While profile exists | With profile or account |
| 9 | Gemini Nano suggestions | Help read messy layouts | Consent (CONSENT.md 1.4) | Runs on DEV only; resulting suggestion is stored only as an unverified `lab_values` row after the user reviews it | Same as row 8 | Same as row 8 | Same |
| 10 | Medicines (name, dose pattern, food timing, prescriber, link to prescription) | Medicine list, visit summary | Consent | SB (`medicines`) | group | While profile exists | With profile |
| 11 | Insurance policies (policy number, insurer, TPA, renewal date, policy PDF) | Insurance vault (REQ-021) | Consent | SB (`insurance_policies`); PDF as row 4 | group (OPEN: policy numbers are financial identifiers; consider owner and caregiver only: see section 6 item 6) | While profile exists | With profile |
| 12 | Emergency card: blood group, allergies, conditions, medicines, emergency contact name and phone | Open in two taps, offline | Consent. Emergency contact is a third party: user must confirm they have told the contact (CONSENT.md C7) | SB (`emergency_cards`); copy in DEV encrypted cache for own profile; for profiles the user manages (`managed_by` = them) the emergency card only is cached (OD-007, decided 19 Dec 2026); the web caches nothing | group. Showing the card on the lock screen is NOT part of the MVP (OPEN, not approved) | While profile exists | With profile |
| 13 | Activity log. Actions: `upload`, `view`, `edit`, `confirm`, `delete`, `restore`, `purge`, `invite`, `join`, `leave`, `remove`, `role_change`, `handover`; actor, profile, time. "view" = opening a document or opening Doctor Mode for a profile; viewing single values is not logged. `actor_account_id` null = system | Transparency to the group (REQ-026) | Consent, disclosed | SB (`activity_log`). Entries hold IDs and action, never values or file names | group | 12 months (OD-021, decided 19 Dec 2026). Reason: long enough for the family to notice and query an unexpected view or deletion, short enough to limit a growing record of who looked at whose health data | When a member's account is deleted the actor shows as "former member" (foreign key set to null, no other rewrite). Rows about a deleted person's profile go with the profile |
| 14 | Invites: token hash, inviter (owner only), intended role, expiry (7 days), used flag; short-lived `invite_claims` (email, invite, 10 minutes) | Invite-only sign-up | Consent of inviter (action) | SB (`invites`, `invite_claims`) | owner only | Token hash: OPEN. Proposal: until expiry plus 30 days, reason: lets the owner see "expired, unused" for a month; not decided. Claims: 10 minutes | Automatic purge job |
| 15 | Group, memberships, roles, leave requests | Enforce access | Consent | SB | group (roles visible) | While group exists; leave requests 1 year | Leaving: leaver takes own profile; membership row removed. Deletion request: deletion_requests row kept as proof (below) |
| 16 | Consent records (`consent_records`): `kind` (`privacy_notice`, `family_visibility`, `parental`, `managed_adult`), `capacity` (`self`, `parent`, `caregiver_on_behalf`), `text_version`, `method`, optional evidence document, `granted_at`, `withdrawn_at`. RLS enforces consent: the helper that returns a caller's group returns nothing unless live `privacy_notice` and `family_visibility` consent exist | Prove notice and consent (DPDP Act s.6(10): burden of proof on the fiduciary); gate access | Legal obligation / legitimate need | SB (`consent_records`) | the person, owner | See section 3: kept while the account exists; after deletion OPEN (section 6 item 3) | Pseudonymised on account deletion (decision on keeping OPEN) |
| 17 | Deletion requests (who, when, status) | Show request handled within time | Legal need | SB (`deletion_requests`) | owner, deleted person's request only | OPEN. Proposal: 1 year, reason: matches the one-year log period in DPDP Rule 6(1)(e) so we can show a request was honoured if a complaint comes late; not decided. Stores a salted hash of the account ID, no health content | Auto purge |
| 18 | Device offline cache (own profile only): records, thumbnails, signed-link-free copies of documents opened | Offline use (REQ-030) | Consent | DEV, encrypted local database, key in Android Keystore. Auto Backup disabled | The phone user, after app lock | Until sign-out | Sign-out wipes. Account deletion triggers wipe at next launch. Uninstall removes it |
| 19 | App lock settings, text size, language (device); Calm Mode choice (server) | App behaviour | Not personal data beyond preference | App lock, text size, language: DEV only (secure storage), not sent to SB. Calm Mode: SB `accounts.ui_mode` (ADR-003), so it follows the person across devices | The person (and system) | Until uninstall (device values); while account exists (`ui_mode`) | Uninstall or sign-out for device values; account deletion for `ui_mode` |
| 20 | Biometric data | App lock | n/a | Never leaves OS. We receive only a pass/fail from BiometricPrompt | Nobody | n/a | n/a |
| 21 | Provider logs of signed links and requests (Cloudflare R2, Backblaze B2, Supabase API, Cloudflare Pages): IP address, timestamp, object key, user agent | Operated by providers for security and billing | Provider terms; we do not control or read them routinely | Provider systems. Retention periods NOT verified for any provider | Provider staff; the owner only via dashboards | Provider-defined (UNVERIFIED) | Not individually deletable by us. Disclosed in the privacy policy and CONSENT.md 5. Because object keys are random UUIDs, logs do not reveal document content |
| 22 | Nightly database dump (encrypted on the GitHub runner before upload) | Recover from loss | Legitimate operation of the service; disclosed | B2-bak, 7 daily dumps, B2 lifecycle rule (hide after 5 days, delete 1 day later, rules run once a day). Contains rows from rows 1 to 17 | Nobody routinely; encryption key held by owner | each dump gone at most 7 days after upload | Tail: after account deletion the person's rows remain in dumps for up to 7 more days; backups are never edited, they expire. A restored backup must replay the deletion list first (security-engineer to specify in the ADR) |
| 23 | Logs and crash data (Supabase function logs, GitHub Actions logs, any crash reporter) | Operate the service | Legitimate operation | Supabase and GH log systems. There is no third-party crash reporter or analytics SDK. Policy: no health data, names, emails or file names in logs | Owner | Provider default (UNVERIFIED); GH Actions logs default 90 days (unverified this session) | Not individually deletable; they contain no health data by rule. CI scanner checks (QA-lead) |
| 24 | GitHub Releases (APK) and repo | Distribution | n/a | GH, public | Anyone | Permanent | Contains no personal data (rule in CLAUDE.md) |
| 24a | Owner export file ("export everything I can see", REQ-035 scope addition, OD-003, decided 19 Dec 2026) | Quarterly offline protection of the family's data against loss | Consent (C3 covers that the owner sees everything) | Created on the owner's device on request, saved where the owner chooses (an offline drive). Not stored by us | owner | The owner's responsibility; the app does not track it | Owner deletes the file. Warn in the export screen that the file is unencrypted unless the owner encrypts the drive (security-engineer to confirm export format) |
| 25 | Minimal security and access log (OPEN) | See Rule 6(1)(e) in DPDP Rules: logs and personal data kept one year for detection of unauthorised access | Legal need | SB or provider logs | owner | 1 year if adopted | OPEN, section 6 item 4 |

(Row numbers 6a and 7 are out of order on purpose to keep the inserted "source deleted" row next to extracted text; implementers should key by name, not by number.)

## 3. Deletion timeline (what the user is told)

One timeline (OD-012, decided 19 Dec 2026):

1. **Day 0**: the person (or the owner for a managed profile) requests deletion in the app or on the web page. The account is signed out everywhere and hidden from the group. Group members are told a member has left.
2. **By day 23**: live data is purged: database rows, document objects (R2 or B2-docs), documents in trash (not held for 30 more days) and the person's consent records are pseudonymised or removed according to section 4.
3. **Backups**: B2 lifecycle on `db-backups` hides a dump 5 days after upload and deletes it 1 day later, and rules run once a day, so every dump is gone at most 7 days after upload. A dump taken on day 22 or 23 therefore expires by day 30.
4. **By day 30 everything, backups included, is gone** (REQ-035: completes within 30 days).
5. **Documents are not in backups**, so no tail for files.
6. **Device**: the cache is wiped at sign-out or next launch.
7. **Confirmation (OD-012, decided 19 Dec 2026):** shown at request time with the completion date, in the app and on the web. There is no email promise; a final email is sent only if a free sender is verified in slice 9.
8. Cancel window (team-lead call, OD-012): 7 days from the request. Purging starts on day 8 and completes by day 23, so everything is gone by day 30. The request confirmation states both dates.

## 4. Things we keep after deletion, and why

| Item | How long | Reason | Status |
| --- | --- | --- | --- |
| Backups | each dump up to 7 days after upload; gone by day 30 after a request | Disaster recovery | Disclose; fixed by owner decision (7 days) |
| Deletion request record (hashed) | OPEN for the privacy lawyer's review (OD-009); proposal in row 17 | Prove we honoured the request | OPEN |
| Consent record (pseudonymised) | OPEN for the privacy lawyer's review (OD-009) | Burden of proof, s.6(10) | OPEN |
| Provider-side logs | Provider-defined, UNVERIFIED | Outside our control | Disclose |
| Documents uploaded by one member for another profile | Stay with the profile owner (REQ-025) | Owner decision on leaving | Disclose to uploader |

## 5. Data that does not exist (to keep it so)

Record screens use FLAG_SECURE so they are blocked from screenshots and recents thumbnails; the visit summary is the way to share (OD-020, decided 19 Dec 2026). No advertising ID, no analytics, no location, no contacts, no SMS, no microphone, no cloud AI, no third-party crash reporter, no Google Drive or Health Connect access. Any proposal adding one of these needs a new row here first.

## Android permissions

Authoritative allowlist for the CI APK check (STORY-095 AC3, parsed by `apps/mobile/scripts/check-target-sdk.ts`). Rule: a permission moves into this list only in the PR that needs it, reviewed by the compliance-reviewer. Every entry has a reason, its Play data-safety relevance and the date checked. Checked 19 Dec 2026. Slice 1 is a one-screen app that talks to Supabase over HTTPS.

- `android.permission.INTERNET`: HTTPS calls to Supabase (and later R2/B2 signed links). Data safety: not a declarable permission; the data sent is declared in the Data safety form by data type, not by this permission. Normal permission, no runtime prompt. Checked 19 Dec 2026.

## Android permissions planned for later slices (NOT allowed yet)

Nothing below is on the allowlist. The CI check does not read this section, and an APK that requests any of these fails until its PR moves it up and the compliance-reviewer approves.

- `ACCESS_NETWORK_STATE`: not allowed in slice 1, because nothing in the one-screen app reads connectivity. Expo or React Native libraries may merge it into the manifest; if the merged manifest shows it, the PR either removes it with a manifest `tools:node="remove"` entry or adds it to the allowlist with the feature that reads it (offline queue, REQ-003 and REQ-030). It reads only whether a network is up, no data about the user; normal permission, no runtime prompt, no Data safety item. Whether the Expo template merges it was not verified this session.
- `CAMERA`: NOT needed for REQ-001 scanning with the ML Kit document scanner. Google's page states "No camera permission is required" and "No camera permission is needed from your app" (https://developers.google.com/ml-kit/vision/doc-scanner, read 19 Dec 2026; the Android integration page, https://developers.google.com/ml-kit/vision/doc-scanner/android, says nothing about permissions). Add it only if the project builds its own camera view, and then with the in-app disclosure screen (CONSENT.md 1.5, STORE_CHECKLIST B8). Runtime permission; Play treats camera as sensitive for health apps.
- `USE_BIOMETRIC`: app lock, REQ-029. Normal permission, no runtime prompt. We get only pass or fail from the OS; no biometric data leaves the device (DATA_INVENTORY row 20), so no Data safety collection entry. Library choice may also merge `USE_FINGERPRINT` (deprecated); not allowed unless a minSdk below 28 needs it. Not re-verified against the Android docs this session.
- `POST_NOTIFICATIONS`: no requirement in docs/PRD.md currently needs notifications (searched 19 Dec 2026). Do not add without a new REQ.

Never allowed (the check fails these even if listed): `READ_MEDIA_*`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE`. Use the system photo picker and the Storage Access Framework (STORE_CHECKLIST B6, B7).

## 6. Open issues needing the owner or counsel

1. Relatives only until a lawyer reviews (OD-009, decided). Who is the data fiduciary: the owner personally operating the service for family and friends, or does the "personal or domestic purpose" exclusion in s.3(c)(i) of the Act (verified wording: "personal data processed by an individual for any personal or domestic purpose") cover family use? The exclusion is likely to fail for friends' families or if the owner determines the means for them. Compliance assumption: treat the owner as a data fiduciary. OPEN, counsel.
2. Bucket regions are an owner setup step, recorded when the accounts are created. Cross-border: R2 and B2 buckets may not be in India (Cloudflare R2 offers location hints, not an India guarantee; B2 region list not checked; DPDP Rules Rule 15 and Act s.16 govern transfers abroad: no restricted country list verified). OPEN: architecture to record bucket regions; compliance to re-check Rule 15 text.
3. Consent record retention after deletion (row 16).
4. Row 25: whether to keep a minimal one-year access log to match Rule 6(1)(e) and Rule 8(3) of the DPDP Rules (read at dpdpa.com mirror, 19 Dec 2026; commencement 18 months after notification, see CONSENT.md 7). Conflicts with "delete everything within 30 days" for personal data in logs. Recommendation (not an owner decision; counsel to confirm): log only pseudonymous account ID, event type and time, no IP, one year (reason: Rule 6(1)(e) names one year for logs, and a pseudonymous log holds no health content), disclosed.
5. "Source deleted" values (row 6a): recommend asking at deletion time "Keep or also delete the test results from this report?" with default "keep" and a warning text. Needs owner confirmation since it alters REQ-032.
6. Insurance and emergency data visibility (rows 11 and 12) against "whole family sees everything". Option A: follow owner decision exactly. Option B: restrict policy numbers to owner/caregiver. Recommendation: A, with a visible line in consent text. Owner confirms.
7. Invite emails are owner-only (row 1), following the PRD matrix; no open question.
