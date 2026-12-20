# STORY-099: Storage routing R2 then B2 at about 9 GB, alert at 70% of all free storage, buckets stay private

- **Role:** the owner, keeping the app at $0 a month and the files private.
- **Goal:** new documents go to Cloudflare R2 until about 9 GB is used, then to Backblaze B2 `documents-overflow`; I am warned when total use reaches 70% of all free storage, backups included; a bucket made public by mistake is caught within a day.
- **Reason:** PRD cross-cutting items; owner decision on document storage; threat model SR-23. Two cross-cutting items share one story because both need the same storage-usage measure (ID range had 10 slots for 11 items).
- **Linked:** XC-storage-routing, XC-storage-alert, REQ-022, REQ-023 (signed links in STORY-063), SR-23
- **Slice:** the daily job, alert and bucket check (AC6-8) in slice 1; AC1-5 in slice 4, PR S4-7, which also adds the documents total to `ops-usage`.
- **Size:** one PR for routing (signing Edge Function), one for the daily `ops-usage` job (alert and bucket check).

## Acceptance criteria
1. **Given** (R2 bytes in use + incoming file size) <= the routing threshold, **when** an upload link is requested, **then** the link is for R2 and the document row records `storage_provider` = r2. Tested at exactly the threshold. *(contract: `backend/supabase/functions/tests/STORY-099.storage-routing.int.test.ts`)*
2. **Given** (R2 bytes in use + incoming file size) > the threshold (tested at threshold + 1 byte), **then** the link is for B2 bucket `documents-overflow` and the row records `storage_provider` = b2. *(contract: same file)*
3. **Given** documents on both providers, **when** download links are requested, **then** each is signed for the provider recorded on its row. *(contract: same file)*
4. **Given** the threshold, **then** it is a single config value (default 9 GB, the owner decision) not hard-coded in logic, and the provider limits it is compared with are config values to be re-verified on the providers' pricing pages. *(unit: `packages/core/test/STORY-099.storage-config.test.ts`)*
5. **Given** the usage measure, **then** R2 bytes in use are the sum of `documents.size_bytes` for live and trashed documents with `storage_provider` = r2. *(pgTAP: `backend/supabase/tests/STORY-099_storage_usage.test.sql`)*
6. **Given** the daily usage job (Edge Function `ops-usage`, gated by `JOB_SECRET`, called from environment `ops`), **when** documents on R2 and B2 plus the `db-backups` bucket (hidden files included) total at least 70% of the combined free storage in config, **then** it raises an alert as a GitHub issue, the channel the watchdog uses (OD-002; ADR-005 item 6); below 70% it does not. Tested at 69.9% and 70.0%. *(unit: `ops/test/STORY-099.storage-alert.test.ts`)*
7. **Given** the alert, **then** it contains only totals and percentages, no document or person details. *(unit: same file)*
8. **Given** the daily job (SR-23), **when** it sends an unsigned GET for a known object key to the R2 documents bucket, `documents-overflow` and `db-backups`, **then** each must be refused (HTTP 403 or the provider's equivalent access-denied); any 2xx fails the job and raises the alert. *(unit: `ops/test/STORY-099.bucket-private.test.ts` against a mock that answers 403 and then 200)*

## Edge cases
- Empty: zero usage routes to R2.
- Error: usage query fails: the upload link request fails closed with 503 ("Try again later"); nothing is written past a free limit silently.
- Offline / permissions: links follow STORY-063 rules.
- Older user / doctor: not applicable.

## Out of scope
- Moving existing objects between providers. Google Drive storage (REQ-211).
