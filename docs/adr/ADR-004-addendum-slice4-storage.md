# ADR-004 addendum: slice 4 signed links, routing and expiry (PR S4-7)

Status: **Proposed** (draft by backend-engineer, 20 Dec 2026; the team lead accepts) · Amends ADR-004 · Stories: STORY-063 AC1-9, STORY-099 AC1-5, STORY-070 AC2 · Migration:
`20261221030000_slice4_storage.sql` · Contract: `docs/testing/SLICE4B_ACCEPTANCE.md` section S4-7 · Depends on S4-3 (`documents`, the insert policies, the triggers).

## Decisions
- **Functions.** `create-upload`, `complete-upload`, `sign-download` run with the **caller's JWT** for every read and insert of `documents` and `profiles` (row-level security decides;
  the service role is used only for the routing measure, the view entry, `mark_upload_ready` and the nightly job). A profile the caller cannot read is 404; one they can read but may
  not write for is 403 (the insert is refused with 42501). A download of a document RLS does not return, or that is not `ready`, is 404, never 403.
- **Links.** SigV4 query-string presigning in `functions/_shared/s3.ts` (checked against the example in AWS's documentation, and against MinIO), path-style for both providers:
  `/<bucket>/<object_key>`. Life `SIGNED_URL_TTL_SECONDS` (default and maximum 300). Only `host` is signed on uploads: the CI stand-in tests send PUTs with or without a content type,
  and the checks that matter are made by `complete-upload` on the stored object, not by trusting the link. Downloads sign `response-content-disposition` (`attachment; filename="document.<ext>"`)
  and `response-content-type` (the row's type).
- **Routing.** `public.storage_bytes_in_use(provider)` is the sum of `size_bytes` of every row on that provider: ready, **`uploading`** and trashed, every family. In-flight uploads
  count because they use space and counting them keeps two parallel uploads from both fitting under the threshold; a purged row is gone. R2 while in use + incoming <= `R2_ROUTING_THRESHOLD_BYTES`,
  else B2. The function **refuses to run without that variable** (the 9,000,000,000 default exists only in `packages/core/src/storage-config.ts`, STORY-099 AC4); the owner sets it with the other secrets.
  If the measure cannot be read the request is 503 `try_again_later`. Nothing is written past a free limit silently.
- **Size cap (S4-Q6, undecided).** `MAX_UPLOAD_BYTES` is optional; unset means no cap and a file larger than the whole threshold goes to B2.
- **`complete-upload`** (the condition for a client-supplied `storage_provider`): reads the row as the caller, requires that they may write for its profile (403), then checks the object **in the provider
  recorded on the row**: it exists, `Content-Length` equals `size_bytes`, `Content-Type` equals `mime_type`, and the SHA-256 of the bytes equals `sha256`. Any difference is 409 `upload_invalid` and the row
  stays `uploading`. Only then `mark_upload_ready` (idempotent: a `ready` row answers `ready`). Objects above `COMPLETE_HASH_MAX_BYTES` (default 64 MiB) cannot be hashed inside an Edge Function and are refused
  the same way until S4-Q6 sets a cap. A provider that does not answer is 503. Unverified on 20 Dec 2026: whether R2 and B2 return `Content-Type` and `Content-Length` on a presigned HEAD as MinIO does
  (both document S3-compatible HEAD); the first hosted upload is the check. `x-amz-checksum-sha256` is not used because the CI stand-in's tests PUT without it.
- **Duplicates.** `create-upload` answers `duplicate: true` when the profile already has a document with the same `sha256` or `source_sha256` (REQ-006); it does not refuse, the app decides.
- **View log.** `public.log_document_view(actor, document)` writes one `view` entry (actor, document, profile, group) per issued link, after checking that the actor's family is the document's. If the write
  fails the link is still issued and `view_log_failed` (no ids) is the only thing logged (STORY-070 edge case).
- **`expire-uploads`** (nightly, `x-job-secret`): rows still `uploading` after 24 hours lose their object first (a DELETE of a missing object is success), then the row, its pages, its values **and its `upload`
  activity entry**: an upload that never completed never existed for the family (team lead, 20 Dec 2026). Up to 200 rows a night; a failed object delete leaves the row for tomorrow.
- **`ops-usage`** also answers `r2_bytes` and `b2_docs_bytes` (the same measure), beside `db_bytes`. It now calls the database through `_shared/rest.ts` instead of `supabase-js`, so it boots without the npm registry.
- **Logs.** The functions log nothing but the fixed text `view_log_failed`; an error is a code. A scan of a local run found no object key, document id, hash, token or signature.

## Environment the functions need
The nine secrets of ADR-004 decision 7 (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY`, `B2_DOCS_BUCKET`, `B2_S3_ENDPOINT`, `B2_REGION`) plus
`R2_ROUTING_THRESHOLD_BYTES` (required), `SIGNED_URL_TTL_SECONDS` (default 300), and optional `MAX_UPLOAD_BYTES`, `COMPLETE_HASH_MAX_BYTES`. For the CI emulator only: `R2_S3_ENDPOINT` (replaces the account host) and `R2_REGION`
(default `auto`; MinIO wants `us-east-1`). Hosted, leave both unset. `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_ANON_KEY` come from the runtime.
In CI one MinIO serves both providers, with two buckets (`R2_BUCKET` and `B2_DOCS_BUCKET` different names), reachable at one address from the functions container and from the test process
(the link host is the endpoint string), path-style, region `us-east-1`.

## Consequences
- A document upload makes one insert, one routing query, one duplicate query and one profile read: at 15 people far inside the 500,000 invocations a month.
- The 50-documents-an-hour limit of S4-3 applies to `create-upload`; the contract tests make many uploads as one account, so their runs must not exceed it within an hour or must clear `rate_limit_hits`.
