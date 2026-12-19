# STORY-080: Opens in flight mode; cache wiped on sign-out

- **Role:** a parent on a flight; anyone handing in an old phone.
- **Goal:** the app opens and shows my records in flight mode, and signing out leaves nothing behind.
- **Reason:** REQ-030 "Opens in flight mode; encrypted cache wiped on sign-out".
- **Linked:** REQ-030, REQ-029, REQ-035
- **Size:** one PR (offline start path, wipe routine, Maestro flows).

## Acceptance criteria
1. **Given** a synced own profile, **when** the device is in flight mode and the app is cold-started and unlocked, **then** Home, the own documents list, a cached document, the own trends and the emergency card open without any error dialog. *(UI-mobile: `e2e/mobile/STORY-080-flight-mode.yaml`)*
2. **Given** flight mode, **then** a small "Offline" banner shows, and other profiles show "Available when online". *(UI-mobile: same flow)*
3. **Given** sign-out, **then** the local store, the document file cache and the Keystore cache key are deleted before the sign-in screen shows. *(integration: `apps/mobile/test/STORY-080.wipe-on-signout.test.ts`)*
4. **Given** sign-out followed by sign-in as a different account on the same phone, **then** none of the first account's records are visible or present on disk. *(UI-mobile: `e2e/mobile/STORY-080-signout-wipe.yaml`; integration: same test file)*
5. **Given** the server says the membership ended or the account was deleted (STORY-069, STORY-088), **then** the same wipe runs. *(integration: same test file)*
6. **Given** the wipe fails part-way (e.g. file locked), **then** it retries on next launch before showing any data. *(integration: same test file)*

## Edge cases
- Empty: offline with an empty cache shows "Nothing saved on this phone yet".
- Error: covered above.
- Offline: whole story; sign-out while offline still wipes locally.
- Permissions: all roles.
- Older user (Calm Mode): offline banner uses words, not only an icon.
- Doctor: Doctor Mode for the own profile works offline.

## Out of scope
- Remote wipe of a lost phone.
