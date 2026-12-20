# Slice 4 acceptance contract, second batch (PRs S4-5 to S4-7)

Owner: qa-lead. Written 20 Dec 2026, before any code, from the stories on `s4/stories` (TRACEABILITY "Slice plan"; S4-Q4, S4-Q6, S4-Q8 decided). Same rules as `SLICE4_ACCEPTANCE.md`: implementers code against this page; if a test and this page disagree, the test wins and you tell qa-lead; do not edit, weaken or delete the tests. The first batch (S4-1 to S4-4) is in `SLICE4_ACCEPTANCE.md`. Each section below is owned by one PR and filled only on its branch. All three PRs build on the documents tables of S4-3 (`rls_fixture.psql` plus `rls_documents.psql`).

## S4-5 Leave the family with the owner's approval (STORY-068, cells 11-16; STORY-070 AC6 `leave`)

PENDING-S4-5

## S4-6 The owner removes a member (STORY-069, cells 7-12; STORY-058 cell 12; STORY-070 AC6 `remove`)

PENDING-S4-6

## S4-7 Signed storage links, routing and the download log (STORY-063, STORY-099 AC1-5, STORY-070 AC2)

**Verified how.** `STORY-099_storage_usage.test.sql` (18 checks) passes against a throwaway reference function on top of the S4-3 migration (scratch copy of the real schema), and fails without it ("function storage_bytes_in_use does not exist"). `STORY-099.storage-config.test.ts` (11 checks) passes against a throwaway `storage-config.ts` and fails without it (`loadStorageConfig is not a function`). The five `.int` files were **not run**: they need the functions server and an S3-compatible emulator (MinIO) behind both providers, which this run did not have; they are type-checked and linted only. The backend's S4-7 branch had no commits when I wrote them, so every name below is mine; the backend can propose changes and the test wins until they are agreed.

**How the integration tests run (env, so devops can wire the MinIO job).** The functions server is started with `R2_BUCKET` and `B2_DOCS_BUCKET` set to two different bucket names, both providers pointing at the emulator (the 9 secrets of ADR-004 decision 7 filled with emulator values), `R2_ROUTING_THRESHOLD_BYTES` (any value, tests read it back; it can be 9000000000 because usage is seeded as rows, no objects), and `SIGNED_URL_TTL_SECONDS=3` (the expiry test waits for it, and throws if it is above 10). The test process gets the same four variables, plus `FUNCTIONS_LOG_FILE`. They throw by name if one is missing.

**Contract.**
1. **Config** `packages/core/src/storage-config.ts`, exported from `@fhr/core`: `loadStorageConfig(env)` returns `{ r2RoutingThresholdBytes (default 9000000000), signedUrlTtlSeconds (default 300, 1 to 300), limits: { r2FreeBytes, b2FreeBytes (10 GB each), verifiedOn 'YYYY-MM-DD', sourceUrls (https, Cloudflare and Backblaze pricing) } }`; a bad `R2_ROUTING_THRESHOLD_BYTES` (not plain digits, or above `r2FreeBytes`) or `SIGNED_URL_TTL_SECONDS` throws an error that names the variable; `chooseProvider({ r2BytesInUse, incomingBytes }, config)` is `'r2'` while in use + incoming <= threshold, else `'b2'`, and throws on negative, fractional or non-finite counts. The number 9,000,000,000 appears in no other source file of the app, the functions or ops (a scan test). The Edge Functions use the same values (the Deno side may import or mirror the module).
2. **Measure** `public.storage_bytes_in_use(p_provider text) returns bigint` (`'r2'` or `'b2'`, else `P0001 invalid_provider`), `SECURITY DEFINER`, empty `search_path`, `service_role` only: the sum of `documents.size_bytes` with that provider, live and trashed, every family together, 0 not null, bigint safe; purged rows are not counted. (Rows with status `uploading` are not pinned: ADR-004 leaves 1 GB for in-flight uploads.)
3. **Functions** (HTTP, the caller's own JWT; codes as `{error: code}`): `create-upload` `{profile_id, size, sha256, source_sha256, mime}` -> 200 `{document_id, url, expires_in}` with a presigned PUT and a row inserted with `status 'uploading'`, `uploaded_by` = caller, the size and hashes, the routed provider (the insert policy of S4-3 decides who may: 403 `forbidden` when the profile is visible but the role denies, 404 `not_found` when it is not visible, STORY-059 cells 1-8 and 18); 400 `unsupported_type` for any mime but PDF, JPEG, PNG, WebP; 400 `bad_request` for a size that is not a positive integer, a hash that is not 64 hex, or any other field; 401 for no, garbage, expired or publishable-key-only tokens. `complete-upload` `{document_id}` -> 200 `{status: 'ready'}` after checking size and SHA-256 of the object; 409 `upload_invalid` when the object is missing or differs (the row stays `uploading`); 403 for a caller who can see but not write; 404 otherwise. `sign-download` `{document_id}` -> 200 `{url, expires_in}` (presigned GET, generic file name in `response-content-disposition`); 404 `not_found` whenever RLS returns nothing (another family, a hidden profile, an unknown id), never 403.
4. **Links:** `X-Amz-Expires` equals the configured life and is at most 300; `X-Amz-Date` is the issue time; after the life the emulator refuses the link (PUT and GET). The object key is `documents.object_key`, a random UUID, the last path segment; the URL contains no profile id, document id, hash, user id or file type.
5. **Routing:** `create-upload` computes in use + incoming against the threshold with the measure above (trashed included, b2 rows not counted); at exactly the threshold the row says `r2` and the link is for `R2_BUCKET`; one byte over, `b2` and `B2_DOCS_BUCKET`; one file larger than the whole threshold goes to B2 (no size cap in slice 4, S4-Q6); downloads are signed for the provider recorded on the row.
6. **Log (STORY-070 AC2):** one `view` entry per issued download link: actor = the requester, `document_id`, `profile_id`, `group_id`, nothing else; none for a refused request. The upload entry is S4-3's. **Function logs** contain no object key, document id, hash, profile id, token, email or signature.
7. **ops-usage** also answers `r2_bytes` and `b2_docs_bytes` (the measure per provider) beside `db_bytes`. The protected slice 1 test pins "exactly db_bytes"; `docs/testing/s4-protected-amendments/amend-ops-usage-keys.mjs` changes that expectation (`--check` passes) and its title; apply it in the same PR as the function change.

| Criterion | Test |
| --- | --- |
| STORY-063 AC1 downloads for O, C, M, V | `STORY-063.signed-urls.int.test.ts` |
| AC2 another family's document is 404, same as unknown (and a hidden profile) | same file |
| AC3 upload links follow STORY-059 (20 cells), 403 where denied | same file |
| AC4 P_O2 is 404 for all four | same file |
| AC5 401 for no, bad, expired, key-only tokens | same file |
| AC6 expiry at most 300 s from the URL, refused after expiry, a full PUT, complete, GET round trip | same file (needs the emulator) |
| AC7 random UUID key, no names in the URL | same file |
| AC8 a viewed entry | same file (one) and `STORY-070.view-logged.int.test.ts` (all of STORY-070 AC2) |
| AC9 no keys or metadata in the logs | same file (log scan) |
| STORY-099 AC1 at the threshold R2; AC2 at threshold + 1 B2; AC3 downloads by provider | `STORY-099.storage-routing.int.test.ts` |
| AC4 one config value, not hard-coded | `packages/core/test/STORY-099.storage-config.test.ts` |
| AC5 the measure | `STORY-099_storage_usage.test.sql`; `STORY-099.ops-usage-documents.int.test.ts` |
| ADR-004 decision 2 `complete-upload` | `STORY-063.signed-urls.int.test.ts` (missing object, wrong bytes, who may complete) |
| not tested (cannot be injected over HTTP): provider down 503, usage query failure fails closed 503, the log write failing on a view; `expire-uploads` is a later test | |

**Protected-list additions for this branch (S4-7):** `backend/supabase/functions/tests/STORY-063.signed-urls.int.test.ts`; `STORY-099.storage-routing.int.test.ts`; `STORY-070.view-logged.int.test.ts`; `STORY-099.ops-usage-documents.int.test.ts`; `backend/supabase/functions/tests/helpers/storage.ts`; `backend/supabase/tests/STORY-099_storage_usage.test.sql`; `packages/core/test/STORY-099.storage-config.test.ts`; `docs/testing/s4-protected-amendments/amend-ops-usage-keys.mjs`.
