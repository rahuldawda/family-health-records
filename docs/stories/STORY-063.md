# STORY-063: Signed storage links follow the role matrix

- **Role:** any member opening a document; owner, caregiver or member uploading.
- **Goal:** download and upload links are only issued to people the matrix allows, and expire quickly.
- **Reason:** files live outside the database, so RLS alone does not protect them.
- **Linked:** REQ-023, REQ-022; storage routing in STORY-099
- **Slice:** 4, PR S4-7, with STORY-099 AC1-5 and STORY-070 AC2. Contract tests run against MinIO in CI (already used by the backup restore test, docs/CI.md), so no real R2 or B2 account is needed to build or merge; the hosted functions need the owner's R2 and B2 setup (ADR-004 decision 7).
- **Size:** one PR (signing Edge Function; contract tests). Fixture: STORY-058.

## Acceptance criteria (contract: `backend/supabase/functions/tests/STORY-063.signed-urls.int.test.ts`)
1. **Given** O, C, M and V, **when** each asks for a download link to D_X_C and D_M_M, **then** each gets a link (view row: yes for all).
2. **Given** O, C, M and V, **when** each asks for a download link to D_2 (group G2), **then** each gets 404 and no link (their RLS does not return D_2, so the function does not reveal that it exists).
3. **Given** the upload cells of STORY-059, **when** each role asks for an upload link for P_O, P_C, P_M, P_V and P_X, **then** a link is issued exactly where STORY-059 says "allowed" and 403 everywhere it says "denied" (owner: all; caregiver: all; member: P_M only; viewer: none). 403 is used here because the caller can see these profiles but the role denies the action.
4. **Given** O, C, M, V, **when** asking for an upload link for P_O2, **then** 404 for all four (profile not visible to them).
5. **Given** no session or an expired session, **then** 401.
6. **Given** any issued link, **then** its expiry is at most 300 seconds after issue (asserted from the signed URL's expiry parameter), and using it after expiry fails (tested against a local S3-compatible emulator).
7. **Given** an upload link, **then** the object key is a random UUID with no name, date, type or profile id in it.
8. **Given** a download is issued, **then** a "viewed" entry is written to `activity_log` (STORY-070).
9. **Given** the function's logs, **then** they contain no object keys, file names or document metadata (STORY-096).

## Edge cases
- Error: storage provider down returns 503 with "Try again in a minute"; the app retries once.
- Offline: no links issued; offline reading uses the local cache (STORY-079).
- Older user / Doctor: Doctor Mode opens documents through the same function.

## Out of scope
- Doctor share links (REQ-103, v1.1). Choice of R2 or B2 (STORY-099).
