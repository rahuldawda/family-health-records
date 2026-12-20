# ADR-006: Offline cache

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead · Reviewers: android-developer, security-engineer

## Context
REQ-030 requires that the signed-in person's own records open in flight mode, that other
members' records are not cached, and that the encrypted cache is wiped on sign-out. REQ-019
requires that the emergency card works offline.
Facts checked on 19 Dec 2026 (https://docs.expo.dev/versions/latest/sdk/sqlite/):
- `expo-sqlite` supports SQLCipher on Android and iOS through the config-plugin option
  `useSQLCipher: true`.
- If SQLCipher is missing from the build, `PRAGMA key` silently does nothing and the data stays
  plain, so `PRAGMA cipher_version` must be checked.

Also checked (https://docs.expo.dev/versions/latest/sdk/securestore/): `expo-secure-store`
encrypts with an Android Keystore key, and its data must be excluded from Auto Backup.

## Decision
1. **Database.** `expo-sqlite` with SQLCipher. On open, the app runs `PRAGMA cipher_version`,
   and if it is empty, caching is refused: the app works online only and reports an error
   code, never data. Reason: it is Expo's own module and works with Continuous Native
   Generation (ADR-002). op-sqlite also supports SQLCipher, but its docs don't show how to pass
   the key, so it is the fallback (https://op-engineering.github.io/op-sqlite/docs/installation).
2. **Key.** 32 random bytes, generated on first sign-in and stored with `expo-secure-store`
   (Keystore-backed). It is not bound to biometrics, because the app lock (REQ-029) already
   gates the UI, and a fingerprint change would otherwise destroy the cache.
3. **Files.** The optimised PDFs and images of the own profile are stored in app-private
   storage and encrypted with AES-256-GCM. The key is a non-exportable Android Keystore key
   used from a small Kotlin module in `modules/` (platform `javax.crypto` with the
   `AndroidKeyStore` provider, not a hand-rolled cipher). A setting caps the file cache. The
   default cap is set in slice 8 from measured sizes, about 500 MB per person in the owner's
   estimate. Rows and confirmed values are always cached, and files are evicted oldest-viewed
   first.
4. **Scope.** The cache holds:
   - the own profile's documents (metadata, page text, files);
   - the own profile's confirmed and pending lab values;
   - the own profile's medicines, insurance policies and emergency card.

   It holds nothing from other profiles. Whether a caregiver may cache the emergency card of a
   profile they manage was decided (OD-007): yes, the emergency card only, for profiles with
   `managed_by` = the user, and nothing else from them. That settles the conflict between REQ-019
   ("works offline") and REQ-030 ("other members' records not cached").
5. **Sync.** Sync runs on app foreground and on pull-to-refresh, by `updated_at` since the last
   sync, for the own profile only. Writes made offline are not supported in the MVP; upload
   needs a connection and queues on the device (REQ-003 resume) in the same encrypted database.
6. **Wipe.** The app deletes the database file, the file directory and both keys on any of these:
   - sign-out;
   - account deletion;
   - a 401 from the server that a session refresh cannot fix;
   - the membership being removed.

   A Maestro test checks the files are gone (android-qa scope).
7. **No Android backup.** `android:allowBackup="false"` (ADR-002 item 9), so neither the database, the files nor the secure-store data can leave through Android backup.
8. **Web.** It caches no health data persistently: no IndexedDB, Cache Storage or localStorage
   for records, and only in-memory state. Reason: a shared family computer is the common case,
   and browsers offer no hardware-backed key. REQ-030 applies to Android only (OD-007).

## Consequences
- Offline Doctor Mode and the emergency card work for the own profile only.
- A device without SQLCipher in the build can't cache, and CI checks
  `PRAGMA cipher_version` on the emulator.

## Web session storage (slice 2, decided 19 Dec 2026, security review L5)
The web app keeps the Supabase session (access and refresh token, no health data) in `localStorage` under `fhr.session`, so a reload keeps
the person signed in (STORY-085 AC2). This does not conflict with item 8: the browser still caches no health data. The risk is script
injection reading the token; the compensating control is the strict CSP (`script-src 'self'`, no inline script, no third-party script,
`connect-src` limited to our origin and the Supabase project). Sign-out ends the session on the server first (a refresh happens first if the
access token has expired) and then removes the key; a refused refresh removes it too. The Google redirect state waits in `sessionStorage`
for the seconds of the round trip and is removed on return. Reviewed by security; if the CSP ever has to allow a third-party script, this
decision must be reopened.
