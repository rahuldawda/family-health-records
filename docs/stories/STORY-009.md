# STORY-009: Flag the same file before saving

- Requirements: REQ-006 (same file)
- Platforms: Android app, web app
- Role: caregiver who receives the same PDF on WhatsApp and by email
- Goal: told before saving that this exact file is already stored
- Reason: duplicates double the values on trend charts and waste storage

## Acceptance criteria
"Done when" (PRD): **Same file ... flagged before saving.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given two byte-identical files, When their duplicate key is computed, Then both give the same sha256; files differing by one byte give different keys | `packages/core/test/STORY-009.file-hash.test.ts` |
| AC-2 | contract | Given a document with sha256 X exists in the group, When the client asks the duplicate check with X, Then it is told a match exists, with the matching document id and profile; with an unknown hash, no match | `backend/supabase/functions/tests/STORY-009.duplicate-check.int.test.ts` (the integration runner picks up only the `.int.test.ts` suffix) |
| AC-3 | UI-mobile | Given a fixture PDF already saved for Fixture Parent, When the same file is uploaded again, Then before saving the user sees "This file is already saved for Fixture Parent (date)" with "Skip" and "Save anyway"; "Skip" creates no document | `e2e/mobile/STORY-009-duplicate-file.yaml` |
| AC-4 | UI-web | Same as AC-3 on the web | `e2e/web/STORY-009-duplicate-file.spec.ts` |
| AC-5 | unit | Given a bulk import containing the same file twice, When imported, Then the second is flagged and, with the batch rule "skip duplicates" chosen once, it is skipped and counted as skipped | `packages/core/test/STORY-009.batch-duplicates.test.ts` |
| AC-6 | integration | Given the hash is computed, When compared, Then it is computed on the file as it will be stored and also on the original as picked, so a re-shared original of an already-optimised document is still caught | `apps/mobile/test/STORY-009.hash-original-and-optimised.test.ts` |

## Edge cases
- Empty: first upload - no flag.
- Error: duplicate check unreachable - the user is told the check could not run and may save anyway.
- Offline: check cannot run - upload does not start (STORY-001 offline rule).
- Permissions: the match is reported even if it is on a profile the user cannot upload to (every member sees every profile); viewers never reach upload.
- Document in trash: a match in trash is reported as "in the trash" (restore is REQ-031).
- Older user in Calm Mode: message in plain words; "Skip" is the default large button.
- Doctor: not applicable.

## Open points
- AC-6 uses the original file's hash `source_sha256` (ADR-003) as well as `sha256` of the stored copy.
- "Flagged" is read as: warn and let the user choose Skip or Save anyway. See Q7.

## Out of scope
Same-content detection with different bytes (STORY-010); merging duplicates.
