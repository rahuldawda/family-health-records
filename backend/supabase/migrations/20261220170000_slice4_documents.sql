-- Slice 4, PR S4-3: documents, document_pages and lab_values, with RLS that follows the role matrix (docs/PRD.md).
-- Forward-only; no earlier migration is edited. Design: docs/adr/ADR-003-addendum-slice4-documents.md.
-- Stories: STORY-057 AC1-4, STORY-058 (cells 1-11, 14-16 on the new tables), STORY-059 (upload cells 1-8, 18, 20), STORY-070 AC1, STORY-092 AC3.
--
-- Who may read: every member sees every row whose profile the member can read (the profiles SELECT policy, which already hides a managed adult
-- without live consent and a child without consent and approval from everyone but the creator and the owner). Policies ask the profiles table
-- (`profile_id in (select id from profiles)`), so a rule change on profiles changes these tables too, and the planner evaluates it once per query.
-- Who may write (INSERT only in this PR): owner and caregiver for any profile of the family, member for the own profile only, viewer never;
-- and only for a profile whose consent is live (a managed adult: managed_adult; a child: parental AND owner approval, STORY-092 AC3).
-- Updates (edit, confirm, trash) arrive with STORY-059 cells 9-17, STORY-060 and S4-8; deletes are made by SECURITY DEFINER functions (S4-8, S4-10).
--
-- Nothing here puts a name, a value, a file name or a hash into an error message or the activity log: the log gets ids and the action word.

-- ---------- documents (ADR-003, ADR-004). One row per stored file; the file itself is in R2 or B2 under `object_key`.
create table public.documents (
  id                  uuid primary key default gen_random_uuid(),
  -- restrict: a profile with documents cannot be deleted by accident; the delete flows (S4-5, S4-10) purge the files first, then the rows
  profile_id          uuid not null references public.profiles (id) on delete restrict,
  -- set null: STORY-057 edge case, the app shows "former member"; a delete path that must leave no trace deletes the activity entries first
  uploaded_by         uuid references public.accounts (id) on delete set null,
  doc_type            text not null default 'other'
                        check (doc_type in ('lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note',
                                            'vaccination', 'bill', 'insurance_policy', 'other')),
  doc_date            date,
  lab_or_hospital     text check (char_length(lab_or_hospital) <= 200),
  doctor              text check (char_length(doctor) <= 200),
  labels              text[] not null default '{}' check (cardinality(labels) <= 20 and char_length(array_to_string(labels, ' ')) <= 500),
  -- both are SHA-256 as 64 lower-case hex characters: of the stored optimised copy, and of the file as picked (REQ-006)
  sha256              text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  source_sha256       text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  mime_type           text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes          bigint not null check (size_bytes > 0),
  page_count          integer check (page_count >= 1),
  removed_page_count  integer not null default 0 check (removed_page_count >= 0),
  storage_provider    text not null default 'r2' check (storage_provider in ('r2', 'b2')),
  -- a random UUID: no name, date, type or profile id in the object key (ADR-004 decision 6). Unique, so one row cannot point at another's file.
  object_key          uuid not null default gen_random_uuid(),
  -- ADR-004 decision 2: `uploading` until complete-upload has checked the object, then `ready`. Clients can only insert `uploading`.
  status              text not null default 'uploading' check (status in ('uploading', 'ready')),
  -- 0 in the MVP; v1.1 widens the check (docs/adr/ADR-encryption-readiness.md). A negative value or any other number is rejected today (STORY-057 AC4).
  encryption_version  smallint not null default 0 constraint documents_encryption_version_check check (encryption_version = 0),
  is_handwritten      boolean not null default false,
  created_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  deleted_by          uuid references public.accounts (id) on delete set null,
  replaced_by         uuid references public.documents (id) on delete set null,
  constraint documents_object_key_key unique (object_key)
);
-- timeline per person, newest first (REQ-014); also serves every "documents of this profile" read and the restrict check on profiles
create index documents_profile_date_idx on public.documents (profile_id, doc_date desc);
-- duplicate check at upload (ADR-004 decision 2.4): same hash within the profile
create index documents_profile_sha256_idx on public.documents (profile_id, sha256);
create index documents_profile_source_sha256_idx on public.documents (profile_id, source_sha256);
-- nightly expire-uploads (ADR-004 decision 2.6): only the few rows still uploading
create index documents_uploading_idx on public.documents (created_at) where status = 'uploading';
-- the three set-null keys need an index or deleting an account or a document scans the table
create index documents_uploaded_by_idx on public.documents (uploaded_by) where uploaded_by is not null;
create index documents_deleted_by_idx on public.documents (deleted_by) where deleted_by is not null;
create index documents_replaced_by_idx on public.documents (replaced_by) where replaced_by is not null;

-- ---------- document_pages: the text of each page, for search on every device (REQ-012, OD-005). Health data.
create table public.document_pages (
  document_id    uuid not null references public.documents (id) on delete cascade,
  -- at most 1000 pages (security review M4); a longer document is several documents
  page_no        integer not null check (page_no between 1 and 1000),
  text           text not null default '' check (char_length(text) <= 200000),
  text_source    text not null default 'text_layer' check (text_source in ('text_layer', 'ocr')),
  ocr_confidence real check (ocr_confidence between 0 and 1),
  primary key (document_id, page_no)
);

-- ---------- lab_values: one extracted number with its source (REQ-008, REQ-032). Health data.
-- Maps to a FHIR Observation: marker_code (LOINC from the dictionary) = code, value_normalised and unit_normalised = valueQuantity,
-- ref_low and ref_high = referenceRange, flag = interpretation, taken_on = effectiveDateTime, verification_status = status.
create table public.lab_values (
  id                  uuid primary key default gen_random_uuid(),
  -- set null: a purged or replaced document keeps its confirmed values, labelled "source deleted" (REQ-032)
  document_id         uuid references public.documents (id) on delete set null,
  profile_id          uuid not null references public.profiles (id) on delete restrict,
  page_no             integer check (page_no between 1 and 1000),
  -- the source row on the page, normalised to 0..1: x, y, width, height
  bbox                real[] check (cardinality(bbox) = 4
                                    and bbox[1] between 0 and 1 and bbox[2] between 0 and 1 and bbox[3] between 0 and 1 and bbox[4] between 0 and 1),
  raw_text            text not null check (char_length(raw_text) <= 1000),
  marker_code         text check (char_length(marker_code) <= 100),
  value_original      text check (char_length(value_original) <= 100),
  unit_original       text check (char_length(unit_original) <= 50),
  value_normalised    numeric,
  unit_normalised     text check (char_length(unit_normalised) <= 50),
  ref_range_text      text check (char_length(ref_range_text) <= 200),
  ref_low             numeric,
  ref_high            numeric,
  flag                text check (char_length(flag) <= 20),
  confidence          real check (confidence between 0 and 1),
  origin              text not null default 'parser' check (origin in ('parser', 'gemini_nano', 'manual')),
  verification_status text not null default 'pending' check (verification_status in ('auto_accepted', 'pending', 'confirmed', 'rejected')),
  verified_by         uuid references public.accounts (id) on delete set null,
  verified_at         timestamptz,
  taken_on            date,
  source_deleted      boolean not null default false,
  -- at most 8 KB of text (security review M4)
  source_summary      jsonb check (octet_length(source_summary::text) <= 8192)
);
-- trends: one marker for one person over time (REQ-015)
create index lab_values_profile_marker_idx on public.lab_values (profile_id, marker_code, taken_on desc);
-- the review queue
create index lab_values_pending_idx on public.lab_values (profile_id) where verification_status = 'pending';
create index lab_values_document_idx on public.lab_values (document_id) where document_id is not null;
create index lab_values_verified_by_idx on public.lab_values (verified_by) where verified_by is not null;

-- ---------- privileges: Supabase hands every new table to anon, authenticated and service_role in full; take it all back, then give what is needed.
-- Clients read, and insert where a policy allows. UPDATE is granted to nobody but service_role, so an update of profile_id or uploaded_by by a client is
-- refused (STORY-057 AC3); only the leave and handover flows (service role) move a document. DELETE and TRUNCATE are granted to nobody: the purge is a
-- SECURITY DEFINER function (S4-8) that runs as the table owner.
revoke all on table public.documents, public.document_pages, public.lab_values from public, anon, authenticated, service_role;
grant select, insert on table public.documents, public.document_pages, public.lab_values to authenticated;
grant select, insert, update on table public.documents, public.document_pages, public.lab_values to service_role;

alter table public.documents enable row level security;
alter table public.documents force row level security;
alter table public.document_pages enable row level security;
alter table public.document_pages force row level security;
alter table public.lab_values enable row level security;
alter table public.lab_values force row level security;

-- ---------- who may write for a profile (the role matrix: "Upload, edit, confirm values, delete to trash")
-- True when the caller may add records for p_profile: the profile is in the caller's family; the caller is the owner or a caregiver (any profile) or a
-- member (the own profile only); a viewer never; and the person the profile is about has live consent: a profile with a login needs that account's
-- privacy_notice and family_visibility records live; a managed adult needs a live managed_adult record; a child needs a live parental record AND the
-- owner's approval (STORY-092 AC3). The consent branch is the one in app.managed_profile_visible, without its "creator and owner always see it" shortcut:
-- seeing a profile whose consent is withdrawn (to fix or remove it) is not a licence to add health data to it.
-- Answers false for a profile that does not exist or is in another family, never an error, so it cannot be used to probe other families.
create function app.can_write_profile(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case (select app.my_role())
             when 'owner' then true
             when 'caregiver' then true
             when 'member' then p.account_id = (select auth.uid())
             else false
           end
           and case
                 when p.account_id is not null then app.subject_has_consent(p.account_id)
                 else exists (select 1 from public.consent_records c
                               where c.subject_profile_id = p.id and c.kind = 'managed_adult' and c.withdrawn_at is null)
                   or (p.approved_at is not null and exists (select 1 from public.consent_records c
                               where c.subject_profile_id = p.id and c.kind = 'parental' and c.withdrawn_at is null))
               end
      from public.profiles p
     where p.id = p_profile and p.group_id = (select app.my_group_id())
  ), false)
$$;

-- True when the caller may add records to p_document: it exists, and the caller may write for its profile.
create function app.can_write_document(p_document uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select app.can_write_profile(d.profile_id) from public.documents d where d.id = p_document), false)
$$;

-- True when p_document is a document of p_profile. A value may name a document only of its own profile.
create function app.document_is_of_profile(p_document uuid, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.documents d
                  where d.id = p_document and d.profile_id = p_profile
                    -- the caller's family only (security review L14): it cannot be used to ask about another family's ids
                    and d.profile_id in (select p.id from public.profiles p where p.group_id = (select app.my_group_id())))
$$;

-- True when p_document is a document of p_profile that is still `uploading` (security review M3). Values may be added only to such a document: a finished
-- document cannot be changed by an insert. Who may add is decided by can_write_profile, so the role matrix applies (the owner may add to a caregiver's upload).
create function app.is_open_upload(p_document uuid, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.document_is_of_profile(p_document, p_profile)
     and exists (select 1 from public.documents d where d.id = p_document and d.status = 'uploading')
$$;

revoke all on function app.can_write_profile(uuid), app.can_write_document(uuid), app.document_is_of_profile(uuid, uuid), app.is_open_upload(uuid, uuid) from public, anon;
grant execute on function app.can_write_profile(uuid), app.can_write_document(uuid), app.document_is_of_profile(uuid, uuid), app.is_open_upload(uuid, uuid) to authenticated;

-- ---------- triggers on documents
-- Before insert, for a signed-in caller: the uploader is the caller, whatever the client sent (STORY-057 AC2); the clock is the server's; the object key is
-- a fresh random UUID, whatever the client sent (security review L13: the key is the capability to a file, so a client can never name one); and at most 50
-- documents an hour per account (M4, team lead 20 Dec 2026). With no signed-in caller (the service role, a migration) the values are kept as given.
-- The limit counts inserts that go through (a refused statement rolls its count back), and raises a fixed code with no row data. SECURITY DEFINER because the counter is service-role only.
create function app.documents_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is not null then
    if not public.rate_limit_hit(sha256(convert_to('doc_write:documents:' || v_uid::text, 'UTF8')), 50, 3600) then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
    new.uploaded_by := v_uid;
    new.created_at := now();
    new.object_key := gen_random_uuid();
  end if;
  return new;
end
$$;
revoke all on function app.documents_before_insert() from public, anon, authenticated;
create trigger documents_before_insert before insert on public.documents
  for each row execute function app.documents_before_insert();

-- The same hourly limit on pages (2,000) and values (5,000) per account, for signed-in callers only (security review M4).
create function app.write_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is not null and not public.rate_limit_hit(sha256(convert_to('doc_write:' || tg_table_name || ':' || v_uid::text, 'UTF8')),
                                                      case tg_table_name when 'document_pages' then 2000 else 5000 end, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.write_rate_limit() from public, anon, authenticated;
create trigger document_pages_rate_limit before insert on public.document_pages for each row execute function app.write_rate_limit();
create trigger lab_values_rate_limit before insert on public.lab_values for each row execute function app.write_rate_limit();

-- After insert: one `upload` entry, ids and the action word only (STORY-070 AC1), in the same transaction, so a failing log write fails the upload.
-- No FK from the entry to the document or the profile: the entry outlives a purged document (ADR-003 addendum, slice 3).
create function app.documents_log_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id)
  select p.group_id, new.uploaded_by, 'upload', new.profile_id, new.id
    from public.profiles p
   where p.id = new.profile_id;
  return null;
end
$$;
revoke all on function app.documents_log_upload() from public, anon, authenticated;
create trigger documents_log_upload after insert on public.documents
  for each row execute function app.documents_log_upload();

-- ---------- policies
-- documents: read what the profile policy lets the caller read; insert only for a profile the caller may write for, as a fresh `uploading` row
create policy documents_select_visible on public.documents
  for select to authenticated
  using (profile_id in (select p.id from public.profiles p));

create policy documents_insert_writer on public.documents
  for insert to authenticated
  with check (
    app.can_write_profile(profile_id)
    and uploaded_by = (select auth.uid())
    and status = 'uploading'
    and deleted_at is null and deleted_by is null and replaced_by is null
  );

-- document_pages: readable when the document is; insertable only into an `uploading` document of a profile the caller may write for (security review M3,
-- team lead decision 20 Dec 2026): an insert cannot add text to a finished (`ready`) document. The owner or a caregiver may add pages to a document that
-- someone else is uploading for a profile they may write for (the role matrix); the uploader need not be the caller.
create policy document_pages_select_visible on public.document_pages
  for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id));

create policy document_pages_insert_writer on public.document_pages
  for insert to authenticated
  with check (
    app.can_write_document(document_id)
    and exists (select 1 from public.documents d where d.id = document_id and d.status = 'uploading')
  );

-- lab_values: readable when the profile is. Insertable only into a document that is still `uploading`, for a profile the caller may write for (security
-- review M3; the uploader need not be the caller: the protected STORY-059 test has the owner add a value to a caregiver's upload). Values typed by hand (`manual`) are refused until STORY-060 gives them
-- a review step and a log entry (the smaller choice: no log trigger now). `auto_accepted` only from the parser; a Gemini Nano suggestion always
-- waits for review (REQ-010). `confirmed` and `rejected` are decided by the confirm flow (STORY-060), never at insert.
create policy lab_values_select_visible on public.lab_values
  for select to authenticated
  using (profile_id in (select p.id from public.profiles p));

create policy lab_values_insert_writer on public.lab_values
  for insert to authenticated
  with check (
    app.can_write_profile(profile_id)
    and origin in ('parser', 'gemini_nano')
    and (verification_status = 'pending' or (verification_status = 'auto_accepted' and origin = 'parser'))
    and verified_by is null and verified_at is null
    and source_deleted = false
    and document_id is not null
    and app.is_open_upload(document_id, profile_id)
  );
