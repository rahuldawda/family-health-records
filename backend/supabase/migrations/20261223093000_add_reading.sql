-- STORY-125, ADR-014 part 4: a value the app missed is typed in by hand, for a report that is already stored. `origin` is 'manual' and stays so: every screen says "Typed by hand".
-- Forward-only: one function added, one replaced, and one word more in the list of actions of change_history.
set lock_timeout = '5s';
alter table public.change_history drop constraint change_history_action_check;
alter table public.change_history add constraint change_history_action_check
  check (action in ('correct_reading', 'delete_reading', 'restore_reading', 'edit_report', 'delete_report', 'restore_report', 'recall_reading', 'add_reading')) not valid;
alter table public.change_history validate constraint change_history_action_check;

-- the insert policy is not changed: a client's own insert still takes 'parser' and 'gemini_nano' only, and only while the upload is open. The function of 20261223091000, which now lets the one
-- call below name an own test.
create or replace function app.lab_values_client_checks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  new.source_summary := null;
  if app.change_reason('lab_values', new.id, 'add_reading') is null then
    new.own_test_name := null;   -- only a person's save gives one
  end if;
  new.taken_on := (select d.doc_date from public.documents d where d.id = new.document_id);
  if new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric) or new.ref_low in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or new.ref_high in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- the same data-sanity bound as the review guard (not a clinical range): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or abs(new.ref_low) >= 1e15 or abs(new.ref_high) >= 1e15 or scale(new.value_normalised) > 6 or scale(new.ref_low) > 6 or scale(new.ref_high) > 6
     or new.raw_text ~ c_bad or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad or new.ref_range_text ~ c_bad or new.flag ~ c_bad
     or char_length(new.printed_name) > 200 or char_length(new.printed_heading) > 200 or new.printed_name ~ c_bad or new.printed_heading ~ c_bad or new.wait_reason !~ '^[a-z][a-z_]{1,39}$'
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_client_checks() from public, anon, authenticated;

-- ---------- the call. Who may: who may correct a value of that person. The id is the caller's, made once for what is typed, so that the same call sent again after a lost answer adds nothing twice.
-- A listed test (p_marker_code, with the number and unit the app worked out, as in correct_reading) or an own test (p_own_test_name; the server works the number out), never both.
create function public.add_reading(
  p_value_id uuid, p_document_id uuid, p_page_no integer, p_marker_code text, p_own_test_name text, p_value_original text, p_unit_original text, p_value_normalised numeric, p_unit_normalised text,
  p_ref_range_text text, p_ref_low numeric, p_ref_high numeric)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_doc    public.documents%rowtype;
  v_old    public.lab_values%rowtype;
  v_group  uuid;
  v_name   text := btrim(normalize(p_own_test_name, nfc));
  v_unit   text := btrim(coalesce(p_unit_original, ''));
  v_range  text := nullif(btrim(p_ref_range_text), '');
  v_number numeric := p_value_normalised;
  v_nunit  text := p_unit_normalised;
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_doc from public.documents d where d.id = p_document_id and d.status = 'ready' and d.deleted_at is null and app.can_write_profile(d.profile_id) for share;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_value_id is null then raise exception 'bad_request' using errcode = 'P0001'; end if;

  if (p_marker_code is null) = (v_name is null) or not app.marker_ok(p_marker_code) or (v_name is not null and not app.own_name_ok(v_name)) then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if char_length(v_unit) > 50 or v_unit ~ c_bad or char_length(p_unit_normalised) > 50 or p_unit_normalised ~ c_bad then raise exception 'invalid_unit' using errcode = 'P0001'; end if;
  if v_name is not null then
    v_number := app.typed_number(p_value_original);
    v_nunit := case when v_number is null then null else v_unit end;
  end if;
  if coalesce(app.blank(p_value_original), true) or char_length(p_value_original) > 100 or p_value_original ~ c_bad or v_number in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or abs(v_number) >= 1e15 or scale(v_number) > 6 then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  if not app.range_ok(v_range, p_ref_low, p_ref_high) then raise exception 'invalid_range' using errcode = 'P0001'; end if;
  if p_page_no is null or not exists (select 1 from public.document_pages g where g.document_id = v_doc.id and g.page_no = p_page_no) then
    raise exception 'invalid_page' using errcode = 'P0001';
  end if;

  select * into v_old from public.lab_values v where v.id = p_value_id;
  if found then
    -- the same call again, in everything that is stored: the value is there already. Any other value with this id is not the caller's to name.
    if v_old.document_id is distinct from v_doc.id then raise exception 'not_allowed' using errcode = '42501'; end if;
    if v_old.origin = 'manual' and v_old.version = 0 and v_old.verified_by = v_uid and v_old.value_original = p_value_original and v_old.unit_original = v_unit
       and v_old.marker_code is not distinct from p_marker_code and v_old.own_test_name is not distinct from v_name and v_old.ref_range_text is not distinct from v_range
       and v_old.value_normalised is not distinct from v_number and v_old.unit_normalised is not distinct from v_nunit and v_old.ref_low is not distinct from p_ref_low
       and v_old.ref_high is not distinct from p_ref_high and v_old.page_no = p_page_no then
      return v_old.version;
    end if;
    raise exception 'changed_meanwhile' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('doc_edit:' || v_uid::text, 'UTF8')), 600, 3600) then raise exception 'rate_limited' using errcode = 'P0001'; end if;

  perform set_config('app.change_reason', jsonb_build_object('table', 'lab_values', 'row', p_value_id, 'action', 'add_reading')::text, true);
  begin
    insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, marker_code, own_test_name, value_original, unit_original, value_normalised, unit_normalised,
                                   ref_range_text, ref_low, ref_high, origin, verification_status, verified_by, verified_at)
    values (p_value_id, v_doc.id, v_doc.profile_id, p_page_no, '', p_marker_code, v_name, p_value_original, v_unit, v_number, v_nunit, v_range, p_ref_low, p_ref_high, 'manual', 'confirmed', v_uid, now());
  exception when unique_violation then
    raise exception 'changed_meanwhile' using errcode = 'P0001';   -- the same call at the same moment: ask again and it is there
  end;
  perform set_config('app.change_reason', '', true);

  -- `before` is empty and not null: null means "removed on request" to every reader
  insert into public.change_history (profile_id, document_id, lab_value_id, action, before, after, actor_account_id)
  values (v_doc.profile_id, v_doc.id, p_value_id, 'add_reading', '{}'::jsonb,
          jsonb_build_object('value_original', p_value_original, 'unit_original', v_unit, 'value_normalised', v_number, 'unit_normalised', v_nunit, 'marker_code', p_marker_code, 'flag', null,
                             'verification_status', 'confirmed', 'doc_type', v_doc.doc_type, 'doc_date', v_doc.doc_date, 'own_test_name', v_name, 'ref_range_text', v_range, 'ref_low', p_ref_low, 'ref_high', p_ref_high),
          v_uid);
  select p.group_id into v_group from public.profiles p where p.id = v_doc.profile_id;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, v_uid, 'edit', v_doc.profile_id, v_doc.id);
  return 0;
end
$$;
revoke all on function public.add_reading(uuid, uuid, integer, text, text, text, text, numeric, text, text, numeric, numeric) from public, anon;
grant execute on function public.add_reading(uuid, uuid, integer, text, text, text, text, numeric, text, text, numeric, numeric) to authenticated;

reset lock_timeout;
