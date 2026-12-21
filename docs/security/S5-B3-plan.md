# S5-B3 plan-stage security requirements: the emergency card in two taps, with its offline copy (Android)

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-B3 (STORY-051 AC1-5, STORY-073 AC5, STORY-080 AC3, 5).
Design: ADR-006 (offline cache), THREAT_MODEL 6.5, 6.6, SR-10, SR-12, SR-16. Compliance: `docs/compliance/DATA_INVENTORY.md` row 12b,
CONSENT C7 (commit `b150788` on this branch).

This PR is the first to keep health data on the phone. Every item below is a requirement the qa-lead can write a test from. "MUST" items block
the merge. Library facts were read from the published packages on the npm registry on 21 Dec 2026, because `docs.expo.dev` was not reachable
from this session (each such fact is marked "package source"). Android facts are from developer.android.com on 21 Dec 2026.

## 0. Facts relied on (checked 21 Dec 2026)
| Fact | Source | Status |
| --- | --- | --- |
| `expo-sqlite` 58.0.19 (latest on the SDK 58 line, published 12 Dec 2026) builds SQLCipher on Android when the config-plugin prop `useSQLCipher: true` is set: the plugin writes `expo.sqlite.useSQLCipher` into gradle.properties, and `android/build.gradle` then compiles `vendor/sqlcipher` in place of `vendor/sqlite3` | package source: `https://registry.npmjs.org/expo-sqlite/-/expo-sqlite-58.0.19.tgz` (`plugin/build/withSQLite.js` lines 36-45, `android/build.gradle` lines 16-23) | verified (code read) |
| The bundled SQLCipher is **4.17.0** on SQLite **3.53.3**, built against OpenSSL (`find_package(openssl ...)`) | same tarball, `vendor/sqlcipher/sqlite3.c` (`CIPHER_VERSION_NUMBER`, `SQLITE_VERSION`), `android/CMakeLists.txt` line 48 | verified (code read) |
| Without SQLCipher, `PRAGMA key` does nothing and the file stays plain, so `PRAGMA cipher_version` must be checked | ADR-006 Context (Expo docs, 19 Dec 2026) | not re-read today (docs.expo.dev blocked); the test in R1 proves it on the device instead |
| `openDatabaseAsync(name, options?, directory?)`, `deleteDatabaseAsync(name, directory?)`. The default directory on Android is `filesDir/SQLite` | package source, `build/SQLiteDatabase.d.ts` lines 362, 398; `android/.../SQLiteModule.kt` line 40 | verified (code read) |
| `expo-secure-store` 58.0.4 (the version in `apps/mobile/package.json`) on Android encrypts each value with an AES-256-GCM key kept in the Android Keystore (`KeyGenParameterSpec`, `BLOCK_MODE_GCM`, `setUserAuthenticationRequired(options.requireAuthentication)`), and keeps the ciphertext in a `SecureStore` SharedPreferences file. Options: `keychainService`, `requireAuthentication`, `keychainAccessible` (iOS) | package source: `https://registry.npmjs.org/expo-secure-store/-/expo-secure-store-58.0.4.tgz` (`android/.../encryptors/AESEncryptor.kt` lines 60-64, `SecureStoreModule.kt` lines 89-91, `build/SecureStore.d.ts`) | verified (code read) |
| expo-secure-store's config plugin (`configureAndroidBackup`, default true) adds backup rules that **include** shared preferences and exclude only `SecureStore`. The plugin is **not** in `apps/mobile/app.config.ts` `plugins` today, so those rules are not applied | package source, `plugin/src/withSecureStore.ts`, `android/src/main/res/xml/secure_store_*_rules.xml`; `apps/mobile/app.config.ts` on `main` | verified |
| `android:allowBackup="false"`: "For apps targeting Android 12 (API level 31) or higher ... On devices from some device manufacturers, specifying `android:allowBackup="false"` disables cloud-based backup and restore ... but doesn't disable device-to-device transfers for the app." Data-extraction rules have `<cloud-backup>`, `<device-transfer>` and `<cross-platform-transfer>` sections. Files under `getCacheDir()`, `getCodeCacheDir()` and `getNoBackupFilesDir()` "are always excluded even if you try to include them" | https://developer.android.com/identity/data/autobackup (read 21 Dec 2026) | verified |
| The app targets API 36 (`targetSdkVersion: 36`) and sets `allowBackup: false` | `apps/mobile/app.config.ts` on `main` | verified |
| SQLCipher's raw-key form `PRAGMA key = "x'<64 hex>'"` (no key derivation) | SQLCipher documentation (zetetic.net), not read today | **UNVERIFIED**; R2's test proves the key is in effect, whatever the form |

## 1. Requirements

### R1. SQLCipher really active, or no cache at all (MUST; ADR-006 item 1, SR-10)
1. `app.config.ts` adds `['expo-sqlite', { useSQLCipher: true }]`. `expo-sqlite` is pinned exactly on the SDK 58 line, at 58.0.19 or the version
   the lockfile resolves, with its SQLCipher version recorded in the PR.
2. On every open, in this order: open, then `PRAGMA key` as the **first** statement, then `PRAGMA cipher_version`. If the result is empty or the
   query fails, close the handle, delete the file (R6's file set), keep **no** offline copy (the online card still works), and log one
   registered event, `offline_store_unavailable`, with a code only.
3. Tests:
   - unit, with a fake database whose `cipher_version` is empty: no write happens, the file is deleted, and the screen falls back to online;
   - **on the emulator (android-qa), the direct proof:** after one card is cached, read the first 16 bytes of the database file through
     `run-as`. They must **not** be `SQLite format 3\0`. Opening the file without the key must fail. Opening it with the key must return the card;
   - CI checks that `cipher_version` is non-empty on the emulator (ADR-006 Consequences).

### R2. The key is made on the device and never leaves it (MUST; ADR-006 item 2)
1. 32 bytes from a CSPRNG (`expo-crypto` `getRandomBytes` or `crypto.getRandomValues`), made at the first cache write and never derived from the
   account, the device or the time.
2. Stored with `expo-secure-store` under a fixed key name and a dedicated `keychainService` (for example `fhr.offline`), with
   `requireAuthentication: false` (ADR-006: not bound to biometrics; the app lock gates the UI).
3. Never logged, never sent, never in a crash report, never in React state that reaches DevTools in release, and never in an error message. The
   only consumer is the `PRAGMA key` call.
4. If the key is missing or unreadable (a Keystore reset, or the "out of sync" case in `SecureStoreModule.kt` line 165), the store is treated as
   corrupt: wipe (R6) and resync. Never create a new key over an old file.
5. Tests:
   - unit: the key bytes come from the injected RNG, with 32 bytes and a 64-hex encoding;
   - log capture: run open, write, read and wipe with a known key; the key's hex, and any 8-character substring of it, appears in no captured
     log line or network request (stub `fetch`);
   - emulator: the SecureStore SharedPreferences file holds no 64-hex string.

### R3. Nothing leaves through backup or device transfer (MUST; ADR-006 item 7, SR-12)
`allowBackup: false` is **not enough** on API 31+ on some manufacturers' devices for device-to-device transfer (section 0).
1. Keep `allowBackup: false`.
2. Add `android:dataExtractionRules` pointing to an app-owned XML file that **excludes everything** in `<cloud-backup>`, `<device-transfer>` and
   `<cross-platform-transfer>`: `root`, `file`, `database`, `sharedpref`, `external` and the `device_*` domains, each with path `.`. Add it
   through our own config plugin. Do not use expo-secure-store's plugin rules (they include shared preferences); if that plugin is ever added,
   set `configureAndroidBackup: false`.
3. Put the database in `getNoBackupFilesDir()`, which the docs say is always excluded, through the `directory` argument of `openDatabaseAsync`
   and `deleteDatabaseAsync`. A small native getter in one of our `modules/` provides the path (expo-file-system's directory list was not
   checked for it today).
4. Tests:
   - config test: the prebuilt manifest has `allowBackup="false"` and `dataExtractionRules`, and the XML excludes each domain in all three sections;
   - unit: the database path starts with the no-backup directory;
   - optional emulator check: `adb shell bmgr backupnow <package>` reports the package as not eligible or backs up nothing (record the output;
     not a gate).

### R4. Only emergency cards: the user's own and those of people they manage (MUST; ADR-006 item 4, OD-007, DATA_INVENTORY 12b)
1. The store has **one** table for cards, keyed by `profile_id`, with the card fields, the contact fields, `updated_at` and the local `synced_at`.
   No other table holds health data, and no other profile data (names beyond the card row, documents, values, insurance or other people's cards). Amended 21 Dec 2026 (team lead's
   S5-B3 decision 2, security agreed with conditions): the card row may also hold `profile_name`, the name EC-1 shows, and a birth value, so
   that a helper can tell whose card it is on a cold start with no network. Conditions:
   - same row, scope (R4.2 and R4.3) and wipe (R6) as the card, and added to the schema test's allowed column list;
   - the birth value is the **birth year** unless the design needs an exact age for young children. Then store `birth_date`, and say why in
     S5-B3.md;
   - neither value is logged or shown outside the card screens;
   - DATA_INVENTORY row 12b is updated to match (compliance).
2. What the device may cache is what the server answers to a read **as the caller** (RLS) for the caller's own profile and for profiles with
   `managed_by = auth.uid()`. The scope is computed on the server read, never from a client list.
3. Every successful sync **replaces** the set. A cached card whose profile is not in the new answer is deleted in the same transaction: the person
   handed over, consent withdrawn, caregiver demoted, profile removed.
4. Tests:
   - unit or integration with a seeded backend:
     - a caregiver caches their own card and their managed person's card, and **not** a third member's card that is readable online;
     - after `managed_by` changes or consent is withdrawn, the next sync removes that card;
     - offline, a card of someone not managed shows "Available when online" (STORY-051 AC3);
   - schema test: the store's table list and column list equal the allowed list exactly.
5. Residual (accepted): a managed card removed on the server stays on a phone that never comes online again until the next sync or sign-out, as
   THREAT_MODEL 6.6 already accepts for the own cache.

### R5. A damaged entry shows "Not available offline" (MUST; STORY-051 edge case)
1. Each stored card is validated on read with the same core validator as an online card (`insights/emergency-card.ts`). On failure (bad JSON, a
   missing field, a wrong type, a value over the S5-B2 limits), the screen shows "Not available offline", never part of a card, and the row is
   deleted so the next sync rewrites it.
2. A SQLCipher read error (wrong key, a failed page HMAC, a damaged file) is a damaged **store**: wipe (R6) and show "Not available offline yet",
   or the online card when connected.
3. No content of a damaged row reaches a log or the screen: one registered event with a code only.
4. Tests:
   - unit: each damaged-row case gives the state and no partial field;
   - emulator: overwrite bytes in the middle of the database file through `run-as`; the app shows the state and does not crash, and logcat
     holds no card text (the S5-0b logcat check).

### R6. The wipe: everything gone before the sign-in screen shows (MUST; ADR-006 item 6, STORY-080 AC3, 5, 6)
1. **Triggers:**
   - sign-out;
   - the server saying the membership ended (STORY-069) or the account is being deleted (STORY-088: the request signs every device out, so the
     next refresh fails);
   - a 401 that a refresh cannot fix;
   - **at app start, a store that belongs to a different account id** than the signed-in one (THREAT_MODEL 6.6 addition). Store the account id
     inside the encrypted database and compare it before any read.
2. **What is deleted, in this order:**
   - close the handle;
   - delete the database file **and its sidecar files** (`-wal`, `-shm`, `-journal`), checking that no file with the database's name prefix is
     left in its directory;
   - delete the key from expo-secure-store (`deleteItemAsync` with the same `keychainService`);
   - delete any other file the feature made (none is planned for cards).
3. **Ordering against the UI:** the sign-in screen, or any account's screen, is not drawn until the wipe has completed or has been recorded as
   pending.
4. **Part-way failure (STORY-080 AC6):** write a "wipe pending" marker file in the no-backup directory **before** starting. Delete it last. At
   launch, if the marker exists, redo the wipe before reading anything or drawing any account screen.
5. Tests:
   - integration (`apps/mobile/test/STORY-080.wipe-on-signout.test.ts`), for each trigger: after it runs, the directory listing has no database
     file or sidecar, `getItemAsync` for the key returns null, and the marker is absent;
   - order: the wipe promise resolves before the sign-in route renders;
   - a fake filesystem that throws on the second delete leaves the marker, and the next launch completes the wipe before any read;
   - a different account id at start causes a wipe and no read;
   - emulator (`e2e/mobile/STORY-080-signout-wipe.yaml`): sign out, sign in as another account, and `run-as ls` of the no-backup directory shows
     none of the first account's files.

### R7. The screens (MUST; SR-16, THREAT_MODEL 6.5)
1. `emergencyWho`, `emergencyCard`, `emergencyEdit` and `emergencyAbout` draw behind FLAG_SECURE. They are already secure by default since S5-0b's
   `isSecureScreen`; the test asserts it by name.
2. The card sits behind the app lock: there is no lock-screen route, widget, notification, app shortcut or deep link that opens it while
   locked. Test: with the lock on and the app locked, a deep link to the card route shows the lock screen.
3. **The "Call" button** builds `tel:` from the stored phone filtered to `[0-9+]` (the S5-B2 server check already limits the characters), and opens
   the dialler with `Linking.openURL`, which is the dial action. The app does **not** request `CALL_PHONE`. Tests:
   - unit: a phone like `12;javascript:x` gives `tel:12`;
   - config: the merged manifest has no `CALL_PHONE`.
4. Nothing of the card or the contact goes to a log, a notification, an error message, analytics or a crash report. That includes "Last updated"
   dates and the contact name (compliance line 22). Covered by the S5-0b release logging plus a log-capture case that opens a cached card.

### R8. The web keeps nothing (MUST; ADR-006 item 8)
The web card is online only. Test: after opening a card in the e2e run, `localStorage`, `sessionStorage`, IndexedDB and Cache Storage hold no
card field (Playwright reads all four).

## 2. What security reviews on the PR
- R1 to R8, each with its test named and run.
- The PR pastes:
  - the SQLCipher version from `PRAGMA cipher_version` on the emulator;
  - the first 16 bytes of the database file (hex);
  - the prebuilt `AndroidManifest.xml` application attributes;
  - the data-extraction XML.
- **Not run here:** nothing in this document was executed on a device; R1.3, R3.4, R5.4 and R6.5 are emulator steps for android-qa.
