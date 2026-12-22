# S5-A9 plan-stage security requirements: duplicates before saving

Owner: security-engineer · 22 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-A9 (STORY-009 AC1-4, 6; STORY-010 AC1, 2, 5) and TL-5
(decided B: a group-wide read by `sha256` and `source_sha256` before `create-upload`, so "Skip" leaves no row; `create-upload`'s per-profile
`duplicate` flag stays as a backstop). Read with `docs/security/S5-A6-plan.md` R6 (hashes travel in bodies), the slice 5-6 plan review P-M7 and row
S5-A9, and the code on `feat/s5-a8-suggestions` at `b958401`.

Every MUST is testable and blocks the merge. Risk: Medium. File hashes are health data (TL-5): a hash is a fingerprint of one report, and anyone
holding a copy of the file can use it to confirm that the family stores that report and for whom.

**Decision needed (team lead): a migration slot.** The read needs one new SQL function (section 3). The plan row says "Migration: none", and the
plan's ranges have no free slot between S5-A6 (`20261222020000`+) and S5-A10 (`20261222050000`+). See section 3.3 for the options and my
recommendation.

## 1. Assets and trust boundaries
| Asset | Class | Where it may exist |
| --- | --- | --- |
| `sha256` (stored copy) and `source_sha256` (file as picked) | health data (TL-5) | job memory; the POST body of the duplicate RPC and of `create-upload`; `documents` |
| The answer: document id, profile id, report date, saved date, "in the trash" | health data (it says who has which report) | job memory until "Skip" or "Save anyway", then dropped |
| STORY-010 comparison input (date, lab, the set of marker and value pairs) and any key derived from it | health data | memory of `extraction/duplicates.ts` only |

Boundaries: the upload job (`packages/core/src/extraction/upload-job.ts`) and PostgREST (the RPC call); the device and the logger, crash reports,
browser storage, the URL and the test runner's output; the database and other families (RLS).

## 2. What the read may and may not reveal
The read is `SECURITY INVOKER`, so it answers exactly what the caller's `SELECT` on `documents` already answers (`documents_select_visible`:
`profile_id in (select id from profiles)`, and the profiles policy `profiles_select_my_group` with `app.managed_profile_visible`). It adds no
visibility. The matrix (PRD, "View every profile in the group": every role) means a match is reported even on a profile the caller cannot upload
for (STORY-009 edge "Permissions").

| Caller | Learns "this file is already saved for P" for | Never learns it for |
| --- | --- | --- |
| Owner | every profile the owner can read: profiles with live consent, and every managed person (a child waiting for approval, a managed adult whose consent is withdrawn), because the owner always sees those | a profile with a login whose own consent is withdrawn (nobody can read it); any other family |
| Caregiver | profiles with live consent, plus the managed people this caregiver created (`managed_by`), also while waiting or withdrawn | another creator's waiting child or withdrawn managed adult; any other family |
| Member | profiles with live consent (plus any managed person they created while they were a caregiver). Uploads only for the own profile, but the match is group-wide | as for a caregiver |
| Viewer | nothing in the app: viewers never reach upload (no control drawn, `create-upload` refuses). Called by hand, the RPC answers what the viewer's own `SELECT ... sha256` already answers, so nothing new | as for a member |
| Anyone outside the family, `anon` | nothing: no execute grant for `anon`; RLS gives another family's identical file no row | everything |

What the answer may contain: `document_id`, `profile_id`, `doc_date`, `saved_on` (`created_at::date`, for a report with no date) and `in_trash`.
What it must not contain: either hash (no echo), the lab, the doctor, the type, the uploader, the object key, the provider, the page text or values.
The UI names the person from the profiles list the app already holds (an RLS read). If the profile id is not in that list (a race with a consent
change), the warning says "already saved in your family" without a name.

Residual risk (accepted, owner decision that every member sees every profile): a family member who holds a copy of a file can confirm that the
family stores it, and for whom. They can already see the same by opening that person's timeline.

## 3. Does existing RLS allow exactly this read?
### 3.1 RLS: yes, no policy change
`documents_select_visible` already allows a group-wide read of `id, profile_id, doc_date, created_at, deleted_at, status, sha256, source_sha256`
for exactly the rows in section 2, trashed rows included (STORY-009 edge "in the trash"). No policy is added or changed.

### 3.2 The shape of the read: a new function is needed
A PostgREST table read filtered by hash (`GET /documents?or=(sha256.in.(...),source_sha256.in.(...))`) puts both hashes in the URL. S5-A6 R6 and
plan review P-M7 forbid that: whether Supabase's API logs keep the query string is still **UNVERIFIED** (P-M7), so we assume they do.
PostgREST has no POST read of a table, and the existing `public.find_duplicates(p_profile, p_hashes)` is per profile, answers a boolean, skips
trashed rows and cannot give the document id, profile and date that STORY-009 AC2 and AC3 need. So S5-A9 adds one function, in the shape P-M7 set:

1. `public.find_duplicate_documents(p_hashes text[]) returns jsonb`, `language sql stable security invoker set search_path = ''`. A distinct name,
   not an overload of `find_duplicates` (PostgREST picks an overload by argument names, which is easy to get wrong).
2. It answers `{"matches": [{document_id, profile_id, doc_date, saved_on, in_trash}, ...]}`: an object, because the app's `post()` helper
   - TL update (22 Dec 2026, qa-lead on the team lead's instruction): the answer also carries `deleted_at` (null for a live row, the Trash date for a row in Trash), so the keys are `document_id, profile_id, doc_date, saved_on, in_trash, deleted_at`. Under RLS this reveals nothing the caller's own `SELECT` does not. SEC-A9-04 reads this set.
   (`packages/core/src/family-api.ts`) reads object bodies only. At most 10 matches, the ones not in the trash first, newest first.
3. Only `status = 'ready'` rows match. An `uploading` row is not "already saved" (its file may never have arrived; `expire-uploads` removes it).
4. Input: entries that are not `^[0-9a-f]{64}$` are dropped (as in `find_duplicates`, no cast that could put the value in an error). A null or
   empty array answers `{"matches": []}`. More than 2 entries raises `P0001 bad_request` with no value in the message. S6-A4 (batch import) widens
   this in its own range if it needs to.
5. `revoke all ... from public, anon; grant execute ... to authenticated`. No SECURITY DEFINER, no rate-limit counter (it is a read the caller can
   already make; the counter tables are service-role only).
6. Called with POST through the app's `post('rest/v1/rpc/find_duplicate_documents', ...)`. If supabase-js is ever used instead, `rpc()` must not
   get `{ get: true }` or `{ head: true }`: in the installed `@supabase/postgrest-js` 2.120.1 (`dist/index.cjs`, `rpc()`, read 22 Dec 2026)
   those options move the arguments into the query string; the default is POST with a JSON body.
7. `create-upload` is unchanged: it still runs `find_duplicates` per profile and answers `duplicate`. After "Save anyway" the app ignores that flag.
8. **Never add a unique constraint or unique index on `sha256` or `source_sha256`** (alone or with `group_id`). "Save anyway" needs duplicates, and
   a `23505` on a group-wide key would reveal a match on a profile the caller cannot see.

**Index: none needed.** The RLS predicate limits the read to the caller's visible profiles (about 15), and the existing
`documents_profile_sha256_idx (profile_id, sha256)` and `documents_profile_source_sha256_idx (profile_id, source_sha256)` serve each of them. At
family scale even a sequential scan is cheap. The backend-engineer pastes `EXPLAIN` from the local stack in the PR as evidence (not a gate).

### 3.3 The slot (decision needed)
- TL update (22 Dec 2026): decided. The migration slot is `20261222060000`, and the RPC is `find_duplicate_documents(p_hashes text[])`, SECURITY INVOKER, POST only.
- **A) Recommended:** a new range for S5-A9 below S5-A10, for example `20261222049000`-`20261222049999`, agreed with S5-B6's owner (same step,
  `20261222040000`+). If the two merge in the other order, TL-8's rename rule applies.
- **B) No migration:** the app reads `documents?select=id,profile_id,doc_date,created_at,deleted_at,status,sha256,source_sha256&status=eq.ready`
  (ids only in the URL), in pages of at most 1000 rows (`backend/supabase/config.toml` `max_rows = 1000`), and compares on the device in
  `extraction/duplicates.ts`. It meets R6, but every upload pulls every visible hash to the device, which widens what a logging or caching bug
  could leak and grows with the library. Acceptable only if A is refused; then sections 4 and 5 apply to the full list as well.

## 4. MUST rules: logging, errors, storage
1. **The hashes travel only in POST bodies:** to `rpc/find_duplicate_documents` and to `create-upload`. Never in a URL, a query string, a route
   parameter, `history.state`, `document.title`, a deep or share link, or a query-cache key.
2. **Nothing about a duplicate is logged.** Not the hashes, the answer (ids, dates, "in the trash"), the STORY-010 comparison input or any key
   made from it, at any level or channel (`log`, `console.*`, thrown `Error` messages, crash reports, error boundaries, i18n missing-key
   fallbacks, Android logcat from `fhr-pdf` or JS). Registered codes from `packages/core/src/log-codes.json` and counts only (`fhr/log-registry`);
   any new code (for example `duplicates.check_failed`) needs security's review of the registry change.
3. **Errors carry no content.** A failed RPC (network, 4xx, 5xx, a body that does not parse) becomes the fixed state "could not check" with "Save
   anyway" (STORY-009 edge "Error"). PostgREST `message`, `details` and `hint` are never shown, logged or kept. Offline: the upload does not start
   (STORY-001). The SQL function raises fixed codes only and never formats a value into a message.
4. **Nothing is stored.** The hashes and the answer live in the upload job's memory and are dropped at "Skip", "Save anyway", cancel and every
   error path. Not in `localStorage`, `sessionStorage`, IndexedDB, Cache Storage or the offline cache. If S6-A4 persists the job, they go into the
   encrypted, wiped store only.
5. **STORY-010 stays on the device.** `extraction/duplicates.ts` is pure (core rules: no `fetch`, timers, storage or logger imports). Any key it
   builds from date, lab and values is low-entropy, so it can be guessed: it is never sent, stored or added as a column. When the content check
   is wired to saved data (STORY-010 AC4, S6-A1), the saved documents and values are read by `profile_id` only (ids in the URL), never filtered by
   date, lab or value in a URL.
6. **"Skip" leaves nothing:** no `create-upload` call, no PUT, no `documents` row, no activity entry.
7. **The warning text** interpolates only the person's display name from the app's own list and the date. Never a hash, a file name or a
   document id. On Android UP-7 is already in `SECURE_SCREENS`, and the warning is drawn on it.
8. **Tests use synthetic fixtures only** (`fixtures/reports`). No STORY-009 or STORY-010 test reads `private-fixtures/`; a failure message
   (`expected <hash>`) of a real file would print a health-data fingerprint to CI logs.

## 5. Tests the qa-lead writes (ids for the acceptance plan)
| Id | Level and file | What it proves |
| --- | --- | --- |
| SEC-A9-01 | pgTAP `backend/supabase/tests/STORY-009_duplicate_check.test.sql` | STORY-009 AC2: owner, caregiver, member and viewer each get `document_id` and `profile_id` for a match by `sha256` and, separately, by `source_sha256`; an unknown hash gives `{"matches": []}` |
| SEC-A9-02 | same file | the same hash seeded in a second family gives no match to any caller in the first family |
| SEC-A9-03 | same file | hidden profiles: a caregiver's child waiting for approval and a withdrawn managed adult match for their creator and the owner only; another caregiver, a member and a viewer get none. A login profile with withdrawn consent matches for nobody |
| SEC-A9-04 | same file | the answer's keys are exactly `document_id, profile_id, doc_date, saved_on, in_trash, deleted_at` (TL update 22 Dec 2026); no hash appears anywhere in the returned JSON |
| SEC-A9-05 | same file | a trashed document matches with `in_trash = true`; an `uploading` row does not match; at most 10 matches, not-in-trash first |
| SEC-A9-06 | same file | catalog: `prosecdef = false`, `proconfig` holds `search_path=""`, `anon` has no execute, `authenticated` has; three entries raise `bad_request` and the message holds no hash; a non-hex entry is ignored |
| SEC-A9-07 | same file | catalog: no unique constraint or unique index on `documents` covers `sha256` or `source_sha256` |
| SEC-A9-08 | contract `backend/supabase/functions/tests/STORY-009.duplicate-check.test.ts` | STORY-009 AC2 over HTTP as the fixture users; every recorded request URL is free of any 64-hex string (R6) |
| SEC-A9-09 | unit `packages/core/test/STORY-009.duplicate-flow.test.ts` | with stubbed ports: the check runs after hashing and before `createUpload`, with both hashes; "Skip" never calls `createUpload` or the PUT; a failed check gives "could not check" and its error text is not passed on; offline does not start; captured log output holds no hash |
| SEC-A9-10 | unit `packages/core/test/STORY-010.content-duplicate.test.ts` | STORY-010 AC1, 2, 5 with `fetch`, `WebSocket`, `localStorage` and `indexedDB` stubbed to throw: nothing is called; the return value holds no derived key |
| SEC-A9-11 | golden, extend `packages/core/test/golden/STORY-096.log-capture.test.ts` | run the duplicate step over every fixture with all channels captured: no fixture's `sha256` or `source_sha256`, date or lab string appears |
| SEC-A9-12 | e2e web `e2e/web/STORY-009-duplicate-file.spec.ts` | STORY-009 AC4 as a member uploading for the own profile a file saved for Fixture Parent: the warning names Fixture Parent; Playwright records every request: no 64-hex in any URL, hashes only in the bodies of the RPC and `create-upload`; after "Skip" no `create-upload` request, no PUT, no new row (service-role count), no activity entry; the four storages, `location.href`, `history.state`, `document.title` and the console hold no hash |
| SEC-A9-13 | e2e mobile `e2e/mobile/STORY-009-duplicate-file.yaml` | STORY-009 AC3: the same on Android; "Skip" leaves no row; the FLAG_SECURE window check (S5-0b, P-L3) with the warning shown. If the harness can capture logcat, grep it for the fixture's hashes; if it cannot, the PR says so |
| SEC-A9-14 | unit `apps/mobile/test/STORY-009.hash-original-and-optimised.test.ts` | STORY-009 AC6: both hashes go to the RPC; a re-shared original of an optimised document matches through `source_sha256` |

## 6. What I check at review
- The migration: the function body against section 3.2, the grants, and that no policy, unique index or definer function is added.
- Every call site of the RPC in `upload/**` (both apps) and `upload-job.ts`: POST only, no hash in a URL, a key or storage.
- Every `log(...)`, `throw` and error handler on the duplicate path, and the log-code registry diff.
- `extraction/duplicates.ts` imports (pure) and its return types.
- The e2e request and storage capture, and that it fails when I plant a fixture hash in a URL or a log line.
