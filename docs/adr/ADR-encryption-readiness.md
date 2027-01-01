# ADR: Encryption readiness (MVP reliance, v1.1 on-device encryption, backup security)

Status: **Accepted** for the MVP and backup parts (owner approved discovery, OD-001 to OD-021, 19 Dec 2026). The v1.1 items marked OPEN stay open for the v1.1 spike · Date: 19 Dec 2026 · Author:
security-engineer · Owner: team lead · Reviewers: backend-engineer, android-developer,
react-developer, devops-release

Related: `docs/security/THREAT_MODEL.md`, ADR-003 (schema), ADR-004 (storage), ADR-005
(keep-alive and backups), ADR-006 (offline cache). Facts are cited as [Cn] (list at the end, all
read on 19 Dec 2026). **OPEN** = not decided.

## Context
- Owner decision "Encryption": provider encryption + RLS in the MVP; on-device document
  encryption in v1.1 (REQ-101: per-document key, wrapped per group, owner recovery).
- Owner decision "Backups": nightly encrypted database dump to B2, kept 7 days; documents are
  protected by the 30-day trash only.
- The PRD requires `encryption_version` on every document, so v1.1 can ship without a disruptive
  migration and old and new documents can coexist.
- The repository and the APK are public; the publishable Supabase key is public by design and
  RLS is the authorisation boundary [C1].

---

# Part A: Encryption

## A1. What the MVP relies on
| Layer | What it gives | What it does not give | Source |
| --- | --- | --- | --- |
| TLS to Supabase, R2, B2, Pages | Confidentiality and integrity in transit | Protection from the provider | R2 uses TLS in transit [C2] |
| Provider encryption at rest | Protection of disks and media at the provider | Protection from the provider or from anyone with our provider account; keys are provider-managed | R2: all objects and metadata AES-256-GCM, Cloudflare-managed keys [C2]; B2: SSE-B2 (AES-256) on new uploads by default since 14 Sep 2026, existing objects not re-encrypted [C3] |
| Private buckets, no custom domain | No unsigned reads | — | R2 presigned URLs only on the S3 endpoint, not custom domains [C4] |
| Short-lived signed links (300 s) minted after an RLS-checked read | A leaked link dies fast; only members get links | Protection once a member has the file | R2 allows 1 s to 7 days [C4]; B2 presigned URLs supported [C5], maximum not found |
| RLS on every table | Per-group, per-role access, testable with pgTAP | Protection from the `service_role`/secret key, which bypasses RLS [C1] | [C1], [C6] |
| On-device: SQLCipher offline cache, Keystore keys | Stolen-phone protection for the own profile | — | ADR-006; Android Keystore [C7] |

Consequence: in the MVP, Supabase, Cloudflare and Backblaze (or anyone controlling those
accounts) can read documents and values. Accepted by the owner for the MVP (threat model R2).

## A2. v1.1 design that `encryption_version` must support
Goal: providers store only ciphertext of **document files**; only group members' devices and the
owner's recovery kit can decrypt. Out of v1.1 scope by REQ-101: lab values, page text, emergency
card and medicines stay server-readable under RLS (search REQ-012 and trends need them server-side).
**OPEN:** whether page text should move to the device later; it would move search to the device.

### Versions
| `encryption_version` | Meaning |
| --- | --- |
| 0 | MVP. Plaintext object; provider encryption only. |
| 1 | v1.1. Object = AEAD-encrypted stream under a random per-document key (DEK); the DEK is stored wrapped by the group key (GK) version recorded with it. |
| 2+ | Reserved (e.g. algorithm change, post-quantum wrapping). Never reuse a number. |

### Keys
1. **Document key (DEK).** 256-bit random per document, generated on the uploading device. The file
   is encrypted on the device before upload with a streaming AEAD (large scans; chunked so a
   corrupted chunk is detected). The DEK never leaves the device unwrapped.
2. **Group key (GK).** 256-bit symmetric key per group, **versioned** (`gk_version` 1, 2, ...).
   Wrapped DEK = AEAD(GK_v, DEK, associated data = document id + gk_version + encryption_version),
   so a wrapped key can't be moved to another document.
3. **Device key pair.** Each device (phone install; web browser profile, see OPEN below) generates
   an asymmetric key pair. The private key is protected by a non-exportable Android Keystore key
   (hardware-bound where supported [C7]); the public key is registered on the server. GK_v is
   sealed to each member device's public key ("grant").
4. **Recovery key pair (owner recovery).** Generated on the owner's device at group creation; the
   private key is derived from a high-entropy recovery code printed on a recovery sheet. GK_v is
   always also sealed to the recovery public key. The server never sees the code.

### Flows
- **Join (invite redeemed):** the new device registers its public key; the next time an owner
  device (or, OPEN, a caregiver device) is online, it seals the current GK to the new device. Until
  then the new member sees metadata and values but documents show "waiting for access".
- **Multi-device:** a new device of an existing account is approved from an existing device of the
  same account (QR with the new device's key fingerprint) or by the owner, then gets a grant. Lost
  device: owner revokes it (grant deleted) and rotates (below).
- **Member removal or leaving (rotation):** an owner device creates GK_{v+1}, seals it to remaining
  devices and the recovery key, re-wraps every live document's DEK under GK_{v+1}, then deletes the
  old wrapped DEKs and old grants. Files are **not** re-encrypted by default (cost: storage
  operations and bandwidth). Consequence: a removed member who kept old wrapped DEKs **and** later
  obtains ciphertext could still decrypt those documents; they could read them while they were a
  member anyway. **OPEN:** an optional "re-encrypt everything" action for a hostile removal.
- **Leaver takes own profile (REQ-025):** the leaver's device re-wraps that profile's DEKs under
  the leaver's new group's GK, then the old group rotates (the leaver held its GK).
- **Owner recovery:** new device + recovery code → unseal GK (all versions still in use) → grant to
  the new device. **OPEN:** a second custodian (e.g. a caregiver) holds a copy of the recovery
  sheet; recommended, because otherwise the owner's death or loss of the sheet makes documents
  unrecoverable once all devices are gone.
- **Migration 0 → 1:** an owner or uploader device downloads each version-0 document, encrypts it,
  uploads under a **new** object key, updates the row (`encryption_version = 1`, new key, wrapped
  DEK) in one transaction, then deletes the old object. Resumable; throttled to stay inside free
  operation quotas.
- **Web:** **OPEN.** Options: (a) a browser is a device with a non-extractable key in IndexedDB
  (WebCrypto support for the needed curve to be verified); (b) the web app shows version-1
  documents only after a device-approval QR from the phone; (c) web shows metadata and values only.
  Recommendation: (b), decided in the v1.1 spike.
- **Doctor share link (REQ-103, v1.1):** needs its own key in the URL fragment; designed with
  REQ-103, not here.

### Libraries (audited only; choice OPEN for the v1.1 spike)
No hand-rolled primitives or formats. Candidates checked today:
| Candidate | Status today | Fit | Notes |
| --- | --- | --- | --- |
| libsodium (secretstream XChaCha20-Poly1305 for files, sealed boxes for grants) | 1.0.22-stable listed in its docs [C8]; independent audit of v1.0.12/1.0.13 in 2017 found no critical flaws [C9] | One C library behind JS (WASM) and native bindings | The **bindings** (Android JNI, web WASM build) are separate projects and must be checked for maintenance and audit before choosing; not verified today |
| Google Tink (StreamingAead for files, HPKE for grants) | Tink Java 1.24.0; `tink-android` artifact; X-Wing (hybrid post-quantum) HPKE available on Android 12+ with SDK extensions or Android 17+ [C10] | Strong on Android; key-management API guards against misuse | A maintained browser implementation was not verified today; that decides the web story |
| Platform APIs (Android Keystore AES-GCM; WebCrypto) | Android Keystore documented [C7]; `androidx.security:security-crypto` is deprecated [C11], so not that | Fine for wrapping device private keys | A file format built from raw AES-GCM would be our own format: avoid for documents |

Criteria for the choice: audited core; maintained bindings on Android, web and iOS (REQ-209
later); streaming AEAD; a sealed-box or HPKE primitive; post-quantum option for key wrapping,
because health records are long-lived and "collect now, decrypt later" applies to wrapped keys
(Tink X-Wing HPKE [C10] is one path; age 1.4.0 is post-quantum by default [C12] but is a file tool,
not an app library). Working recommendation: Tink on Android if a web path is verified, otherwise
libsodium; decided by a spike with test vectors shared between platforms.

## A3. What the MVP schema must already carry
Required now so v1.1 is additive (backend-engineer implements; ADR-003 already has items 1-3):
1. `documents.encryption_version smallint not null default 0` with `check (encryption_version = 0)`
   in the MVP, widened in v1.1.
2. `documents.object_key` is a random UUID, never derived from content or names, so migration can
   write the ciphertext under a new key and swap atomically.
3. `documents.sha256` is defined as the SHA-256 of the **plaintext optimised file, computed on the
   device** (duplicate detection, REQ-006). In v1.1 this becomes a keyed hash (HMAC under a
   group-derived key) so the server can't confirm "this family holds file X"; the column comment
   says so now. `size_bytes` is the stored size.
4. **No other stored objects with document content** in the MVP: source-row crops (REQ-008) and
   thumbnails are rendered on the device from the document, not uploaded. If any are ever stored,
   they get their own `encryption_version`.
5. Membership changes (`join`, `leave`, `role_change`, removal) are recorded in `activity_log`
   (ADR-003), which v1.1 uses to trigger rotation.
6. **Fail closed in MVP clients:** the MVP app and web app must refuse to open a document whose
   `encryption_version` is not 0 and show "Update the app to open this document". This is MVP
   code (SR in threat model) because MVP installs will meet v1.1 documents.
7. Do not create v1.1 tables now. Reserved names, so nothing else takes them: `devices`,
   `group_keys`, `group_key_grants`, `document_keys` (or `documents.wrapped_dek`,
   `documents.gk_version`).

## A4. Consequences
- MVP: simple and testable; providers and anyone holding those accounts can read data (accepted).
- v1.1: providers hold ciphertext of files only; values and text stay server-readable. Losing every
  device **and** the recovery sheet loses the documents; that is the price of the design and must
  be said plainly in the v1.1 onboarding.
- Rotation cost grows with document count (one re-wrap per document, small DB writes), not with
  file size.

---

# Part B: Backup security

## B1. Dump encryption
- Tool: **age** (current release v1.4.0, 1 Dec 2026, "post-quantum by default") [C12]. Encryption
  uses only **recipient public keys**; decryption needs the identity (private key) [C13], so the
  runner that encrypts cannot decrypt. Reason: a compromised GitHub account or workflow then gets
  write access to future dumps, not the content of stored ones.
- Pipeline (ADR-005 item 4): `pg_dump` (custom format) piped straight into `age -R <recipients>`,
  then uploaded as `db-YYYY-MM-DD.dump.age` (ADR-005). Plaintext is never written to disk. Logs show PASS/FAIL and exit codes only, because Actions logs in a public repo are public.
- Pin the age release and verify its checksum in the workflow (the project publishes provenance
  proofs for its binaries [C13]); no `curl | sh`.
- The runner still sees plaintext in memory while dumping. Accepted: it is GitHub-hosted, ephemeral,
  and holds the DB URL anyway (threat model 6.11).
- If the post-quantum recipient type is used, the owner's identity must be generated with the same
  age version or later (`age-keygen` in v1.4.0); check in slice 1.

## B2. Key custody
- The **owner** generates the backup identity on their own computer, not in CI and not on a shared
  machine: `age-keygen -o backup-identity.txt`, then protects it with a passphrase
  (`age -p backup-identity.txt > backup-identity.txt.age`; age decrypts passphrase-protected
  identity files on use [C13]) and deletes the plain file.
- Copies: (1) passphrase-protected identity on two USB drives in two places (home, and a trusted
  relative); (2) the passphrase in the owner's password manager; (3) optional: a printed copy of the
  identity in a sealed envelope with (1). Hardware-token option: `age-plugin-yubikey` [C13]
  (OPEN; costs a key, not $0 unless the owner already has one).
- **Changed on 1 Jan 2027:** copy (1) needs no USB drive: the locked identity goes into the owner's own Google Drive and onto their phone, made with
  `ops/setup/keys.mjs`, which can then delete it from the computer. The passphrase never goes into the same Drive. A real restore and every check with real
  reports happen on a computer or phone that only the owner manages, never on one that an employer or anyone else manages.
- Only the **public** recipient goes to GitHub (`BACKUP_AGE_RECIPIENTS`).
- **OPEN:** a second custodian (same person as the v1.1 recovery custodian). Recommended.
- Review once a year: can the owner still decrypt (proved by the quarterly real restore, B6)?

## B3. B2 bucket and application keys
- Bucket `db-backups`: private, separate from `documents-overflow`. Default SSE-B2 at rest [C3]
  (defence in depth; age is the real protection).
- Backup key (`B2_BACKUP_KEY_ID` / `B2_BACKUP_APPLICATION_KEY`): restricted to `db-backups` [C14],
  capabilities **`listFiles`, `writeFiles` only** (no `readFiles`, no `deleteFiles`), optional
  `namePrefix` limit [C14]. Whether the console allows that exact set is not verified; if not,
  create the key with the B2 command-line tool with explicit capabilities (slice 1 checks).
- No read key for `db-backups` is stored in GitHub (OD-001). The owner downloads dumps through
  the B2 console for the quarterly restore.
- No key that can change bucket settings (lifecycle, lock) is stored anywhere; the owner changes
  those in the console.

## B4. Lifecycle: 7 days
- Deletion timeline (DISCOVERY_SUMMARY D12, ADR-005): `daysFromUploadingToHiding = 5`, `daysFromHidingToDeleting = 1`. Rules run
  once a day, so every dump is gone at most 7 days after upload. Hidden files still count toward storage until deleted [C15]; the usage
  alert counts them (ADR-005 item 6).
- Object names: `db-YYYY-MM-DD.dump.age` (ADR-005), and the markers of deleted accounts,
  `tombstones/<account id>.json` (B7). No names or emails in either.

## B5. Object Lock (consideration; OPEN for the owner)
- Why: the backup key has `writeFiles`, and in B2 hiding a file is a write operation; a hidden
  file is then deleted by the lifecycle rule a day later. So an attacker with the GitHub secret
  could hide every dump and wait. Object Lock keeps locked versions until retention ends.
- B2 supports governance and compliance modes; compliance retention cannot be shortened or removed
  by anyone; governance can be overridden only with the `bypassGovernance` capability [C16].
- Recommendation: **governance mode, default retention 5 days** (equal to the hiding age, so the lock never stops the 7-day deletion), on `db-backups`; no stored key has
  `bypassGovernance`. Reason: protects against the GitHub-secret attack; governance (not compliance)
  lets the owner remove a dump early if they must (e.g. a mistaken dump with data that must go).
- To verify in slice 1 before enabling: that enabling on the existing bucket works [C17], that the
  lifecycle rule deletes the version once retention has passed, and that there is no cost (not
  stated on the pages read today).

## B6. Restore test (**OD-001**, decided 19 Dec 2026)
1. **Monthly, automated in CI, with a throwaway key:**
   1. Take a fresh dump.
   2. Encrypt it with a key generated in the job, then decrypt it.
   3. Restore it into a throwaway local Postgres.
   4. Check **with exit codes only** that every table's row count is above 0 and that the
      migrations table equals `main`.
   5. Print PASS or FAIL and nothing else.
   6. Destroy the key.

   Nothing else runs on the restored data: no pgTAP and no canary row. No counts reach the logs,
   which are public in a public repo. An exit-code check also confirms that the newest stored
   dump exists and parses as an age file, without decrypting it.
2. **Quarterly, by the owner, offline:** restore a real stored dump with the offline identity,
   following B7 steps 2 to 4. This proves the stored artifact and key custody.

Reason: CI never holds a key that decrypts stored dumps, and the path still runs automatically
every month. Considered and not chosen: a restore-test key in CI, and a fully manual monthly
restore.

## B7. Restore procedure (disaster recovery)
1. Declare the incident; stop scheduled jobs (disable `purge.yml` and `backup.yml` so the newest
   good dump isn't aged out or overwritten by an empty one).
2. On the owner's computer: download the newest good `db-*.dump.age` from the B2 console.
3. `age -d -i backup-identity.txt.age <dump> > restore.dump` (passphrase prompt); keep the file on
   an encrypted disk; delete after.
4. Restore into a local Postgres first and check counts and the migrations table.
5. Restore into the (new or resumed) Supabase project with `pg_restore` over the session pooler;
   reset custom role passwords, which backups don't hold [C18].
6. **Replay deletions:** run `node ops/restore.ts` (STORY-098) on the restored database before
   reopening the app. It purges every account named under `tombstones/` again (threat model 6.12).
7. Rotate the DB password, `JOB_SECRET` and any key that may have been involved; update GitHub and
   Edge Function secrets.
8. Documents are not in the dump (owner decision). Check each `documents` row against storage with
   a HEAD; mark missing ones `source missing` (OPEN with backend: label text).
9. Re-enable jobs; record the restore in `docs/STATUS.md` (no data in the note).
Target: written as `docs/runbooks/restore.md` in slice 1 (devops-release), rehearsed in the first
quarterly owner restore.

## B8. Secrets and environments (canonical table in DISCOVERY_SUMMARY part 2)
These are the backup-relevant and security-relevant rows; the canonical table in the team lead's
review is authoritative. The environments are `ops`, `preview` and `production`; with OD-001 decided, `restore-test` is not created;
there is no `backup` environment.

| Where | Name | Kind | Holds / scope |
| --- | --- | --- | --- |
| Repo variables | `B2_BACKUP_BUCKET`, `B2_S3_ENDPOINT`, `B2_REGION`, `BACKUP_AGE_RECIPIENTS` (owner's age **public** key only, OD-001), `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | variable | Not secret |
| Env `ops` (branch `main` only, no reviewers) | `SUPABASE_DB_POOLER_URL` (ideally a read-only backup role, OPEN, threat model 6.11), `B2_BACKUP_KEY_ID` / `B2_BACKUP_APPLICATION_KEY` (`db-backups` only; `listFiles` + `writeFiles`), `R2_USAGE_ACCESS_KEY_ID` / `R2_USAGE_SECRET_ACCESS_KEY` (Object Read), `B2_USAGE_KEY_ID` / `B2_USAGE_APPLICATION_KEY` (read only), `JOB_SECRET` | secret | Keep-alive, backup, restore test (C), usage, purge |
| Env `preview` (branch `main` only) | `CLOUDFLARE_API_TOKEN` (Pages edit only) | secret | Preview deploy |
| Env `production` (owner approval per run) | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `CLOUDFLARE_API_TOKEN`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` | secret | Signed APK, production deploy, migrations |
| Edge Function secrets | `JOB_SECRET`, `WATCHDOG_SECRET`, `GOOGLE_WEB_CLIENT_ID`, R2/B2 document keys (ADR-004) | secret | Edge Functions |
| Cloudflare Worker (only if the watchdog is approved) | `WATCHDOG_SECRET`, `GITHUB_WATCHDOG_TOKEN` (fine-grained; this repo; Issues write and Actions write) | secret | Watchdog. It holds **no** database or B2 credentials and calls `ops-status`, which answers only late or on time. |

`main.yml` signs its APK with a CI-only key and never with the release key. Kept out of GitHub
entirely: the backup identity, the Supabase secret key (Edge Functions only) and the
document-bucket keys (Edge Functions only).

## B9. Consequences
- A leaked dump (T6) is useless without the owner's offline identity.
- A GitHub compromise can write and (without Object Lock) hide dumps, but can't read stored ones
  (OD-001).
- Recovery depends on the owner's custody; the quarterly restore makes a lost key visible within
  three months.
- Deleted accounts leave the dumps within 7 days and are re-deleted after any restore.

## Alternatives considered
- GPG for dumps: rejected; age has a smaller surface and no keyring to manage [C13].
- Symmetric passphrase dumps (`age -p` on the runner): rejected; the runner would hold the
  decryption secret.
- Encrypting documents in the MVP: rejected by the owner decision; v1.1.

## Sources (all accessed 19 Dec 2026)
- [C1] Supabase API keys: https://supabase.com/docs/guides/api/api-keys
- [C2] Cloudflare R2 data security: https://developers.cloudflare.com/r2/reference/data-security/
- [C3] Backblaze, B2 encrypts new uploads by default (14 Sep 2026): https://www.backblaze.com/blog/backblaze-b2-to-encrypt-new-uploads-by-default/
- [C4] Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- [C5] Backblaze B2 S3-compatible API: https://www.backblaze.com/docs/cloud-storage-s3-compatible-api
- [C6] Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- [C7] Android Keystore: https://developer.android.com/privacy-and-security/keystore
- [C8] libsodium documentation (1.0.22-stable; audit link): https://libsodium.gitbook.io/doc
- [C9] libsodium 2017 audit (v1.0.12/1.0.13): https://www.privateinternetaccess.com/blog/libsodium-audit-results/ (via search summary; report PDF not opened)
- [C10] Tink Java releases (1.24.0, tink-android, X-Wing HPKE on Android): https://github.com/tink-crypto/tink-java/releases
- [C11] AndroidX Security release notes (security-crypto deprecated): https://developer.android.com/jetpack/androidx/releases/security
- [C12] age releases (v1.4.0, 1 Dec 2026, post-quantum by default): https://github.com/FiloSottile/age/releases
- [C13] age README (recipients/identities, passphrase-protected identities, YubiKey plugin, binary provenance): https://github.com/FiloSottile/age
- [C14] Backblaze application keys: https://www.backblaze.com/docs/cloud-storage-application-keys
- [C15] Backblaze lifecycle rules: https://www.backblaze.com/docs/cloud-storage-lifecycle-rules , https://help.backblaze.com/hc/en-us/articles/360039296494-How-to-set-Lifecycle-Rules-on-B2 (via search summary)
- [C16] Backblaze Object Lock: https://www.backblaze.com/docs/cloud-storage-object-lock (via search summary)
- [C17] Enable Object Lock with the S3-compatible API: https://www.backblaze.com/docs/cloud-storage-enable-object-lock-with-the-s3-compatible-api
- [C18] Supabase backups (free plan: export with db dump; custom role passwords not included): https://supabase.com/docs/guides/platform/backups

Not verified today: B2 presigned URL maximum; whether a B2 key can hold exactly
`listFiles`+`writeFiles`; Object Lock cost and its interaction with lifecycle deletion; maintained
libsodium bindings for Android and web; a maintained Tink implementation for browsers; WebCrypto
support for the curve a browser device key would need.
