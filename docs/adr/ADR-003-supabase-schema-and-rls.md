# ADR-003: Supabase schema and row-level security model

Status: Accepted (owner approved discovery, 19 Dec 2026) · Date: 19 Dec 2026 · Owner: team lead ·
Reviewers before build: backend-engineer, security-engineer

## Context
The PRD separates login accounts, health profiles and family membership (REQ-022), gives every
member of a group read access to every profile in it (owner decision "Visibility"), and limits
writes by a group-wide role matrix (REQ-023, docs/PRD.md). The free Supabase database is 0.5 GB
(docs/PRD.md "Limits"; re-verified in ADR-001's source table), so the schema must stay lean.
Authorisation must live in the database, not the UI, because the anon/publishable key ships in a
public APK (docs/security/THREAT_MODEL.md).

## Decision

### Tables (all in schema `public`, RLS enabled on every table, forced on every table except two)
RLS is enabled, not forced, on `memberships` and `profiles`: the security-definer helpers below read them as
their owner, and Supabase's RLS guide notes that with FORCE ROW LEVEL SECURITY such a function is
re-evaluated under RLS and recursion returns. No client role owns any table, so not forcing RLS
grants clients nothing extra.
| Table | Key columns | Notes |
| --- | --- | --- |
| `accounts` | `id` = `auth.users.id`, `display_name`, `created_at`, `deletion_requested_at`, `ui_mode` (`standard`,`calm`; REQ-027) | Created only by the invite-redeem path (see "Invite-only sign-up"). Email stays in `auth.users`. |
| `groups` | `id`, `name`, `created_by` | One group per person in the MVP; nothing in the schema assumes one, except a unique index noted below. |
| `profiles` | `id`, `group_id`, `account_id` nullable, `full_name`, `date_of_birth`, `sex`, `is_minor` (generated from DOB), `managed_by` | A profile can exist without a login (REQ-022, REQ-024). `account_id` unique when not null. |
| `memberships` | `account_id`, `group_id`, `role` (`owner`,`caregiver`,`member`,`viewer`), `own_profile_id` | `unique(account_id)` enforces "one group per person" for the MVP; dropping that index is the only schema change REQ-207 needs. Exactly one `owner` per group (partial unique index). |
| `invites` | `id`, `group_id`, `token_hash` (SHA-256), `role`, `claim_profile_id` nullable, `expires_at` (= created + 7 days), `used_at`, `used_by` | Single use and 7-day expiry (REQ-025). Raw token is never stored. `claim_profile_id` hands a managed profile over (REQ-024). |
| `documents` | `id`, `profile_id`, `uploaded_by`, `doc_type` (enum per REQ-005), `doc_date`, `lab_or_hospital`, `doctor`, `labels text[]`, `sha256` (of the stored optimised copy), `source_sha256` (of the file as picked, so the same original is caught as a duplicate even though only the optimised copy is kept; REQ-006, DOCUMENT_PIPELINE.md), `size_bytes`, `page_count`, `removed_page_count`, `storage_provider` (`r2`,`b2`), `object_key uuid`, `encryption_version smallint not null default 0`, `is_handwritten`, `deleted_at`, `deleted_by`, `replaced_by` | `deleted_at` is the 30-day trash (REQ-031). `encryption_version` is checked `= 0` in the MVP and widened in v1.1 (docs/adr/ADR-encryption-readiness.md). |
| `document_pages` | `document_id`, `page_no`, `text`, `text_source` (`text_layer`,`ocr`), `ocr_confidence` | Page text powers search across profiles and devices (REQ-012). OCR text is stored on the server (OD-005): searching only on the device that read the page would fail REQ-012's "thyroid finds a scanned 2016 report" from another device. Pending values are stored for the same reason (review on another device). |
| `lab_values` | `id`, `document_id` nullable, `profile_id`, `page_no`, `bbox` (normalised x,y,w,h), `raw_text`, `marker_code`, `value_original`, `unit_original`, `value_normalised`, `unit_normalised`, `ref_range_text`, `ref_low`, `ref_high`, `flag`, `confidence`, `origin` (`parser`,`gemini_nano`,`manual`), `verification_status` (`auto_accepted`,`pending`,`confirmed`,`rejected`; `auto_accepted` = confident value from a digital PDF that went to charts directly, REQ-008), `verified_by`, `verified_at`, `taken_on`, `source_deleted bool`, `source_summary jsonb` | Matches the PRD data-model list. `taken_on` is copied from the document so trends survive document deletion (REQ-032). Maps to a FHIR Observation (code = LOINC from the dictionary) if export ever needs it. |
| `medicines` | `id`, `profile_id`, `document_id`, `name`, `dose_pattern` (e.g. `1-0-1`), `timing` (`before_food`,`after_food`,…), `duration_text`, `verification_status`, `source_deleted` | REQ-020; never filled from handwriting (REQ-011). |
| `insurance_policies` | `id`, `profile_id`, `document_id`, `insurer`, `policy_no`, `tpa_name`, `tpa_phone`, `renewal_date`, `source_deleted` | REQ-021. |
| `emergency_cards` | `profile_id` (PK), `blood_group`, `allergies`, `conditions`, `medicines_text`, `emergency_contact_name`, `emergency_contact_phone`, `updated_by` | REQ-019. |
| `activity_log` | `id`, `group_id`, `actor_account_id`, `action` (`upload`,`view`,`edit`,`confirm`,`delete`,`restore`,`purge`,`invite`,`join`,`leave`,`remove`,`role_change`,`handover`), `profile_id`, `document_id`, `at` | `actor_account_id` is null for system actions and set null (`on delete set null`) when an account is deleted, then shown as "former member". `view` = opening a document or opening Doctor Mode for a profile; individual values are not logged. Retention: 12 months (OD-021); the nightly purge job deletes older rows as a privileged role.  REQ-026. Holds ids and an action word only, no values or names of tests. Append-only. |
| `invite_claims` | `email`, `invite_id`, `expires_at` (10 min) | Bridges the invite token to the Google sign-in (see below); service role only. |
| `consent_records` | `id`, `account_id`, `subject_profile_id` nullable, `kind` (`privacy_notice`,`family_visibility`,`parental`,`managed_adult`,`disclaimer`; `disclaimer` records when the health disclaimer was acknowledged, STORY-090), `capacity` (`self`,`parent`,`caregiver_on_behalf`), `text_version`, `method`, `evidence_document_id` nullable, `granted_at`, `withdrawn_at` | DPDP consent record (docs/compliance/CONSENT.md). Insert-only for the account itself; withdrawal sets `withdrawn_at` through a function; readable by the account and the owner. |
| `job_heartbeats` | `job`, `at` | ADR-005; service role only. |
| `leave_requests` | `id`, `account_id`, `group_id`, `status`, `decided_by`, `decided_at` | REQ-025. |
| `deletion_requests` | `id`, `account_id`, `requested_at`, `due_by` (= +30 days), `completed_at`, `channel` (`app`,`web`) | REQ-035. |

Ids are `uuid` from `gen_random_uuid()`. Timestamps are `timestamptz`. No table stores a storage
URL; URLs are minted on demand (ADR-004).

### RLS helper functions
`SECURITY DEFINER`, `STABLE`, `SET search_path = ''` (Supabase requires the search path to be set
for security definer functions), owned by a non-login role, `EXECUTE` granted to `authenticated`
only. Policies call them as `(select app.fn(...))`, and `auth.uid()` as `(select auth.uid())`, so the
planner evaluates each once per statement (Supabase RLS guide, performance section):
- `app.my_group_id()` → the caller's group (from `memberships`, `auth.uid()`), or null unless the caller has live `privacy_notice` and `family_visibility` rows in `consent_records`. Every other helper builds on it, so RLS itself enforces consent.
- `app.my_role()` → the caller's role.
- `app.can_read_profile(profile_id)` → profile's `group_id = app.my_group_id()`.
- `app.can_write_profile(profile_id)` → role in (`owner`,`caregiver`) and same group, or role =
  `member` and `profile_id = own_profile_id`.
- `app.can_restore(document)` → role = `owner`, or role in (`caregiver`,`member`) and
  `uploaded_by = auth.uid()`.

Policies are written per command (`select`, `insert`, `update`, `delete`) and per table from
these helpers. Hard `DELETE` is granted to nobody on `documents` and `lab_values`; deletion is
`update set deleted_at` (trash), and purging runs as a privileged job (ADR-005).

### Matrix → policy mapping (each cell becomes allowed and denied pgTAP tests, REQ-023)
| Action | Owner | Caregiver | Member | Viewer | Enforced by |
| --- | --- | --- | --- | --- | --- |
| Read profiles, documents, values in own group | ✓ | ✓ | ✓ | ✓ | `select` using `can_read_profile` |
| Insert/update documents, values, medicines, insurance, emergency card | any profile | any profile | own profile | ✗ | `insert/update` with check `can_write_profile` |
| Move to trash | any | any | own profile | ✗ | `update` of `deleted_at` via `can_write_profile` |
| Restore from trash | anything | own uploads | own uploads | ✗ | `update` clearing `deleted_at` via `can_restore` (column-level check in a `BEFORE UPDATE` trigger) |
| Invite, remove, approve leaving, change roles | ✓ | ✗ | ✗ | ✗ | Edge Functions that re-check `my_role() = 'owner'`, plus RLS on `invites`, `memberships`, `leave_requests` |
| Anything in another group | ✗ | ✗ | ✗ | ✗ | every helper compares to `my_group_id()` |

The member's "own uploads" restore right and the "own profile only" write right can disagree
when someone else uploaded to the member's profile; the owner decided the matrix
stands (OD-011): only the uploader or the owner restores.

### Invite-only sign-up (REQ-034)
There are two layers, both on the server:
1. **Before User Created hook.** Supabase offers this hook on the Free plan, as a Postgres
   function. If it returns an error, "the signup is denied and the user is not created". The
   docs' own example blocks an OAuth provider's sign-ups.
2. **Invite flow.**
   1. The invite link opens the app with the raw token in the URL fragment. Before any sign-in,
      the app may call the Edge Function `invite-preview(token)`, which is rate-limited per IP and
      per token. It returns only the family's display name, the inviter's first name and the
      number of people, so the consent screens can explain whole-family visibility before
      anything is stored. Member names are shown only after joining (docs/design/mobile/consent.md).
   2. The app gets the Google ID token on the device, before any Supabase session exists, and
      calls the Edge Function `prepare-invite(token, google_id_token)`.
   3. That function verifies the Google token. It checks the invite: `token_hash` matches,
      `expires_at > now()`, `used_at is null`. If both pass, it writes an `invite_claims` row
      (verified email, invite id, valid for 10 minutes).
   4. The app then calls `signInWithIdToken`.
   5. The hook allows the new user only if an unexpired claim exists for that email.
   6. `redeem-invite` then creates the `accounts`, `memberships` and `consent_records` rows (the
      consent given on the screens before sign-in) and marks the invite used, in one transaction.

As a fallback, an auth user without an `accounts` row matches no RLS helper, so they see
nothing. The nightly job removes such users after 24 hours. Slice 2 proves the whole flow
end to end with a test (REQ-033). The claim step is our design, not a documented Supabase
pattern.

### Leaving (REQ-025) and handover (REQ-024)
`approve-leave` (owner only) runs in one transaction: create a new group with the leaver as
owner; move the leaver's own profile and the documents **on that profile** to it; documents the
leaver uploaded for other profiles stay (their `uploaded_by` is kept, which is the audit fact).
Handover sets `profiles.account_id` when the invited person redeems an invite with
`claim_profile_id`.

### Deleting and replacing documents (REQ-031, REQ-032)
Trash keeps everything for 30 days. Purge (after 30 days) deletes the stored object, pages and
pending and rejected values; confirmed and `auto_accepted` values stay (the latter still drawn as unverified) with `document_id = null`, `source_deleted = true`,
and a `source_summary` (date, type, lab) so trends still show them with the label. Replacing a
document sets `replaced_by` and does the same for the old document's confirmed and `auto_accepted` values.

### Size budget
Estimate for 15 people: ~5,000 documents x ~3 pages x ~4 KB text ≈ 60 MB of page text, plus a
`pg_trgm` GIN index for typo-tolerant search (REQ-012) of the same order, plus ~200,000 lab
values at ~300 bytes ≈ 60 MB. That is well under 0.5 GB with room for 10 years only if page text
is not duplicated; the storage-usage job (ADR-005) reports database size daily and alerts at 70%.
These are planning estimates, not measurements; slice 5 replaces them with measured sizes.

## Consequences
- All authorisation is testable with pgTAP alone; the UI only hides what RLS already denies.
- `SECURITY DEFINER` helpers are a sharp tool: each one gets a pgTAP test and a security review.
- Multi-group membership later (REQ-207) means dropping one unique index and changing
  `my_group_id()` to a set; policies keep their shape.

## Alternatives considered
- Per-document ACLs: rejected by the owner decision "access per profile, not per document".
- Authorisation in Edge Functions only: rejected; a leaked key or a forgotten check would expose
  data, and RLS is testable in isolation.

## Sources (all read 19 Dec 2026)
- Supabase RLS guide (`(select auth.uid())`, security definer helpers, FORCE RLS recursion note): https://supabase.com/docs/guides/database/postgres/row-level-security
- Before User Created hook (Free plan, Postgres function, rejection denies sign-up): https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- Supabase database functions / security definer: https://supabase.com/docs/guides/database/functions 
- pgTAP testing in Supabase: https://supabase.com/docs/guides/database/extensions/pgtap
- Postgres `pg_trgm`: https://www.postgresql.org/docs/current/pgtrgm.html (GIN `gin_trgm_ops` for `%` similarity)
- FHIR Observation: https://hl7.org/fhir/R4/observation.html (R4; R5 supersedes it)
