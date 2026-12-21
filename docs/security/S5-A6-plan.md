# S5-A6 plan-stage security requirements: add a report on the web

Owner: security-engineer · 21 Dec 2026 · Plan row: `docs/stories/SLICE5_6_PLAN.md` S5-A6 (STORY-001 AC2, 4-7; STORY-006 AC5, 6, 9, 10; STORY-007 AC6;
STORY-015 AC6; STORY-057 AC5; STORY-096 AC3). Builds on ADR-004, the ADR-003 slice 4 addendum (M3), ADR-010 D1 and D2 (accepted), OD-005, OD-013,
TL-6, TL-7, and the slice 5-6 plan review (P-M3, P-M6, P-M7, P-L1).

Every item is a MUST the qa-lead can test; together they block the merge. I read the current code on `main` at `48ce55d`:
`functions/create-upload/index.ts`, `functions/complete-upload/index.ts`, `functions/_shared/storage.ts` and
`migrations/20261220185000_slice4_documents.sql`.

## 0. Facts relied on
| Fact | Source | Status |
| --- | --- | --- |
| `create-upload` takes a strict body `{profile_id, size, sha256, source_sha256, mime}`, inserts the `uploading` row with the caller's JWT, and presigns a PUT that signs the exact `content-length` and `content-type` | `functions/create-upload/index.ts` on `main` | read 21 Dec 2026 |
| `maxUploadBytes` = the smaller of `MAX_UPLOAD_BYTES` (unset means none) and `hashLimitBytes` (`COMPLETE_HASH_MAX_BYTES`, never above 64 MiB) | `functions/_shared/storage.ts` lines 21-52 | read |
| `complete-upload` checks existence, size, type, magic bytes and SHA-256 of the stored object before `ready`, and holds the whole object in memory to hash it | `functions/complete-upload/index.ts` | read |
| The duplicate check in `create-upload` is a PostgREST **GET** whose URL holds both hashes: `documents?...&or=(sha256.eq.<hash>,source_sha256.eq.<hash>)` | `functions/create-upload/index.ts` | read; it matters for R6 |
| `documents.labels` today: `text[]`, at most 20 entries and 500 characters in all; `is_handwritten boolean` exists as its own column | slice 4 documents migration | read |
| Migration slot: S5-B3 took `20261222020000`, inside the range the plan gave S5-A6 (`20261222020000`-`20261222029999`) | `docs/stories/SLICE5_6_PLAN.md`, team lead | as briefed |
| Supabase Edge Function memory and wall-time limits on the free plan | supabase.com, not reachable from this session | **UNVERIFIED**: R3.4 needs the backend-engineer to check it, with URL and date |

## R1. The migration (MUST; TL-6)
1. **Number:** `20261222020100` or later in the S5-A6 range, and above `main`'s newest migration when it merges (`ci/migration-guard`, TL-8).
   Forward-only.
2. **Labels are the system list only.** Replace the free-text rule with
   `check (labels <@ array['not_optimised','handwritten']::text[] and cardinality(labels) = cardinality(array(select distinct unnest(labels))))`,
   which allows no other word and no repeat. "Source deleted" and "Unverified values" are derived and are never stored (TL-6 A).
3. **One truth for "handwritten".** `labels` would then hold `handwritten` beside the existing `is_handwritten` column, so the two can disagree.
   Either add `check (('handwritten' = any(labels)) = is_handwritten)`, or keep only one of the two (the team lead's call; see "Decision needed").
4. **Existing rows:** before adding the constraint, the migration counts rows that would break it. If there are any, it raises a fixed word
   (`labels_not_system`) and stops. It never deletes or rewrites labels silently (hosted data may exist by the time it runs).
5. **Clients still cannot UPDATE `labels`.** It is set at insert only. A later edit path is S5-A10's, with its own guard and log entry (P-M2).
6. **pgTAP:**
   - a free word, a repeat, a mixed-case `Not_optimised` and 21 entries are each refused with 23514, and the error carries the constraint name only;
   - the two system words are accepted;
   - `handwritten` disagreeing with `is_handwritten` is refused, if R1.3's check is chosen;
   - the migration refuses to apply over a seeded row with a free label.

## R2. The new `create-upload` fields (MUST)
Body: exactly the old keys plus `doc_type`, `doc_date`, `lab_or_hospital`, `doctor`, `page_count`, `removed_page_count`, `labels` and
`is_handwritten`. Every key is optional except the old ones. `strictBody` refuses any other key.
1. **Validated in the function before any database call.** The CHECK constraints are only the backstop, so a normal refusal never reaches
   Postgres.

   | Field | Rule |
   | --- | --- |
   | `doc_type` | one of the nine values of the `documents.doc_type` check |
   | `doc_date` | `YYYY-MM-DD`, a real calendar date, from 1900-01-01 to today + 1 day (server clock, for time zones) |
   | `lab_or_hospital`, `doctor` | strings, NFC-normalised and trimmed, 1 to 200 characters. Refuse C0 and C1 controls and the bidirectional controls U+202A-U+202E and U+2066-U+2069, so a name cannot be shown reversed to the family. Empty means absent |
   | `page_count` | integer, 1 to 1000, and at most the engine limit (`DEFAULT_LIMITS.maxPages`, 200 now) |
   | `removed_page_count` | integer, 0 to 1000, and `page_count + removed_page_count` at most the source's page count limit |
   | `labels` | an array of distinct words from the system list (R1.2) |
   | `is_handwritten` | boolean |
2. **No value in any error.** A refusal is `400 {error: <fixed code>}`. The code may name the field (`invalid_doc_date`, `invalid_lab`,
   `invalid_labels`, ...) but never carries its value. Add the codes to `_shared/errors.ts` `OWN_CODES` only if they are raised in SQL;
   function-side codes go in the function's own fixed list. Nothing is logged except, at most, a registered event with that code.
3. **Inserted with the caller's JWT, never the service role** (the ADR-003 slice 4 addendum "Failing row contains" rule). The trigger still
   stamps `uploaded_by`.
4. **Tests** (int, `STORY-001`/`STORY-057` names):
   - each rule's boundary on both sides;
   - an unknown key gives 400;
   - for each field, a value carrying a canary string (`CANARY-<field>`) is refused, and **neither the response body nor the captured function
     log** contains the canary;
   - a viewer gets 403, and a profile of another family gets 404 (the existing behaviour, re-asserted with the new body).

## R3. The size cap (MUST; TL-7)
1. **The value:** chosen by the team lead from sizes measured on the local `private-fixtures/` (sizes only, nothing else leaves the machine) and
   recorded with its evidence. It is set as `MAX_UPLOAD_BYTES`, and the function caps it at `hashLimitBytes` (64 MiB at most) anyway.
2. **Enforced in four places:**
   - the web client, from `File.size`, **before** reading the file (no `arrayBuffer()` over the cap; the S5-A3 finding L-66-4);
   - the strip (`maxInputBytes`);
   - `create-upload` (`size > maxUploadBytes` gives `400 too_large`);
   - the presigned PUT, which signs the exact `content-length`, with `complete-upload` re-checking that the stored size equals `size_bytes`.
3. **Consistency:** the cap must be at most the smallest of the engine's `maxInputBytes` (64 MiB), `hashLimitBytes` and what the Edge Function
   can hold in memory while hashing.
4. Supabase's Edge Function memory limit on the free plan is **UNVERIFIED** here. The backend-engineer reads it from Supabase's docs (URL and
   date in the PR). If it is below 2 x 64 MiB, lower `COMPLETE_HASH_MAX_BYTES`.
5. **Tests:**
   - unit: a `File` with `size = cap + 1` is refused without its bytes being read (a spy on `arrayBuffer`);
   - int: `size = cap + 1` gives `400 too_large`;
   - a PUT whose body is longer than the signed length is refused by MinIO, so the object is never stored.

## R4. The write order (MUST; ADR-003 slice 4 addendum M3, ADR-004 decision 2)
1. **Order:**
   - (1) the strip and verify on the device (ADR-010 D1); nothing is stored if they refuse (STORY-006 AC9);
   - (2) `create-upload`, which inserts the `documents` row as `uploading`;
   - (3) insert `document_pages` and `lab_values` with the caller's JWT, which the policies allow only while the row is `uploading`
     (`app.is_open_upload`);
   - (4) PUT the stripped file to the presigned URL;
   - (5) `complete-upload`, which checks the object and sets `ready`.
   The client never sets `status` (it has no grant).
2. **Values are `pending` only.** With O1's null thresholds nothing is auto-accepted. The client sends `verification_status = 'pending'` and
   `origin = 'parser'` for every value until O1's floors ship. Test: no request body in the upload e2e contains `auto_accepted`. Plan review
   P-M1 (a server-side switch, default off) is S5-A10's; until it lands, this client rule is the only guard.
3. **After `ready`, no insert into `document_pages` or `lab_values` for that document succeeds** (pgTAP and int, re-asserted for the new flow).
4. **Failure mid-way:** a failure between (2) and (5) leaves an `uploading` row that never becomes `ready`. It is invisible to file links
   (`sign-download` and `sign-export` refuse anything not `ready`), and the nightly `expire-uploads` removes it with its pages and values. Test: a
   flow interrupted after (3) leaves nothing visible as a report, and after the expiry job, no row, page or value.
5. **The bytes that are hashed, PUT and recorded are the strip's output** (`sha256` of the stored copy). `source_sha256` is the hash of the file
   as picked. Test: `complete-upload` accepts the stripped bytes and refuses the original (hash mismatch, 409).

## R5. Page text (MUST; OD-005)
1. `document_pages.text` holds the text of **kept** pages only, from the strip's verified output (the text `inspect` read from the output, not
   the source). Text of a removed page is never sent. `page_no` runs 1 to `page_count`, in kept order. `text_source = 'text_layer'` (OCR is
   S6-A1).
2. It is sent in POST bodies only (PostgREST insert), never in a URL, and never logged. Each page is at most 200,000 characters (the existing
   check); over that, the upload is refused with a fixed code. It is not cut silently.
3. **Tests:**
   - a three-page fixture with a canary on page 2, which is removed, gives two `document_pages` rows, and the canary is in no row and in no request
     body (Playwright request capture);
   - the page numbers match the stored file's pages;
   - the log capture finds none of the fixture's text.

## R6. Hashes travel in bodies, not URLs (MUST; plan review P-M7)
`create-upload`'s duplicate query puts both hashes in a PostgREST GET URL (section 0). S5-A6 edits this function, so it moves the query to an RPC
called with POST: `public.find_duplicates(p_profile uuid, p_hashes text[])`, SECURITY INVOKER, `search_path = ''`, returning a boolean or ids
only. It goes in R1's migration, or in S5-A9's if S5-A9 lands first; one function serves both. Test: the int test records the function's
outgoing request URLs (or reads the PostgREST log in the local stack) and finds no 64-hex string in any URL.

## R7. Blob URLs and browser storage (MUST; ADR-006 item 8, plan review P-L1)
1. Every `URL.createObjectURL` in the upload flow (page previews, `PageImage`) is revoked when its screen unmounts, when the flow ends, when it
   is cancelled and on every error path.
2. File bytes, page text, values and thumbnails are never put in `localStorage`, `sessionStorage`, IndexedDB or Cache Storage. Any fetch of a
   stored file uses `cache: 'no-store'`.
3. **Tests:**
   - e2e with spies on `URL.createObjectURL` and `URL.revokeObjectURL`: after a completed, a cancelled and a refused upload, the number created
     equals the number revoked;
   - Playwright reads the four storages after the flow and finds no fixture text or file bytes.

## R8. The rest of the surface (MUST)
1. **CSP and CORS:** the PUT goes straight to the storage origin. `connect-src` already lists the exact storage origins from
   `VITE_STORAGE_ORIGINS` (#49). The owner adds **PUT**, with the `content-type` request header, to each bucket's CORS rule (OWNER_SETUP, owner
   step; no agent touches accounts). The production origin only. Test: e2e against the headers server with MinIO shows no CSP violation during an
   upload.
2. **Images (P-M6):** if S5-A6 accepts JPEG, PNG or WebP, it strips EXIF, XMP and GPS losslessly before hashing the stored copy. If image
   intake waits for S6-A1, the web refuses images with a fixed code. Test: a JPEG fixture with a GPS tag comes back from storage without it.
3. **Viewer:** no upload control is drawn for a viewer, and the server refuses one anyway (R2.4).
4. **The upload screens show no file name** in any log or error. A refusal shows a fixed message per reason code (the S5-A3 `RefusalText`).

## Decision needed (team lead)
R1.3: `labels` holding `handwritten` duplicates `is_handwritten`. Options:
- A) keep both, tied by a CHECK;
- B) drop `handwritten` from the system list and derive the label from `is_handwritten`;
- C) drop `is_handwritten` and use the label.

Recommendation: **B**. One column stays the truth and TL-6's list becomes `not_optimised` only, which leaves the smallest surface. A or C are
acceptable if a test pins the choice.
