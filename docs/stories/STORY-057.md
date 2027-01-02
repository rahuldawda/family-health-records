# STORY-057: Every document records its uploader, profile and encryption_version

- **Role:** owner checking who added a report; future v1.1 encryption migration.
- **Goal:** every document row has a server-set uploader, the profile it belongs to, and `encryption_version`.
- **Reason:** traceability for the activity log and restore rules; readiness for on-device encryption.
- **Linked:** REQ-022, REQ-023, REQ-031; cross-cutting XC-encryption-version
- **Slice:** AC1-4 in slice 4, PR S4-3 (the documents table arrives with upload, team lead, 20 Dec 2026; S4-Q1 = A, team lead, 20 Dec 2026). AC5 (the document reader) and AC6 (the document details screen) wait for the slice that builds those screens.
- **Size:** one PR (documents table columns, defaults, trigger; pgTAP).

## Acceptance criteria
1. **Given** an insert into `documents` without `profile_id`, **then** it is rejected (NOT NULL). *(pgTAP: `backend/supabase/tests/STORY-057_document_uploader_profile.test.sql`)*
2. **Given** an authenticated insert, **when** `uploaded_by` is omitted or set to another account's id, **then** the stored `uploaded_by` equals the calling account (set by trigger from `auth.uid()`; a spoofed value is overwritten or rejected). *(pgTAP: same file)*
3. **Given** an update of `uploaded_by` or `profile_id` by any client role, **then** it is refused (an error, or 0 rows) and the row is unchanged; the tests accept either form. Only the leave/handover admin flows (service role) may move a document. *(pgTAP: same file)*
4. **Given** an insert without `encryption_version`, **then** the stored value is 0; the column is NOT NULL integer and a negative value is rejected. *(pgTAP: same file)*
5. **Given** the shared `Document` type in `packages/core`, **then** `encryptionVersion` is a required number and the document reader refuses a version it does not know (anything other than 0 in the MVP) with a clear "update the app" message instead of showing garbage. *(unit: `packages/core/test/STORY-057.encryption-version.test.ts`)*
6. **Given** every document query used by the apps, **then** it returns `uploaded_by` and `profile_id`, and the document details screen names the person and says "Added by <name> on <date>" (on the website in Standard behind the three dots). **What it says of the values: given** some wait, **then** in Standard the number is said once: on the button ("2 values to check"), or in the same words where there is no button (a person who may not check, a report in Trash). That values were read or are in Trends is not said in Standard; Calm says it in a sentence. What nothing else on the page says stays in both looks: values that cannot show in Trends, a report without a date, no values, a file that was not read (on the website in Standard behind the three dots, or in place of the list when there are no values). *(UI-mobile: `apps/mobile/test/STORY-057.document-uploader.test.tsx`, `apps/mobile/test/STORY-132.fewer-words.test.tsx`; UI-web: `apps/web/test/STORY-057.document-uploader.test.tsx`)*

## Edge cases
- Empty: not applicable.
- Error: an uploader whose account was deleted shows "former member" (`uploaded_by` set null on account deletion, STORY-088).
- Offline: cached documents keep these fields.
- Permissions: insert rights per STORY-059.
- Older user / Doctor: "Added by" line hidden in Doctor Mode.

## Out of scope
- Encryption itself (REQ-101, v1.1).
