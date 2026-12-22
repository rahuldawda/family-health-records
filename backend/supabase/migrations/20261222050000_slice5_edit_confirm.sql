-- Slice 5, S5-A10: edit and confirm, in the database (STORY-059 cells 9-17, 19, 21; STORY-060 cells 1-8, 17, 19, 21; STORY-070 AC4; STORY-014 AC6; STORY-008 AC5; STORY-015 AC1; TL-1, TL-4).
-- Forward-only. Contract: docs/security/S5-A10-plan.md section 2 and docs/testing/s5/S5-A10.md.
-- Rules live in BEFORE UPDATE triggers, not in policies: permissive policies combine with OR and column grants are per role, so a new grant is usable through ANY update policy
-- (P-M2). `documents` keeps its ONE update policy (S4-8's `documents_update_trash_restore`, the matrix expression); `lab_values` gets one.
-- Every refusal is a fixed word (SQLSTATE 42501 `not_allowed` or `invalid_transition`; P0001 `invalid_*` or `rate_limited`): no name, value or id in any message.
-- With no signed-in caller (service role, a migration, a definer function run by the job) the guards and the log triggers do nothing, as in S4-8.

-- ---------- TL-4, first: count the rows that would break the new check and stop; never rewrite health data.
do $$
begin
  if exists (select 1 from public.lab_values where not (source_deleted or (document_id is not null and page_no is not null))) then
    raise exception 'values_without_source' using errcode = 'P0001';
  end if;
end
$$;
alter table public.lab_values add constraint lab_values_source_required check (source_deleted or (document_id is not null and page_no is not null));

-- ---------- grants: exactly these columns (security plan 2.2). `labels` and `is_handwritten` are system facts, set at insert only (team lead, PR #103). taken_on follows doc_date by trigger.
grant update (doc_type, doc_date, lab_or_hospital, doctor) on table public.documents to authenticated;
grant update (value_original, unit_original, value_normalised, unit_normalised, marker_code, verification_status) on table public.lab_values to authenticated;

create policy lab_values_update_writer on public.lab_values
  for update to authenticated
  using (app.can_write_profile(profile_id))
  with check (app.can_write_profile(profile_id));

-- ---------- P-M1: the server switch for `auto_accepted` values. Off by default; the team lead turns it on together with the O1 floors (service role only).
create table app.settings (
  singleton           boolean primary key default true check (singleton),
  auto_accept_enabled boolean not null default false
);
insert into app.settings default values;
alter table app.settings enable row level security;
alter table app.settings force row level security;
revoke all on table app.settings from public, anon, authenticated, service_role;
grant select, update on table app.settings to service_role;
grant usage on schema app to service_role;

create function app.auto_accept_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select coalesce((select s.auto_accept_enabled from app.settings s), false) $$;
revoke all on function app.auto_accept_enabled() from public, anon;
grant execute on function app.auto_accept_enabled() to authenticated;

drop policy lab_values_insert_writer on public.lab_values;
create policy lab_values_insert_writer on public.lab_values
  for insert to authenticated
  with check (
    app.can_write_profile(profile_id)
    and origin in ('parser', 'gemini_nano')
    and (verification_status = 'pending' or (verification_status = 'auto_accepted' and origin = 'parser' and app.auto_accept_enabled()))
    and verified_by is null and verified_at is null
    and source_deleted = false
    and document_id is not null
    and app.is_open_upload(document_id, profile_id)
  );

-- ---------- documents: the edit guard. Sorts BEFORE documents_trash_guard (name order) and neither writes the other's columns.
-- Rate limit: edits and confirms share ONE hourly limit per account, 600 (each writes a log entry kept 12 months; the largest golden fixture holds 13 values, a long real report a few
-- dozen, so one person reviewing one big report does not reach it). Counted after the permission and field checks, so a refused attempt uses nothing.
create function app.documents_edit_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if v_uid is null
     or (new.doc_type is not distinct from old.doc_type and new.doc_date is not distinct from old.doc_date
         and new.lab_or_hospital is not distinct from old.lab_or_hospital and new.doctor is not distinct from old.doctor) then
    return new;
  end if;
  if old.status <> 'ready' or old.deleted_at is not null or new.deleted_at is distinct from old.deleted_at
     or not app.can_write_profile(old.profile_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if new.doc_type is null or new.doc_type not in ('lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other') then
    raise exception 'invalid_doc_type' using errcode = 'P0001';
  end if;
  if new.doc_date is not null and (new.doc_date < date '1900-01-01' or new.doc_date > current_date + 1) then
    raise exception 'invalid_doc_date' using errcode = 'P0001';
  end if;
  if new.lab_or_hospital is distinct from old.lab_or_hospital then
    new.lab_or_hospital := nullif(btrim(normalize(new.lab_or_hospital, nfc)), '');
    if new.lab_or_hospital is not null and (char_length(new.lab_or_hospital) > 200 or new.lab_or_hospital ~ c_bad) then
      raise exception 'invalid_lab' using errcode = 'P0001';
    end if;
  end if;
  if new.doctor is distinct from old.doctor then
    new.doctor := nullif(btrim(normalize(new.doctor, nfc)), '');
    if new.doctor is not null and (char_length(new.doctor) > 200 or new.doctor ~ c_bad) then
      raise exception 'invalid_doctor' using errcode = 'P0001';
    end if;
  end if;
  -- normalising may leave nothing changed: that is a no-op, it is not counted and not logged
  if new.doc_type is not distinct from old.doc_type and new.doc_date is not distinct from old.doc_date
     and new.lab_or_hospital is not distinct from old.lab_or_hospital and new.doctor is not distinct from old.doctor then
    return new;
  end if;
  if not public.rate_limit_hit(sha256(convert_to('doc_edit:' || v_uid::text, 'UTF8')), 600, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.documents_edit_guard() from public, anon, authenticated;
create trigger documents_a_edit_guard before update on public.documents
  for each row execute function app.documents_edit_guard();

-- the log (one `edit` per row whose metadata changed: ids and the word only) and `taken_on` following `doc_date`, in the same statement. A failing log write fails the UPDATE.
create function app.documents_edit_effects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
begin
  if new.doc_date is distinct from old.doc_date then
    update public.lab_values set taken_on = new.doc_date where document_id = new.id and taken_on is distinct from new.doc_date;
  end if;
  if (select auth.uid()) is not null then
    select p.group_id into v_group from public.profiles p where p.id = new.profile_id;
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id)
    values (v_group, (select auth.uid()), 'edit', new.profile_id, new.id);
  end if;
  return null;
end
$$;
revoke all on function app.documents_edit_effects() from public, anon, authenticated;
create trigger documents_edit_effects after update of doc_type, doc_date, lab_or_hospital, doctor on public.documents
  for each row when (old.doc_type is distinct from new.doc_type or old.doc_date is distinct from new.doc_date
                     or old.lab_or_hospital is distinct from new.lab_or_hospital or old.doctor is distinct from new.doctor)
  execute function app.documents_edit_effects();

-- ---------- lab_values: the review guard. Transitions (from -> to): pending -> confirmed | rejected; auto_accepted -> confirmed | rejected; confirmed -> confirmed (an edit: a value
-- column must differ). Everything else is `invalid_transition`. The value columns may change only when the row ends `confirmed` (an edit is always a confirmation, STORY-014 AC2).
-- A no-op update (nothing differs) is refused as `invalid_transition`: a confirm that changes nothing is not logged and not counted.
-- Updates that touch none of the granted columns (taken_on following doc_date, source_deleted at trash and restore, the purge) are not a client's: they pass untouched.
create function app.lab_values_review_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_vals    boolean;
  v_status  boolean;
  v_doc_ok  boolean;
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if v_uid is null then
    return new;
  end if;
  v_vals := new.value_original is distinct from old.value_original or new.unit_original is distinct from old.unit_original
         or new.value_normalised is distinct from old.value_normalised or new.unit_normalised is distinct from old.unit_normalised
         or new.marker_code is distinct from old.marker_code;
  v_status := new.verification_status is distinct from old.verification_status;
  if new.verification_status is null then
    raise exception 'invalid_transition' using errcode = '42501';
  end if;
  if not v_vals and not v_status then
    if new is not distinct from old then
      -- a client that sent the row as it is
      if old.source_deleted or old.document_id is null or not app.can_write_profile(old.profile_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
      raise exception 'invalid_transition' using errcode = '42501';
    end if;
    if new.taken_on is distinct from old.taken_on and new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1) then
      raise exception 'invalid_value' using errcode = 'P0001';
    end if;
    return new;
  end if;

  select exists (select 1 from public.documents d where d.id = old.document_id and d.status = 'ready' and d.deleted_at is null) into v_doc_ok;
  if old.source_deleted or old.document_id is null or not v_doc_ok or not app.can_write_profile(old.profile_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not ((old.verification_status in ('pending', 'auto_accepted') and new.verification_status in ('confirmed', 'rejected'))
          or (old.verification_status = 'confirmed' and new.verification_status = 'confirmed' and v_vals))
     or (v_vals and new.verification_status <> 'confirmed')
     or (new.verification_status = 'rejected' and v_vals) then
    raise exception 'invalid_transition' using errcode = '42501';
  end if;
  if char_length(new.value_original) > 100 or char_length(new.unit_original) > 50 or char_length(new.unit_normalised) > 50 or char_length(new.marker_code) > 100
     or new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- a data-sanity bound, not a clinical range (security review F1): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or scale(new.value_normalised) > 6
     or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('doc_edit:' || v_uid::text, 'UTF8')), 600, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  new.verified_by := v_uid;
  new.verified_at := now();
  return new;
end
$$;
revoke all on function app.lab_values_review_guard() from public, anon, authenticated;
create trigger lab_values_review_guard before update on public.lab_values
  for each row execute function app.lab_values_review_guard();

-- the log: one `edit` when a value column changed, one `confirm` when the status became confirmed or rejected (a save that does both writes both). Ids and the word only.
create function app.lab_values_review_effects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_group uuid;
begin
  if v_uid is null then
    return null;
  end if;
  select p.group_id into v_group from public.profiles p where p.id = new.profile_id;
  if new.value_original is distinct from old.value_original or new.unit_original is distinct from old.unit_original
     or new.value_normalised is distinct from old.value_normalised or new.unit_normalised is distinct from old.unit_normalised
     or new.marker_code is distinct from old.marker_code then
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, v_uid, 'edit', new.profile_id, new.document_id);
  end if;
  if new.verification_status is distinct from old.verification_status then
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, v_uid, 'confirm', new.profile_id, new.document_id);
  end if;
  return null;
end
$$;
revoke all on function app.lab_values_review_effects() from public, anon, authenticated;
create trigger lab_values_review_effects after update of value_original, unit_original, value_normalised, unit_normalised, marker_code, verification_status on public.lab_values
  for each row when (old.value_original is distinct from new.value_original or old.unit_original is distinct from new.unit_original
                     or old.value_normalised is distinct from new.value_normalised or old.unit_normalised is distinct from new.unit_normalised
                     or old.marker_code is distinct from new.marker_code or old.verification_status is distinct from new.verification_status)
  execute function app.lab_values_review_effects();
