# STORY-079: Encrypted offline cache holds only my own profile's records

- **Role:** a parent at a clinic with no signal.
- **Goal:** my own records are on my phone, encrypted; other family members' records are never stored on it.
- **Reason:** REQ-030 "Own records viewable offline; other members' records not cached" (owner decision).
- **Linked:** REQ-030, REQ-019
- **Size:** one PR (sync filter and encrypted local store; library choice per the team lead's ADR).

## Acceptance criteria
1. **Given** account M with own profile P_M in the STORY-058 fixture, **when** sync completes, **then** the local store contains rows for P_M only (documents, pages metadata, lab values, medicines, policies, emergency card, and the files of P_M's documents) and zero rows or files for P_O, P_C, P_V or P_X (M manages none of them). *(integration: `apps/mobile/test/STORY-079.cache-scope.test.ts`)*
2. **Given** M views P_C's documents while online, **then** nothing from P_C is written to the local store or to the file cache (images and PDFs are streamed or kept in memory only). *(integration: same file, inspecting the store and the cache directory after viewing)*
3. **Given** the local store files on disk, **then** they are encrypted: reading them without the key finds none of the synthetic fixture strings (marker names, values, profile name). *(integration: `apps/mobile/test/STORY-079.cache-encrypted.test.ts`)*
4. **Given** the cache key, **then** it is generated on the device and held in Android Keystore, never sent to the server or logged. *(integration: same file)*
5. **Given** a document is trashed, purged or moved away (leave), **when** sync runs, **then** it is removed from the local store. *(integration: cache-scope test file)*
6. **Given** a caregiver C who manages P_X (`managed_by` = C), **then** only P_X's emergency card is cached, and no other P_X data (no reports, values, medicines or policies). (OD-007, decided 19 Dec 2026). *(integration: cache-scope test file)*

7. **Given** the web app, **then** it caches no records: after viewing reports and values, IndexedDB, Cache Storage, localStorage and the service worker cache hold no record data (REQ-030 is Android only; OD-007, decided 19 Dec 2026). *(UI-web: `e2e/web/STORY-079-web-no-cache.spec.ts`)*

## Edge cases
- Empty: no own documents: cache is empty and offline screens say "Nothing saved on this phone yet".
- Error: sync interrupted: cache keeps the last complete state, never a half-written one.
- Offline: see STORY-080.
- Permissions: cache scope is the same for every role.
- Older user / Doctor: Doctor Mode offline can show only the own profile.

## Out of scope
- Offline editing or uploading. On-device document encryption at rest in storage (REQ-101).
