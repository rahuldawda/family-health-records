# ADR-004: Storage routing R2 → B2 and signed links

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead · Reviewers: backend-engineer, security-engineer

## Context
Documents go to Cloudflare R2 first and then to Backblaze B2 from about 9 GB on R2, at $0 a month
(owner decision "Document storage"). Only the optimised copy is stored (REQ-004). Links must be
short-lived and handed out only after a membership check (.claude/agents/backend-engineer.md).
Facts checked on 19 Dec 2026:
- R2 free tier is 10 GB-month, 1M Class A and 10M Class B operations a month, with free egress
  (https://developers.cloudflare.com/r2/pricing/).
- R2 presigned URLs use SigV4, last at most 7 days, work only on the
  `<ACCOUNT_ID>.r2.cloudflarestorage.com` S3 endpoint and not on custom domains, and support
  GET, HEAD, PUT and DELETE but not POST
  (https://developers.cloudflare.com/r2/api/s3/presigned-urls/).
- R2 API tokens can be scoped to one bucket only at the Object Read & Write and Object Read
  levels (https://developers.cloudflare.com/r2/api/tokens/).
- B2 gives 10 GB free. Egress is free up to 3x stored, and Class A, B and C transactions are
  free with no daily cap
  (https://www.backblaze.com/cloud-storage/pricing,
  https://www.backblaze.com/cloud-storage/transaction-pricing).
- B2 application keys can be restricted to one bucket
  (https://www.backblaze.com/docs/cloud-storage-application-keys).

## Decision
1. **One interface.** The `StorageProvider` interface in Edge Functions has `presignPut`,
   `presignGet`, `head`, `delete` and `usedBytes`. It has two implementations (R2, B2), both
   using the S3-compatible API with SigV4, so there is one code path to test.
2. **Upload flow.**
   1. `create-upload(profile_id, size, sha256, source_sha256, mime)` runs with the caller's JWT, so RLS decides
      whether the caller may write to that profile.
   2. It rejects files over a size cap. The cap value is set in slice 4 from the pipeline's
      measured optimised sizes.
   3. It rejects types other than PDF, JPEG, PNG and WebP.
   4. It flags a duplicate if the same `source_sha256` or `sha256` already exists for that profile (REQ-006). The "same date + lab + values" check runs on the device after extraction (DOCUMENT_PIPELINE.md).
   5. It picks the provider (rule 3), inserts the `documents` row with `status = uploading`,
      and returns a presigned PUT valid for **300 seconds**, with content type and length
      signed in.
   6. `complete-upload` HEADs the object, checks its size and hash, and sets `status = ready`.
      `uploading` rows older than 24 hours, and their objects, are removed nightly (ADR-005).
3. **Routing rule.** New uploads go to R2 while R2 bytes in use (live documents plus trash) plus
   the new file stay at or under `R2_ROUTING_THRESHOLD_BYTES`. The default is 9,000,000,000,
   and the value is held in config, not code. Above that, new uploads go to B2
   `documents-overflow`. Existing objects never move. `documents.storage_provider` records
   where each one lives. The 1 GB left free on R2 covers in-flight uploads and rounding
   between our count and Cloudflare's.
4. **B2 headroom.** B2's free 10 GB is shared by `documents-overflow` and `db-backups`, so the
   B2 overflow capacity is 10 GB minus the dump total. The usage job (ADR-005) tracks both.
5. **Download flow.** `sign-download(document_id)` selects the row with the caller's JWT. If
   RLS returns nothing, the answer is 404, never 403, so the response doesn't reveal that the
   document exists. Otherwise it returns a presigned GET valid for **300 seconds** with
   `response-content-disposition` set to a generic file name. It also writes a `view` entry to
   `activity_log` (REQ-026).
6. **Keys and names.** Object keys are random UUIDs (`documents.object_key`), with no names,
   dates, types or profile ids. Buckets are private, with no public access and no custom
   domain. CORS on each bucket allows PUT and GET only from the web app's origin. The Android
   app is not subject to CORS.
7. **Credentials.** They are held only as Supabase Edge Function secrets. The R2 token has
   Object Read & Write on the documents bucket only. The B2 key is restricted to
   `documents-overflow`, with read, write and delete, because the 30-day purge deletes objects.
   Secret names: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`,
   `B2_DOCS_KEY_ID`, `B2_DOCS_APPLICATION_KEY`, `B2_DOCS_BUCKET`, `B2_S3_ENDPOINT`,
   `B2_REGION`. They are never in the app and never in GitHub, except where a GitHub job needs
   them (ADR-005 lists those separately).
8. **Location.** The R2 bucket is created with location hint `apac`. This is best effort
   (https://developers.cloudflare.com/r2/reference/data-location/). The B2 region is chosen at
   account creation; the options were not verified (see caveats).
   **Superseded, 23 Dec 2026 (OD-030):** both buckets are created in Europe, not with hint `apac`.

## Consequences
- The 300-second expiry is far below both providers' maximums. The B2 presigned maximum was not
  verified on 19 Dec 2026, but any maximum of 300 seconds or more works.
- The usage count comes from our own `documents` table and is checked daily against the
  providers' own numbers, so drift is noticed.
- With the owner's growth estimate (+1.05 GB a year from 7.5 GB), R2 reaches 9 GB in about
  year 2, and B2 then covers about 9 GB more. Total free storage (20 GB, backups included) runs
  out around year 9. The 70% alert fires well before that.

## Caveats (unverified on 19 Dec 2026, checked in slice 4)
- B2 presigned URL maximum expiry.
- B2 signup regions and whether either provider requires a card on file. The owner decision
  allows a card, with billing alerts.

## Alternatives considered
- Proxying downloads through an Edge Function: rejected. It spends the 5 GB Supabase egress
  and the 500,000 invocations (https://supabase.com/pricing), and it doubles latency.
- Supabase Storage: its 1 GB free storage is too small (https://supabase.com/pricing).
