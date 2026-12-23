# STORY-083: Confirmed values survive deletion or replacement, labelled "source deleted"

- **Role:** a caregiver who deleted a blurry scan after uploading a clean copy.
- **Goal:** the cholesterol values I confirmed from the old document are not lost.
- **Reason:** REQ-032 and the owner decision "confirmed values stay, labelled 'source deleted'".
- **Linked:** REQ-032, REQ-031, REQ-020, REQ-021
- **Size:** one PR (data rules on `lab_values` and related rows; pgTAP).

## Acceptance criteria (pgTAP: `backend/supabase/tests/STORY-083_source_deleted.test.sql`)
1. **Given** a document with confirmed values or `auto_accepted` values (team-lead decision 19 Dec 2026: they survive like confirmed ones), **when** it is moved to Trash, **then** those confirmed and `auto_accepted` values get `source_deleted` = true and stay readable by every group member. They stay in the charts (OD-038, owner, 23 Dec 2026). (Timing of the label - at trash or at purge - pending Q12; this criterion follows the working assumption "at trash".)
2. **Given** the document is restored, **then** `source_deleted` returns to false.
3. **Given** the document is purged (STORY-082), **then** the confirmed and `auto_accepted` values still exist with `source_deleted` = true, their page link set to null, and raw text, marker, original value and unit, normalised value, printed range, confidence and verification status unchanged.
4. **Given** a pending or rejected value on a trashed document, **then** it is hidden from trends while trashed and deleted at purge.
5. **Given** a document is replaced (a new document chosen as its replacement; flow pending Q12), **then** the old one goes to Trash and criterion 1 applies to its confirmed values.
6. **Given** medicines and insurance policies linked to a trashed or purged document, **then** they remain, marked source deleted (STORY-052, STORY-054).
7. **Given** the account that uploaded the document is later deleted (STORY-088), **then** confirmed and `auto_accepted` values on other people's profiles remain.
8. **Given** an `auto_accepted` value with `source_deleted` = true, **then** trend queries return it with both flags, so charts draw it as unverified and labelled "source deleted" (STORY-084 criterion 5). *(pgTAP: same file)*

## Edge cases
- Empty: a document with no values: nothing to keep.
- Error: the label update and the trash update happen in one transaction.
- Offline: cached copies get the label on next sync.
- Permissions: the label is set by the database, not by clients.
- Older user / Doctor: display in STORY-084.

## Out of scope
- Re-linking kept values to a new document automatically. Correcting or deleting a kept value: STORY-114 AC11, STORY-115 AC12 and AC13.
