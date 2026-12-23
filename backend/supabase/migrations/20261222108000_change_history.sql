-- STORY-113 and STORY-114, ADR-012 (OD-037; v1 = corrections, OD-039): a value in the charts changes only with a reason, and every change a person makes is written to an
-- append-only history. Deleting with a reason, restore and Trash are v1.1: the table already takes their actions, so adding them changes no stored row.
-- Forward-only. Refusals are fixed words; no error carries a value or a reason.

-- ---------- the history
create table public.change_history (
  id               uuid primary key default gen_random_uuid(),
  at               timestamptz not null default now(),
  profile_id       uuid not null references public.profiles (id) on delete cascade,   -- the history goes when the person goes
  document_id      uuid,                                                              -- no key: an entry outlives a purged report or value
  lab_value_id     uuid,
  action           text not null check (action in ('correct_reading', 'delete_reading', 'restore_reading', 'edit_report', 'delete_report', 'restore_report')),
  before           jsonb,
  after            jsonb,
  actor_account_id uuid references public.accounts (id) on delete set null,
  reason_code      text,
  reason           text,
  erased_at        timestamptz,
  erased_code      text check (erased_code in ('wrong_person', 'data_request', 'legal')),
  constraint change_history_reason_code_check check (action <> 'correct_reading' or reason_code is null or reason_code in ('read_wrong', 'typed_wrong', 'lab_corrected', 'other'))
);
create index change_history_profile_idx on public.change_history (profile_id, at desc);
alter table public.change_history enable row level security;
alter table public.change_history force row level security;
revoke all on table public.change_history from public, anon, authenticated, service_role;
grant select on table public.change_history to authenticated;
-- who sees the person sees the history (REQ-026): the rule of lab_values
create policy change_history_select_visible on public.change_history
  for select to authenticated
  using (profile_id in (select p.id from public.profiles p));

-- append-only against the table owner too (security H2): only the actor becoming null (account deleted), the erase function, and the delete that cascades from the person
create function app.change_history_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.profiles p where p.id = old.profile_id) then return old; end if;
  elsif current_setting('app.erasing', true) = old.id::text
     or (new.actor_account_id is null and to_jsonb(new) - 'actor_account_id' = to_jsonb(old) - 'actor_account_id') then
    return new;
  end if;
  raise exception 'append_only' using errcode = 'P0001';
end
$$;
revoke all on function app.change_history_guard() from public, anon, authenticated, service_role;
create trigger change_history_guard before update or delete on public.change_history for each row execute function app.change_history_guard();

-- the administrator's erase route: the content and the reason go; who, when, what kind and the ids stay
create function public.erase_change_entry(p_entry_id uuid, p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_done boolean;
begin
  if p_code is null or p_code not in ('wrong_person', 'data_request', 'legal') then raise exception 'bad_request' using errcode = 'P0001'; end if;
  perform set_config('app.erasing', coalesce(p_entry_id::text, ''), true);
  update public.change_history set before = null, after = null, reason_code = null, reason = null, erased_at = now(), erased_code = p_code where id = p_entry_id;
  v_done := found;
  perform set_config('app.erasing', '', true);
  return v_done;
end
$$;
revoke all on function public.erase_change_entry(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_change_entry(uuid, text) to service_role;

-- ---------- a removal on request (docs/ops/REMOVAL.md, security CH1 and CH2). v1 has no screen that removes a value: the administrator does it with these two, which run
-- with their owner's rights because the server role no longer writes the value columns. One call each: the value is emptied and EVERY history entry of it is erased,
-- also where the value or the report is already purged (the `after` of one entry is the `before` of the next, so none may stay). The empty row stays, `rejected`:
-- the purge deletes it with its report.
create function app.erase_values(p_value_ids uuid[], p_document_id uuid, p_profile_id uuid, p_code text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
  v_values integer;
begin
  update public.lab_values
     set verification_status = 'rejected', value_original = null, unit_original = null, value_normalised = null, unit_normalised = null, marker_code = null,
         ref_low = null, ref_high = null, ref_range_text = null, flag = null, confidence = null, bbox = null, raw_text = '', source_summary = null, taken_on = null,
         version = version + 1
   where id = any (p_value_ids) and profile_id = p_profile_id;
  get diagnostics v_values = row_count;
  for r in select h.id from public.change_history h
            where h.profile_id = p_profile_id and h.erased_at is null and (h.lab_value_id = any (p_value_ids) or h.document_id = p_document_id) loop
    perform public.erase_change_entry(r.id, p_code);
  end loop;
  return v_values;
end
$$;
revoke all on function app.erase_values(uuid[], uuid, uuid, text) from public, anon, authenticated, service_role;

create function public.erase_reading(p_value_id uuid, p_profile_id uuid, p_code text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_code is null or p_code not in ('wrong_person', 'data_request', 'legal') or p_value_id is null or p_profile_id is null then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  -- the ids belong together: the value, or what the history still holds of a purged one
  perform 1 from public.lab_values v where v.id = p_value_id and v.profile_id = p_profile_id for update;
  if not found and not exists (select 1 from public.change_history h where h.lab_value_id = p_value_id and h.profile_id = p_profile_id) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return app.erase_values(array[p_value_id], null, p_profile_id, p_code);
end
$$;
revoke all on function public.erase_reading(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.erase_reading(uuid, uuid, text) to service_role;

-- every value of one report, and every entry about the report or one of those values. Returns the number of value rows emptied.
create function public.erase_report_readings(p_document_id uuid, p_profile_id uuid, p_code text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_code is null or p_code not in ('wrong_person', 'data_request', 'legal') or p_document_id is null or p_profile_id is null then
    raise exception 'bad_request' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.documents d where d.id = p_document_id and d.profile_id = p_profile_id)
     and not exists (select 1 from public.change_history h where h.document_id = p_document_id and h.profile_id = p_profile_id) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform 1 from public.lab_values v where v.document_id = p_document_id and v.profile_id = p_profile_id for update;
  -- a value of a purged report has no report id any more: the history still says which ones were changed
  select coalesce(array_agg(x.id), '{}') into v_ids from (
    select v.id from public.lab_values v where v.document_id = p_document_id and v.profile_id = p_profile_id
    union
    select h.lab_value_id from public.change_history h where h.document_id = p_document_id and h.profile_id = p_profile_id and h.lab_value_id is not null) x;
  return app.erase_values(v_ids, p_document_id, p_profile_id, p_code);
end
$$;
revoke all on function public.erase_report_readings(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.erase_report_readings(uuid, uuid, text) to service_role;

-- ---------- the reason of ONE change (security H1): table, row and action travel with it, a guard compares all three, and the function clears it after its UPDATE.
-- Only definer functions set it; a client has no way to (PostgREST offers no set_config; graphql_public is no longer exposed).
create function app.change_reason(p_table text, p_row uuid, p_action text)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v jsonb := nullif(current_setting('app.change_reason', true), '')::jsonb;
begin
  if v->>'table' = p_table and v->>'row' = p_row::text and v->>'action' = p_action then return v; end if;
  return null;
end
$$;
revoke all on function app.change_reason(text, uuid, text) from public, anon, authenticated;

alter table public.lab_values add column version integer not null default 0;
alter table public.documents add column details_checked_at timestamptz;
-- reports that exist were checked at upload: a change to one needs a reason (security condition 3)
update public.documents set details_checked_at = created_at;
-- the column is named in the grant only so that a caller's write of it reaches the guard, which puts the stored value back
grant update (details_checked_at) on table public.documents to authenticated;

-- no way back to "Values to check" for a value that has left it, for any role
create function app.lab_values_never_back_to_pending()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.verification_status <> 'pending' and new.verification_status = 'pending' then
    raise exception 'invalid_transition' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_never_back_to_pending() from public, anon, authenticated;
create trigger lab_values_never_back_to_pending before update of verification_status on public.lab_values
  for each row execute function app.lab_values_never_back_to_pending();

-- the function of 20261222097000 with: a reason for a changed value that is in a chart; a correction through the function also where the report is in Trash or gone;
-- and the version. A value in the charts cannot be rejected: deleting with a reason is v1.1.
create or replace function app.lab_values_review_guard()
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
  v_number  boolean;
  v_bound   boolean;
  v_chart   boolean;
  c_digits constant text := '[+-]?[0-9]+(?:\.[0-9]+)?';
  c_plain constant text := '^\s*[+-]?[0-9]+(\.[0-9]+)?\s*$';
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if v_uid is null then
    return new;
  end if;
  new.version := old.version;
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

  v_chart := old.verification_status in ('auto_accepted', 'confirmed');
  v_bound := app.change_reason('lab_values', old.id, 'correct_reading') is not null;
  select exists (select 1 from public.documents d where d.id = old.document_id and d.status = 'ready' and d.deleted_at is null) into v_doc_ok;
  -- a value in the charts can be corrected through the function although its report is in Trash or gone; a waiting value stays tied to its report
  if not app.can_write_profile(old.profile_id) or (not (v_bound and v_chart) and (old.source_deleted or old.document_id is null or not v_doc_ok)) then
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
  -- security condition 2: taking a value out of the charts needs a reason too, and v1 has no route that carries one (`delete_reading` is v1.1), so it is refused.
  -- A waiting value is still set aside with no reason ("Not a test result").
  if v_chart and (new.verification_status = 'rejected' or (v_vals and not v_bound)) then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('doc_edit:' || v_uid::text, 'UTF8')), 600, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  -- the number changed: the printed one, compared as a number when both texts are plain numbers, or the normalised one with no change of unit or test to explain it
  if old.value_original ~ c_plain and new.value_original ~ c_plain then
    -- the digits are cut out: \s above also matches a no-break space, which a cast refuses with an error that quotes the value (security review F1)
    v_number := substring(old.value_original from c_digits)::numeric <> substring(new.value_original from c_digits)::numeric;
  else
    v_number := new.value_original is distinct from old.value_original;
  end if;
  v_number := v_number or (old.value_normalised is not null and new.value_normalised is distinct from old.value_normalised
                           and new.unit_original is not distinct from old.unit_original and new.unit_normalised is not distinct from old.unit_normalised
                           and new.marker_code is not distinct from old.marker_code);
  if v_number then
    new.flag := null;
  end if;
  new.version := old.version + 1;
  new.verified_by := v_uid;
  new.verified_at := now();
  return new;
end
$$;
revoke all on function app.lab_values_review_guard() from public, anon, authenticated;

-- one entry for each change of a value or rejection a signed-in person makes, in the same statement: no entry, no change
create function app.lab_values_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_reason jsonb := app.change_reason('lab_values', new.id, 'correct_reading');
  v_type   text;
  v_date   date;
begin
  if v_uid is null then return null; end if;
  -- the report's type and date stay readable in the entry after the report is gone (STORY-113 AC12)
  select d.doc_type, d.doc_date into v_type, v_date from public.documents d where d.id = old.document_id;
  insert into public.change_history (profile_id, document_id, lab_value_id, action, before, after, actor_account_id, reason_code, reason)
  values (new.profile_id, old.document_id, new.id, 'correct_reading',
          jsonb_build_object('value_original', old.value_original, 'unit_original', old.unit_original, 'value_normalised', old.value_normalised, 'unit_normalised', old.unit_normalised,
                             'marker_code', old.marker_code, 'flag', old.flag, 'verification_status', old.verification_status, 'doc_type', v_type, 'doc_date', v_date),
          jsonb_build_object('value_original', new.value_original, 'unit_original', new.unit_original, 'value_normalised', new.value_normalised, 'unit_normalised', new.unit_normalised,
                             'marker_code', new.marker_code, 'flag', new.flag, 'verification_status', new.verification_status, 'doc_type', v_type, 'doc_date', v_date),
          v_uid, v_reason->>'code', v_reason->>'reason');
  return null;
end
$$;
revoke all on function app.lab_values_history() from public, anon, authenticated;
create trigger lab_values_history after update of value_original, unit_original, value_normalised, unit_normalised, marker_code, verification_status on public.lab_values
  for each row when (old.value_original is distinct from new.value_original or old.unit_original is distinct from new.unit_original
                     or old.value_normalised is distinct from new.value_normalised or old.unit_normalised is distinct from new.unit_normalised
                     or old.marker_code is distinct from new.marker_code or (old.verification_status is distinct from new.verification_status and new.verification_status = 'rejected'))
  execute function app.lab_values_history();

-- ---------- the correction. The order: may this caller write for the person (a value that does not exist answers the same), has the row changed, the reason, the change.
create function public.correct_reading(
  p_value_id uuid, p_expected_version integer, p_value_original text, p_unit_original text, p_value_normalised numeric, p_unit_normalised text, p_marker_code text,
  p_reason_code text, p_reason text default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row     public.lab_values%rowtype;
  v_reason  text := nullif(btrim(normalize(p_reason, nfc)), '');
  v_version integer;
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
  -- characters that show nothing: a reason made only of them is none. The joiners stay allowed inside a text: Indian scripts use them.
  c_unseen constant text := '[\s\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]';
begin
  if (select auth.uid()) is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_row from public.lab_values v where v.id = p_value_id;
  if not found or not app.can_write_profile(v_row.profile_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_row from public.lab_values v where v.id = p_value_id for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if v_row.version is distinct from p_expected_version then raise exception 'changed_meanwhile' using errcode = 'P0001'; end if;

  if p_reason_code is not null and p_reason_code not in ('read_wrong', 'typed_wrong', 'lab_corrected', 'other') then raise exception 'invalid_reason' using errcode = 'P0001'; end if;
  if v_reason is not null and (v_reason ~ c_bad or char_length(v_reason) not between 3 and 200 or regexp_replace(v_reason, c_unseen, '', 'g') = '') then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;
  if (p_reason_code is null and v_row.verification_status <> 'pending') or (p_reason_code = 'other' and v_reason is null) then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  perform set_config('app.change_reason',
    jsonb_build_object('table', 'lab_values', 'row', p_value_id, 'action', 'correct_reading', 'code', p_reason_code, 'reason', v_reason)::text, true);
  update public.lab_values set value_original = p_value_original, unit_original = p_unit_original, value_normalised = p_value_normalised,
                               unit_normalised = p_unit_normalised, marker_code = p_marker_code, verification_status = 'confirmed'
   where id = p_value_id
  returning version into v_version;
  perform set_config('app.change_reason', '', true);
  return v_version;
end
$$;
revoke all on function public.correct_reading(uuid, integer, text, text, numeric, text, text, text, text) from public, anon;
grant execute on function public.correct_reading(uuid, integer, text, text, numeric, text, text, text, text) to authenticated;

-- ---------- a report's details: the first check needs no reason, a change after it does. The function of 20261222050000 with that and the mark.
-- No screen changes a checked report in v1, so there is no function that carries the reason yet (`edit_report` comes with that screen).
create or replace function app.documents_edit_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  -- the mark is the server's: a caller who writes only the mark is refused; beside a change of details the caller's value is dropped; once set nobody takes it away
  if v_uid is not null and new.details_checked_at is distinct from old.details_checked_at
     and new.doc_type is not distinct from old.doc_type and new.doc_date is not distinct from old.doc_date
     and new.lab_or_hospital is not distinct from old.lab_or_hospital and new.doctor is not distinct from old.doctor then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_uid is not null or new.details_checked_at is null then
    new.details_checked_at := old.details_checked_at;
  end if;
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
  if old.details_checked_at is not null and app.change_reason('documents', old.id, 'edit_report') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('doc_edit:' || v_uid::text, 'UTF8')), 600, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  new.details_checked_at := coalesce(old.details_checked_at, now());
  return new;
end
$$;
revoke all on function app.documents_edit_guard() from public, anon, authenticated;

-- ---------- the service role writes no reason-protected column (security condition 1): a table-wide UPDATE cannot be narrowed by revoking columns,
-- so it goes and every other column that exists now is given back
do $$
declare
  r record;
begin
  revoke update on table public.lab_values, public.documents from service_role;
  for r in
    select c.table_name, string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) as cols
      from information_schema.columns c
     where c.table_schema = 'public'
       and ((c.table_name = 'lab_values' and c.column_name not in ('value_original', 'unit_original', 'value_normalised', 'unit_normalised', 'marker_code', 'flag', 'verification_status', 'version'))
         or (c.table_name = 'documents' and c.column_name not in ('doc_type', 'doc_date', 'lab_or_hospital', 'doctor', 'details_checked_at')))
     group by c.table_name
  loop
    execute format('grant update (%s) on table public.%I to service_role', r.cols, r.table_name);
  end loop;
end
$$;
