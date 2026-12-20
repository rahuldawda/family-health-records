# Security review: slice 4 S4-7 (STORY-063 signed links, STORY-099 R2 then B2 routing, STORY-070 AC2 view log)

Reviewer: security-engineer · 20 Dec 2026. I am the blocking reviewer for storage and signed links.

Reviewed branch `origin/feat/s4-7-storage-links-be` at `7e5b229`, diffed against `origin/feat/s4-3-documents-schema` (`3b54709`). The branch also contains the qa-lead's tests
(`feat/s4-7-storage-links`) and the fixed S4-3 (`0337446`). Files reviewed:
- `functions/_shared/s3.ts` and `functions/_shared/storage.ts`;
- the functions `create-upload`, `complete-upload`, `sign-download`, `expire-uploads` and `ops-usage`;
- the migration `20261220210000_slice4_storage.sql`, which is being renamed to `20261221030000`;
- `packages/core/src/storage-config.ts` and `docs/adr/ADR-004-addendum-slice4-storage.md`.

## Verdict

**APPROVED after the re-check of `f4024ad` (section at the end).** H1, M1, M2, L1 to L5, I3, I5, I6 and I8 are fixed; L6 is an accepted residual risk.

First review, against `7e5b229`: **CHANGES REQUESTED.**
- **H1 (High)** blocks: the upload link signs only `host`. ADR-004 decision 2.5 and THREAT_MODEL O5 both require the content type and length to be signed.
- **M1 and M2** should be fixed in this PR.
- **L1 to L6** are Low and can follow.

All the fixes I ask for leave the protected acceptance tests passing unchanged. I checked each one against the test lines named below.

## How it was checked

- **Database.** All 12 migrations were applied to a throwaway `supabase/postgres:17.12.0.009` container (`sec-s47-pg`, 512 MB, bound to 127.0.0.1). The probes used my own
  synthetic seed, with the same ids as the shared fixture. `auth.uid()` was changed to read `request.jwt.claims`, as the CLI stack does.
- **Object storage.** A throwaway MinIO container (`bitnamilegacy/minio:2025.7.23`, `sec-s47-minio`, 384 MB, bound to 127.0.0.1) was used. `minio/minio` could not be pulled
  from Docker Hub here. The branch's own `presign()` from `_shared/s3.ts` was imported unchanged by a scratch script.
- Both containers were removed afterwards.
- **Not run:** the Supabase functions server, and the five protected `.int` files (CI's MinIO job covers them). Nothing was checked against hosted R2 or B2.

## The points asked about

| Point | Result |
| --- | --- |
| SigV4 correctness | **Correct.** It matches AWS's published example (the branch's own unit test). Against MinIO, path-style PUT, HEAD, GET and DELETE all worked. A link changed after signing was refused (403): another `response-content-disposition`, or another `Host`. |
| No secret in URLs or logs | **Holds.** The secret key is used only inside the HMAC, and the URL does not contain it (probed). The URL does carry the access key id and, on R2, the account id in the host; neither is a secret (THREAT_MODEL 6.3). The functions log only the fixed text `view_log_failed`. |
| Expiry | **Holds.** `settings()` limits the life to 1 to 300 s, `presign()` limits it to 1 to 604800 s, and `expire-uploads` uses 60 s. MinIO refused a GET 1 s after a 1 s link expired. |
| Only `host` signed on uploads | **Not acceptable. This is H1.** `complete-upload` checks the object at one moment, but the PUT link stays usable until it expires. |
| Path-style addressing | Fine. Both providers document path-style S3 access. I did not re-check either provider's page today. |
| `R2_S3_ENDPOINT` override | Only someone who can set function secrets can set it, and that person already holds the R2 key. So it cannot be abused from outside. The risk is misconfiguration: `http://` is accepted for every endpoint (L4). |
| Caller JWT vs service role | **Holds.** Reads of `profiles` and `documents`, the insert and `can_i_write_document` all run with the caller's token. The service role is used only for the measure, `mark_upload_ready`, `log_document_view` and the jobs. |
| Role matrix | Insert rights come from the S4-3 policy. Probed: `can_i_write_document` answers true for the owner and the caregiver, false for a viewer, false for another family's owner. |
| complete-upload checks | **Partly.** It checks existence, size, type and SHA-256, using the provider recorded on the row, before `ready`. The 64 MiB hash cap is enforced, but only at completion, so a larger file can be uploaded and then never completed (M1). There is no magic-byte check (L3). |
| My earlier Low: only the uploader or the owner may complete | **Not done** (L1). A caregiver may complete a member's upload (probed). |
| sign-download | **Holds.** It signs for the recorded provider only. The file name is generic (`document.<ext>`) and the type is the row's. The URL carries only the random object key: no profile id, document id or hash. Status `uploading` is 404. A trashed document is still signed (I1). |
| One `view` entry per link | **Holds.** The entry has ids only (group, actor, profile, document). Another family's actor, or an unknown one, gets `not_found`. If the write fails, the link is still issued and nothing with an id is logged. |
| Errors carry no row data | **Holds.** Callers get fixed codes. `asUser` keeps only the SQLSTATE or our fixed word. `mark_upload_ready` changes only `status`, so no check constraint can fire. |
| Migration: definer functions, grants, `search_path` | **Holds.** All six functions are `SECURITY DEFINER` with `search_path=""`. Only `can_i_write_document` is granted to `authenticated`, and it is scoped to the family. Probed: the other five give 42501 to `authenticated`, and `anon` has nothing. |
| `storage_bytes_in_use` counts `uploading` rows | The rule is right, but the counted sizes are what the client claims, with no upper bound (M1). The ADR's "two parallel uploads cannot both fit" holds only when the requests run one after the other (I3). |
| `delete_expired_uploads` | **Holds.** Probed: it removed the row, its page, its value and its `upload` entry, and left a `ready` row that was passed in the same call. It can race with `complete-upload` (L2). |
| expire-uploads and ops-usage | **Hold.** Both check `x-job-secret` (constant time) before anything else. `expire-uploads` deletes the object first, keeps the row when the delete fails, and treats 404 as gone. |
| Routing fails closed | **Holds.** With no `R2_ROUTING_THRESHOLD_BYTES` the answer is 503. So is an unreadable measure, and so is a measure above 2^53 (which M1 makes cheap to cause). Without the threshold, complete and download also give 503 (I4). |
| Duplicate flag | It is no oracle: it is returned only after the caller's insert succeeded, and it covers rows the caller can read anyway. It also counts the caller's own failed attempts (`uploading`) and the trash (I2). |

## Findings

### H1 (High): the upload link binds neither size nor type, and can be reused after the check

**Where:**
- `functions/_shared/storage.ts:133-139`: `link()` takes no headers.
- `functions/create-upload/index.ts:46`: the PUT link is signed with `host` only.
- ADR addendum line 11 says this is on purpose.

**What I saw on MinIO with a host-only link** (probes 1-4):
1. I PUT a 32-byte PDF, and HEAD showed the values `complete-upload` accepts.
2. I PUT again **with the same link**: 5 MiB as `text/html`, status 200.
3. HEAD then showed 5242880 bytes, `text/html`.

**Impact, for anyone holding a writer's session** (THREAT_MODEL T4, a stolen phone or a buggy client):
- **Storage beyond the free tier.** `create-upload` declares 1 byte and the PUT stores up to the provider's single-PUT maximum.
  - `storage_bytes_in_use` counts the declared size, so routing keeps choosing R2 past the threshold. That breaks STORY-099's "nothing is written past a free limit silently" and the $0 budget.
  - At 50 uploads an hour, objects that are never completed pile up faster than `expire-uploads` removes them (200 a night).
- **`ready` stops meaning "checked".** A second PUT within the link's life can replace the checked object with any size and type. That defeats the size and hash checks and the 64 MiB cap, and no log entry is written.
- **It contradicts accepted decisions.** ADR-004 decision 2.5 says "a presigned PUT valid for 300 seconds, with content type and length signed in". THREAT_MODEL O5 lists that as the mitigation. The addendum changes an accepted ADR without saying so.

**Fix:**
- Give `link()` an optional `headers` argument and pass it to `presign()`.
- In `create-upload`, sign the exact length and type:
  ```ts
  url = await link(provider, 'PUT', row.object_key, cfg.ttl, undefined, { 'content-length': String(size), 'content-type': mime });
  ```
- Return the headers the client must send, `{ "content-type": mime }`, in the response. Browsers and OkHttp set `Content-Length` from the body themselves.
- Correct the addendum's "Only `host` is signed" sentence.

**Checked on MinIO** (probes 5-7):
- a 5 MiB body on a 32-byte link: 403;
- the right length but `text/html`: 403;
- the right body and type: 200.

**Protected tests still pass:**
- The round trip (`STORY-063.signed-urls.int.test.ts:131`) sends `content-type: application/pdf` with the declared bytes, so it passes.
- The PUTs at lines 148, 159 and 184 send no type. They then get 403, and their assertions still hold:
  - 148 expects a refusal;
  - 159 expects 409, because the object is missing;
  - 184 asserts nothing about the completion.

**Owner setup:** the bucket CORS rule must allow the `content-type` request header for PUT.

**Not verified today:** whether R2 and B2 enforce signed `content-length` and `content-type` on presigned PUTs as MinIO does. Both document SigV4 signed headers. The first hosted upload is the check, and `complete-upload`'s HEAD stays as the backstop.

### M1 (Medium): one request can block every upload for a day, and nothing caps the size

**Where:**
- `create-upload/index.ts:17,21`: with `MAX_UPLOAD_BYTES` unset, any safe integer is accepted.
- S4-3 `documents.size_bytes check (size_bytes > 0)`: no upper bound, and the REST API accepts a direct insert.
- `slice4_storage.sql:17`.

**Probed:**
- A member's direct insert with `size_bytes = 2^53+1` was accepted. `storage_bytes_in_use('r2')` then returned 9007199254743000. That number is not a safe integer, so `create-upload` answers 503 for **every** upload, and `ops-usage` answers 500.
- Two direct inserts of 9e18 make the measure itself fail with `22003 bigint out of range`.
- Through `create-upload` alone, one request declaring `size: 2^53-1` has the same effect. The row lasts 24 hours and can be repeated.

**Other effects:**
- A file larger than `COMPLETE_HASH_MAX_BYTES` (64 MiB) is uploaded and stored, but can never be completed.
- ASVS 5.0.0 5.2.1 (L1) requires that only sizes the application can process are accepted.

**Fix:**
- In the migration: `alter table public.documents add constraint documents_size_bytes_max check (size_bytes <= 5368709120)`, the 5 GiB S3 single-PUT limit. R2's and B2's own limits were not re-checked today.
- In `create-upload`: refuse `size > min(MAX_UPLOAD_BYTES ?? Infinity, COMPLETE_HASH_MAX_BYTES)` with 400 `too_large` before inserting. Until S4-Q6 decides, the hash cap is then the effective cap.

**Protected tests still pass:**
- The SQL test's largest row is 5,000,000,000 (`STORY-099_storage_usage.test.sql:39`).
- CI sets the threshold to 5,000,000 (`docs/CI.md:906` on `ci/minio-storage`), so `upload(threshold + 1)` is below 64 MiB.
- The large B2 row in the routing test is seeded through the database, not through `create-upload`.

Residual risk: direct inserts can still raise the measure, by at most 50 × 5 GiB per account per hour, for 24 hours. That moves new files to B2 but stores no bytes.

### M2 (Medium): `sign-download` has no rate limit, and each call writes a log row

**Where:** `sign-download/index.ts:105-129`.

Each call is one invocation, which counts against the 500,000 a month the whole family shares, plus one `activity_log` row. THREAT_MODEL F5 promised a per-account limit for `sign-download` and `create-upload`. This PR adds `sign-download`, so it is the place for that limit. `create-upload` already has one: the 50 documents an hour from S4-3.

**Fix:**
- After the RLS read, call `public.rate_limit_hit(sha256(convert_to('sign_download:' || uid, 'UTF8')), <n>, 3600)` (the S4-3 pattern) through the service role, or through a small definer function. On refusal, answer 429 `rate_limited` and write no `view` entry.
- Proposal: n = 300 an hour, which is far above a person reading reports. The team lead sets the number, and I record it under F5.

### L1 (Low, from my S4-3 review, not done): any writer can complete someone else's upload

**Where:** `slice4_storage.sql:25-35`, `complete-upload/index.ts:73-75`. Probed: a caregiver got `can_i_write_document = true` for a member's upload in progress.

**Fix:** add `public.can_i_complete_upload(p_document_id)`:
```sql
exists (select 1 from public.documents d
         where d.id = p_document_id and app.can_write_profile(d.profile_id)
           and (d.uploaded_by = (select auth.uid()) or (select app.my_role()) = 'owner'))
```
Use it in place of `can_i_write_document`, and keep the 404-then-403 order.

The protected test (lines 155-168) completes only as the uploader, expects 403 for the viewer and 404 for O2, so it still passes.

### L2 (Low): `complete-upload` can race the nightly expiry

**Where:** `slice4_storage.sql:39-53`, `complete-upload/index.ts:94-96`.

`mark_upload_ready` accepts a row older than 24 hours (probed: `true` on a 25-hour-old upload). If `expire-uploads` lists the row and deletes its object while `complete-upload` is still checking, the row becomes `ready` with no file. The function also ignores `false` and answers `ready` even when nothing changed.

**Fix:**
- Add `and created_at > now() - interval '24 hours'` to the update.
- In `complete-upload`, answer 409 `upload_invalid` when `done.data !== true`, unless a re-read shows the row is `ready`.

### L3 (Low): no magic-byte check, although the bytes are already in memory

**Where:** `complete-upload/index.ts:88-89`.

ASVS 5.0.0 5.2.2 (L1) asks that the content matches the declared type. The HEAD type is whatever the client sent.

**Fix:** before `ready`, check the first bytes against `mime_type`:

| Type | First bytes |
| --- | --- |
| PDF | `%PDF-` |
| JPEG | `FF D8 FF` |
| PNG | `89 50 4E 47 0D 0A 1A 0A` |
| WebP | `RIFF` at 0 and `WEBP` at 8 |

Any other start is 409 `upload_invalid`.

**Test impact:** the round trip uploads random bytes labelled `application/pdf` (`signed-urls.int.test.ts:121`), so it would fail.
- Either qa-lead changes the fixture to start with `%PDF-`,
- or this waits until they do.

So this is a decision for the lead (D3).

### L4 (Low): a production endpoint may be plain HTTP or the CI override

**Where:** `_shared/storage.ts:116-130`.

- `endpoint()` accepts `http://` for R2 and for B2.
- `R2_S3_ENDPOINT` silently wins over `R2_ACCOUNT_ID`.
- A copied CI env file would therefore send documents in cleartext, or to the wrong host.

**Fix:** throw `StorageConfigError` (which gives 503) when the scheme is `http:` or `R2_S3_ENDPOINT` is set, unless `SUPABASE_URL` is itself `http://`. That is true only for the local and CI stacks.

### L5 (Low): the functions accept a threshold above the R2 free tier

**Where:** `_shared/storage.ts:102-104`.

`packages/core` refuses a threshold above `r2FreeBytes`, and the S4-7 contract item 1 says it throws. The Deno side accepts any safe integer, so a typo (an extra zero) routes past the free tier.

**Fix:** mirror the check with the same 10,000,000,000 limit, kept as a named constant with its source and date, like `storage-config.ts`.

### L6 (Low, what is left after H1): the same link can replace the file with one of the same size and type

After the H1 fix, whoever holds the PUT link can, within its life of 300 s or less, replace a checked object with other bytes of the same length and type. Only the uploader holds the link, and they could have uploaded those bytes anyway. The effect is that the stored hash, and the L3 check, no longer describe the file.

Options, decision D2:
1. Sign `if-none-match: *` so the link writes only once. On MinIO the second PUT got 412 (probe 9). It needs the client, and the protected round-trip test, to send the header. R2 and B2 support was not verified.
2. Use `x-amz-checksum-sha256` as a signed header. MinIO refused wrong bytes with 400 (probe 10). It has the same test and provider caveats.
3. Accept it as a residual risk and record it in THREAT_MODEL O5.

## Informational

- **I1: trashed documents are signed.** `sign-download` signs rows with `deleted_at` set for anyone who can read the profile, viewers included (`sign-download/index.ts:116`). No client can trash yet, so nothing is affected today. When the trash story lands, decide: refuse with 404, or allow only those who may restore (PRD matrix: the uploader and the owner). STORY-071 AC3 already treats a trashed document as "not a link".
- **I2: the duplicate flag counts failed attempts.** It also counts `uploading` rows, including the caller's own failed attempts, and the trash (`create-upload/index.ts:34`). For the UX, filter on `status=eq.ready`. Security is unaffected.
- **I3: parallel uploads can both fit.** Read-then-insert is not atomic, so parallel `create-upload` calls can both fit under the threshold. ADR-004's 1 GB margin covers this once M1 caps the size. Correct the addendum sentence (line 15) rather than add a lock.
- **I4: without the threshold, downloads also fail.** `settings()` requires `R2_ROUTING_THRESHOLD_BYTES` in `complete-upload` and `sign-download` too, so a missing threshold also stops downloads. That is fail-closed, but wider than STORY-099 needs. Consider requiring it only in `create-upload`.
- **I5: the hash cap has no upper limit.** `COMPLETE_HASH_MAX_BYTES` is read without one (`complete-upload/index.ts:59`), and the whole object is held in memory. Limit it to 64 MiB, and check the GET's `content-length` before `arrayBuffer()`.
- **I6: HEAD 403 is reported as `upload_invalid`.** A 403 on the HEAD becomes 409 (`complete-upload/index.ts:80`), so a credential or clock problem is reported as a bad file. That is acceptable, but 503 would be more honest.
- **I7: deleting the `upload` entry is acceptable.** `delete_expired_uploads` deletes `upload` entries from an otherwise append-only log. It is narrowly scoped (that action, rows still `uploading` after 24 hours), the team lead decided it, and the entries are ids only.
- **I8: no virus scan.** ASVS 5.0.0 5.4.3 (L2, antivirus scan of uploads) is not met. No $0 scanner fits an Edge Function. Downloads are forced to `attachment` with a fixed type, and the app renders PDFs with PDF.js (section 6.8). Record this as an accepted gap in THREAT_MODEL.
- **I9: re-check the rename.** The migration rename to `20261221030000` avoids the clash with S4-4's `20261220210000_slice4_withdrawal_activity_visibility.sql`. Re-check that the renamed file is otherwise unchanged when it lands.

## Decisions for the team lead

- **D1: H1.** Sign `content-length` and `content-type` in this PR, as ADR-004 2.5 says. Recommended: yes. No protected test changes.
- **D2: L6.** Choose among write-once `if-none-match: *`, a signed checksum, or accepting the residual risk. Recommended: accept for slice 4 and record it in THREAT_MODEL O5. Revisit after the first hosted upload, which shows whether R2 and B2 honour `if-none-match`.
- **D3: L3.** Add the magic-byte check now, with qa-lead changing the round-trip fixture to start with `%PDF-`, or defer it. Recommended: now; it is about ten lines.
- **D4: M1.** Until S4-Q6 decides the size cap, the effective cap is `COMPLETE_HASH_MAX_BYTES` (64 MiB). Recommended: yes, because a larger file can never complete anyway.
- **D5: M2.** Set the `sign-download` limit. Proposed: 300 an hour per account.

## Probe output (synthetic data only)

MinIO, with the branch's `presign()`:
```
URL contains secret?                                       false
1 PUT host-only link                                       200
2 HEAD len/type                                            [ 200, '32', 'application/pdf' ]
3 reuse PUT link after check: 5 MiB text/html              200
4 HEAD after overwrite                                     [ '5242880', 'text/html' ]
5 signed len: PUT 5 MiB on a 32-byte link                  403
6 signed type: PUT text/html                               403
7 signed len+type: right body                              200
8 if-none-match first PUT                                  200
9 if-none-match second PUT (overwrite)                     412
10 signed checksum, wrong bytes same length                400
11 signed checksum, right bytes                            200
12 GET disposition / type                                  [ 200, 'attachment; filename="document.pdf"', 'application/pdf' ]
13 tampered disposition                                    403
14 GET after expiry                                        403
15 DELETE of a missing key                                 204
16 same link, other Host header                            403
```
Postgres (all 12 migrations):
```
P0 definer+search_path: every function true:search_path=""
P0 execute grants: authenticated:can_i_write_document; service_role: all six
P1 member direct insert, size 2^53+1: accepted -> r2 in use 9007199254743000
P2 two direct inserts of 9e18 -> storage_bytes_in_use: 22003 bigint out of range
P3 can_i_write_document on M's upload: caregiver true, owner true, viewer false, other family false
P3 authenticated -> mark_upload_ready / storage_bytes_in_use / log_document_view / list / delete: 42501
P4 view by other-family actor: not_found; unknown actor: not_found; entry = ids + 'view' only
P5 mark_upload_ready on a 25 h old upload: true
P5 delete_expired_uploads(expired upload, ready row): 1 -> row, page, value, upload entry gone; ready row kept
P6 client update of status / insert as ready: 42501
```

## Re-check of `f4024ad` (20 Dec 2026): APPROVED

Reviewed `origin/feat/s4-7-storage-links-be` at `f4024ad`, against the first review's `7e5b229`. The fixes are in `bbfb505`; `f4024ad` is the qa-lead's amendment for the first-bytes check, applied under the team lead's lift.

How it was checked:
- **Database.** All 12 migrations, including the renamed `20261221030000_slice4_storage.sql`, were applied to a fresh scratch `supabase/postgres:17.12.0.009` container. The probes used my own synthetic seed, and `auth.uid()` was changed to read `request.jwt.claims` as before.
- **Storage.** The branch's own `_shared/storage.ts` (`settings()`, `link()` and the endpoint rules) was run under Node with a stub `Deno.env`, against a scratch MinIO.
- Both containers were removed afterwards.
- **Not run:** the functions server, the protected `.int` files, and the new `STORY-063.storage-hardening.int.test.ts`. A hook stops me from reading the protected `rls_fixture.psql` into a command, so `STORY-063_storage_hardening.test.sql` was not run here either; my probes cover the same cells.

| Finding | Result |
| --- | --- |
| H1 | **Fixed.** `create-upload` signs `content-length;content-type;host` (read from the URL). On MinIO, through the branch's `link()` called exactly as `create-upload` calls it: a 5 MiB body on a 64-byte link got 403; the right length with `text/html` got 403; the right length with no type got 400; the right body and type got 200. The answer carries `headers: {content-type}`. ADR addendum and THREAT_MODEL O5 updated. |
| M1 | **Fixed.** `documents_size_bytes_max`: as a member, `2^53+1` and `5 GiB + 1` give 23514, exactly 5 GiB is accepted. `settings()` makes `maxUploadBytes = min(MAX_UPLOAD_BYTES, hash limit)`, which is 64 MiB with nothing set, and `create-upload` answers 400 `too_large` above it before any read or write. |
| M2 | **Fixed.** `sign-download` calls `rate_limit_hit(sha256('sign_download:' + uid), 300, 3600)` through the service role, after the RLS read and before the link and the `view` entry. Over the limit it answers 429; if the counter fails it answers 500 (fails closed). `rate_limit_hit` is callable by `service_role` and gives 42501 to `authenticated`. Requests that end in 404 are not counted, which is fine: they write nothing. |
| L1 | **Fixed.** `can_i_complete_upload` returns true for the uploader and the owner, and false for a caregiver, a viewer, another family's owner, and the uploader once demoted to viewer. `can_i_write_document` is gone. It is definer with an empty `search_path`, executable by `authenticated` and not by `anon`. |
| L2 | **Fixed.** `mark_upload_ready` returns false for a 25-hour-old upload that `list_expired_uploads` lists, true for a fresh one, and false on a second call. `complete-upload` re-reads the row when nothing changed: `ready` gives 200, anything else 409. |
| L3 | **Fixed.** `startsLike()` checks `%PDF-`, `FF D8 FF`, the 8-byte PNG signature, and `RIFF` at 0 with `WEBP` at 8, before the hash. A mismatch gives 409. |
| L4 | **Fixed.** With `SUPABASE_URL=https://...`: the `R2_S3_ENDPOINT` override fails with `override`; an `http://` B2 endpoint, in upper or lower case, fails with `cleartext`. An endpoint without a scheme becomes `https:`. The hosted R2 host is `<account>.r2.cloudflarestorage.com`. All of these failures answer 503. |
| L5 | **Fixed.** A threshold above 10,000,000,000 fails with `threshold`, which answers 503. |
| L6 | **Accepted residual** (team lead), recorded in the ADR and in THREAT_MODEL O5. Seen on MinIO: other bytes of the same length and type replace the object through the same link (200). |
| I3, I6, I8 | **Done.** I3: ADR sentence corrected. I6: a HEAD 403 now answers 503. I8: the missing antivirus scan is recorded in O5 and in the ADR's accepted gaps. |
| I5 | **Done.** `COMPLETE_HASH_MAX_BYTES` above 64 MiB fails with `hash_limit`. The GET's `content-length` must equal the HEAD size before the body is read. A missing header counts as 0, so that case is refused too (fails closed). |
| Migration | **Holds.** All six functions are definer with `search_path=""`. Execute grants: `authenticated` has `can_i_complete_upload` only; `service_role` has the other five. |
| Protected tests | **Not weakened.** The amendment changes only the PDF fixtures (`pdfBytes`, which starts with `%PDF-`) and adds one refusal case. The `rate_limit_hits` reset in `beforeEach` comes from the qa-lead's `9fc541e`. |

Still open, none of them blocking:
- **L7 (Low, new): no integration test covers a wrong hash any more.** In the protected `STORY-063.signed-urls.int.test.ts`, the case "same size, other bytes: the hash differs" PUTs without `content-type`. The signed link now refuses that PUT, so the 409 the test sees comes from the missing object, not from the hash. Backend: add a case to `STORY-063.storage-hardening.int.test.ts` that has the right length, type and first bytes but different bytes, and expects 409 with the row still `uploading`. qa-lead: the protected case's message no longer matches what it exercises.
- **I1 (unchanged):** trashed documents are still signed. The trash stories decide.
- **I2 (unchanged):** the duplicate flag also counts failed uploads. A UX issue only.
- **I4 (unchanged):** a missing threshold also stops completion and downloads. `OWNER_SETUP.md` now says so.
- **I10 (new): the bucket CORS setting is not in `OWNER_SETUP.md`.** The ADR says the bucket CORS rule must allow the `content-type` header on PUT from the web origin, but `OWNER_SETUP.md` has no CORS step. Without it, web uploads fail. This blocks a feature, not security. Add the rule for both buckets.
- **Hosted check:** after the first hosted upload, check that R2 and B2 enforce the signed headers and return `Content-Type` and `Content-Length` on HEAD and GET.
- **CI:** approval assumes CI's `functions` job (MinIO) is green, with the protected `.int` files and the new hardening file. Neither the backend nor I have run them.

Probe output (synthetic data only):
```
R0 grants: authenticated:can_i_complete_upload; service_role: can_i_complete_upload, delete_expired_uploads, list_expired_uploads, log_document_view, mark_upload_ready, storage_bytes_in_use
R0 every function definer, search_path=""
R1 member insert 2^53+1: 23514 | 5 GiB+1: 23514 | 5 GiB: accepted
R2 can_i_complete_upload: uploader true, owner true, caregiver false, viewer false, other family false, uploader demoted to viewer false
R3 mark_upload_ready: fresh true, again false, 25 h old false (and listed for expiry: 1)
R3 rate_limit_hit: service_role ok, authenticated 42501
S2 threshold 10000000001: StorageConfigError threshold | S3 missing: threshold | S4 hash limit 64 MiB+1: hash_limit
S5 MAX_UPLOAD_BYTES 999999999999 -> maxUploadBytes 67108864
S6 hosted + R2_S3_ENDPOINT: override | S7 hosted + http B2: cleartext | S9 HTTP upper case: cleartext | S10 no scheme: https:
H1 SignedHeaders content-length;content-type;host
H1 5 MiB on a 64-byte link 403 | text/html 403 | no content-type 400 | right body and type 200
L6 same length and type swap within the link's life: 200 (accepted residual)
```
