-- STORY-125, ADR-014 (owner, 1 Jan 2027): a person can save a value of a test that is not in the dictionary, under the name the report prints, and see it in Trends.
-- Forward-only and additive: one nullable column with no default (catalogue only), no backfill, no index. The name is health data: no error, log line or activity entry holds it.
set lock_timeout = '5s';   -- a busy table: fail cleanly and run again, rather than queue every reader behind this

alter table public.lab_values add column own_test_name text;
comment on column public.lab_values.own_test_name is 'The test as the report prints it, typed by a person, when the dictionary has no such test (FHIR code.text). Health data. Never with a marker_code.';
alter table public.lab_values add constraint lab_values_own_test_name_check check (
  own_test_name is null or (marker_code is null and char_length(own_test_name) between 1 and 100 and own_test_name = btrim(own_test_name)
                            and own_test_name !~ '[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\U0001D173-\U0001D17A\U000E0000-\U000E0FFF]')) not valid;
alter table public.lab_values validate constraint lab_values_own_test_name_check;
-- no UPDATE grant on it, for a client or the server role: save_own_test below is the one way in

-- ---------- a name without the characters that show nothing (security review L3): control and direction characters, line separators, soft hyphens, fillers, variation marks. The joiners U+200C and U+200D
-- stay: Indian scripts need them. The list is the one of the check above, and of packages/core/src/extraction/unseen.ts.
create function app.without_unseen(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$ select regexp_replace(p_text, '[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\U0001D173-\U0001D17A\U000E0000-\U000E0FFF]', '', 'g') $$;
revoke all on function app.without_unseen(text) from public, anon, authenticated;
-- a typed name that can be kept: refused as it is, never cleaned without a word. Not only spaces and joiners.
create function app.own_name_ok(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(char_length(p_name) between 1 and 100 and p_name = btrim(p_name) and p_name = app.without_unseen(p_name)
                  and regexp_replace(p_name, '[\s\u00A0\u1680\u2000-\u200D\u202F\u205F\u3000]', '', 'g') <> '', false)
$$;
revoke all on function app.own_name_ok(text) from public, anon, authenticated;
-- a result of which nothing can be seen is none (security review L5)
create function app.blank(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select regexp_replace(app.without_unseen(p_text), '[\s\u00A0\u1680\u2000-\u200D\u202F\u205F\u3000]', '', 'g') = '' $$;
revoke all on function app.blank(text) from public, anon, authenticated;
-- the code of a listed test (security review L2). Its form and not the list: the list is the app's dictionary, which the clinical reviewer approves and which grows with an app release. A copy here would
-- refuse every save of a newer app until the next migration, and two lists can differ. The form keeps words of a report out of the field; a code no app knows is drawn in no chart.
create function app.marker_ok(p_code text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p_code ~ '^[A-Za-z0-9_.-]{1,40}$' $$;
revoke all on function app.marker_ok(text) from public, anon, authenticated;

-- ---------- a client's insert (the app's own reading) carries no own name. The function of 20261222107000 with one line more.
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
  new.own_test_name := null;   -- only a person's save gives one
  new.taken_on := (select d.doc_date from public.documents d where d.id = new.document_id);
  if new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric) or new.ref_low in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or new.ref_high in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- the same data-sanity bound as the review guard (not a clinical range): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or abs(new.ref_low) >= 1e15 or abs(new.ref_high) >= 1e15 or scale(new.value_normalised) > 6 or scale(new.ref_low) > 6 or scale(new.ref_high) > 6
     or new.raw_text ~ c_bad or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad or new.ref_range_text ~ c_bad or new.flag ~ c_bad
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_client_checks() from public, anon, authenticated;

-- ---------- the review guard of 20261222108000: an own name and the printed range are content like the value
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
  -- a dictionary test and an own name never stand together
  if new.marker_code is not null then
    new.own_test_name := null;
  end if;
  v_vals := new.value_original is distinct from old.value_original or new.unit_original is distinct from old.unit_original
         or new.value_normalised is distinct from old.value_normalised or new.unit_normalised is distinct from old.unit_normalised
         or new.marker_code is distinct from old.marker_code or new.own_test_name is distinct from old.own_test_name
         or new.ref_range_text is distinct from old.ref_range_text or new.ref_low is distinct from old.ref_low or new.ref_high is distinct from old.ref_high;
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
  -- an own name, and a printed range, are written only by save_own_test
  if ((new.own_test_name is not null and new.own_test_name is distinct from old.own_test_name)
      or new.ref_range_text is distinct from old.ref_range_text or new.ref_low is distinct from old.ref_low or new.ref_high is distinct from old.ref_high) and not v_bound then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(new.value_original) > 100 or char_length(new.unit_original) > 50 or char_length(new.unit_normalised) > 50 or char_length(new.marker_code) > 100
     or new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- a data-sanity bound, not a clinical range (security review F1): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or scale(new.value_normalised) > 6
     or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad
     -- a direct write may be 100 long, as an approved test of STORY-059 says; through a function it has the form of every new code
     or (new.marker_code is distinct from old.marker_code and (new.marker_code !~ '^[A-Za-z0-9_.-]{1,100}$' or (v_bound and not app.marker_ok(new.marker_code))))
     or (new.value_original is distinct from old.value_original and app.blank(new.value_original))
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  -- security condition 2: taking a value out of the charts needs a reason too, and v1 has no route that carries one (`delete_reading` is v1.1), so it is refused.
  -- A waiting value is still set aside with no reason ("Not a test result").
  if v_chart and (new.verification_status = 'rejected' or (v_vals and not v_bound)) then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  -- a value under an own name is changed by save_own_test alone, which works the number out from the text: correct_reading would take the caller's (security review L4). It can still give the value a listed test.
  if v_vals and new.own_test_name is not null and app.change_reason('lab_values', old.id, 'correct_reading')->>'own' is distinct from 'true' then
    raise exception 'not_allowed' using errcode = '42501';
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
                           and new.marker_code is not distinct from old.marker_code and new.own_test_name is not distinct from old.own_test_name);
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

-- ---------- the history of 20261222108000. The new keys are there only when an own name or the range is involved.
create or replace function app.lab_values_history()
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
  v_own    boolean := old.own_test_name is not null or new.own_test_name is not null or old.ref_range_text is distinct from new.ref_range_text
                      or old.ref_low is distinct from new.ref_low or old.ref_high is distinct from new.ref_high;
begin
  if v_uid is null then return null; end if;
  -- the report's type and date stay readable in the entry after the report is gone (STORY-113 AC12)
  select d.doc_type, d.doc_date into v_type, v_date from public.documents d where d.id = old.document_id;
  insert into public.change_history (profile_id, document_id, lab_value_id, action, before, after, actor_account_id, reason_code, reason)
  values (new.profile_id, old.document_id, new.id, 'correct_reading',
          jsonb_build_object('value_original', old.value_original, 'unit_original', old.unit_original, 'value_normalised', old.value_normalised, 'unit_normalised', old.unit_normalised,
                             'marker_code', old.marker_code, 'flag', old.flag, 'verification_status', old.verification_status, 'doc_type', v_type, 'doc_date', v_date)
            || case when v_own then jsonb_build_object('own_test_name', old.own_test_name, 'ref_range_text', old.ref_range_text, 'ref_low', old.ref_low, 'ref_high', old.ref_high) else '{}'::jsonb end,
          jsonb_build_object('value_original', new.value_original, 'unit_original', new.unit_original, 'value_normalised', new.value_normalised, 'unit_normalised', new.unit_normalised,
                             'marker_code', new.marker_code, 'flag', new.flag, 'verification_status', new.verification_status, 'doc_type', v_type, 'doc_date', v_date)
            || case when v_own then jsonb_build_object('own_test_name', new.own_test_name, 'ref_range_text', new.ref_range_text, 'ref_low', new.ref_low, 'ref_high', new.ref_high) else '{}'::jsonb end,
          v_uid, v_reason->>'code', v_reason->>'reason');
  return null;
end
$$;
revoke all on function app.lab_values_history() from public, anon, authenticated;
drop trigger lab_values_history on public.lab_values;
create trigger lab_values_history after update of value_original, unit_original, value_normalised, unit_normalised, marker_code, own_test_name, ref_range_text, ref_low, ref_high, verification_status
  on public.lab_values
  for each row when (old.value_original is distinct from new.value_original or old.unit_original is distinct from new.unit_original
                     or old.value_normalised is distinct from new.value_normalised or old.unit_normalised is distinct from new.unit_normalised
                     or old.marker_code is distinct from new.marker_code or old.own_test_name is distinct from new.own_test_name
                     or old.ref_range_text is distinct from new.ref_range_text or old.ref_low is distinct from new.ref_low or old.ref_high is distinct from new.ref_high
                     or (old.verification_status is distinct from new.verification_status and new.verification_status = 'rejected'))
  execute function app.lab_values_history();

-- ---------- the activity entries of 20261222050000 (ids and a word only)
create or replace function app.lab_values_review_effects()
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
     or new.marker_code is distinct from old.marker_code or new.own_test_name is distinct from old.own_test_name
     or new.ref_range_text is distinct from old.ref_range_text or new.ref_low is distinct from old.ref_low or new.ref_high is distinct from old.ref_high then
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, v_uid, 'edit', new.profile_id, new.document_id);
  end if;
  if new.verification_status is distinct from old.verification_status then
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, document_id) values (v_group, v_uid, 'confirm', new.profile_id, new.document_id);
  end if;
  return null;
end
$$;
revoke all on function app.lab_values_review_effects() from public, anon, authenticated;
drop trigger lab_values_review_effects on public.lab_values;
create trigger lab_values_review_effects after update of value_original, unit_original, value_normalised, unit_normalised, marker_code, own_test_name, ref_range_text, ref_low, ref_high, verification_status
  on public.lab_values
  for each row when (old.value_original is distinct from new.value_original or old.unit_original is distinct from new.unit_original
                     or old.value_normalised is distinct from new.value_normalised or old.unit_normalised is distinct from new.unit_normalised
                     or old.marker_code is distinct from new.marker_code or old.own_test_name is distinct from new.own_test_name
                     or old.ref_range_text is distinct from new.ref_range_text or old.ref_low is distinct from new.ref_low or old.ref_high is distinct from new.ref_high
                     or old.verification_status is distinct from new.verification_status)
  execute function app.lab_values_review_effects();

-- ---------- a removal on request clears the name too. The function of 20261222108000 with one column more.
create or replace function app.erase_values(p_value_ids uuid[], p_document_id uuid, p_profile_id uuid, p_code text)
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
     set verification_status = 'rejected', value_original = null, unit_original = null, value_normalised = null, unit_normalised = null, marker_code = null, own_test_name = null,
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

-- ---------- a printed range as a person types it: at most 200 characters, limits only with a text, in order, inside the sanity bound of every number here
create function app.range_ok(p_text text, p_low numeric, p_high numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not coalesce(char_length(p_text) > 200 or p_text ~ '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]' or (p_text is null and (p_low is not null or p_high is not null)) or p_low > p_high
     or p_low in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric) or p_high in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or abs(p_low) >= 1e15 or abs(p_high) >= 1e15 or scale(p_low) > 6 or scale(p_high) > 6, false)
$$;
revoke all on function app.range_ok(text, numeric, numeric) from public, anon, authenticated;

-- ---------- a result as a person types it, for an own test: the number it is (null for a sign and number, and for words), or a refusal
create function app.typed_number(p_value text)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  -- the numbers the report parser reads (packages/core/src/extraction/parse.ts NUM): western or Indian grouping, or none
  c_num constant text := '(?:[1-9][0-9]{0,2}(?:,[0-9]{3})+(?:\.[0-9]+)?|[1-9][0-9]?(?:,[0-9]{2})+,[0-9]{3}(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?|\.[0-9]+)';
begin
  if p_value is null or char_length(p_value) > 100 or p_value ~ '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]' then raise exception 'invalid_value' using errcode = 'P0001'; end if;
  if p_value ~ ('^-?' || c_num || '$') then return replace(p_value, ',', '')::numeric; end if;
  -- kept without a number, as everywhere: a sign and a number; a range of counts ("2-4"); a graded "2+"; words ("Absent"), which hold no digit
  if p_value ~ ('^(?:<=|>=|[<>\u2264\u2265]) ?' || c_num || '$') or p_value ~ '^[0-9]+(?:\.[0-9]+)? ?- ?[0-9]+(?:\.[0-9]+)?$' or p_value ~ '^[0-9]\+$'
     or (p_value !~ '[0-9]' and p_value = btrim(p_value) and p_value ~ '[[:alpha:]+]') then
    return null;
  end if;
  raise exception 'invalid_value' using errcode = 'P0001';
end
$$;
revoke all on function app.typed_number(text) from public, anon, authenticated;

-- ---------- the save, for a waiting value (no reason) and for one in the charts (version and reason, the rules and the order of correct_reading)
create function public.save_own_test(
  p_value_id uuid, p_expected_version integer, p_own_test_name text, p_value_original text, p_unit_original text,
  p_ref_range_text text, p_ref_low numeric, p_ref_high numeric, p_reason_code text default null, p_reason text default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row     public.lab_values%rowtype;
  v_reason  text := nullif(btrim(normalize(p_reason, nfc)), '');
  v_name    text := btrim(normalize(p_own_test_name, nfc));
  v_unit    text := btrim(coalesce(p_unit_original, ''));
  v_range   text := nullif(btrim(p_ref_range_text), '');
  v_number  numeric;
  v_version integer;
  c_bad constant text := '[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]';
  c_unseen constant text := '[\s\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]';
begin
  if (select auth.uid()) is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_row from public.lab_values v where v.id = p_value_id;
  if not found or not app.can_write_profile(v_row.profile_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_row from public.lab_values v where v.id = p_value_id for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- a waiting value may be saved without a version, as the review's other answers are; a second save then finds it confirmed
  if v_row.version is distinct from p_expected_version and not (p_expected_version is null and v_row.verification_status = 'pending') then
    raise exception 'changed_meanwhile' using errcode = 'P0001';
  end if;

  if p_reason_code is not null and p_reason_code not in ('read_wrong', 'typed_wrong', 'lab_corrected', 'other') then raise exception 'invalid_reason' using errcode = 'P0001'; end if;
  if v_reason is not null and (v_reason ~ c_bad or char_length(v_reason) not between 3 and 200 or regexp_replace(v_reason, c_unseen, '', 'g') = '') then
    raise exception 'invalid_reason' using errcode = 'P0001';
  end if;
  if (p_reason_code is null and v_row.verification_status <> 'pending') or (p_reason_code = 'other' and v_reason is null) then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  if not app.own_name_ok(v_name) then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  v_number := app.typed_number(p_value_original);
  if char_length(v_unit) > 50 or v_unit ~ c_bad then raise exception 'invalid_unit' using errcode = 'P0001'; end if;
  if not app.range_ok(v_range, p_ref_low, p_ref_high) then raise exception 'invalid_range' using errcode = 'P0001'; end if;

  perform set_config('app.change_reason',
    jsonb_build_object('table', 'lab_values', 'row', p_value_id, 'action', 'correct_reading', 'own', true, 'code', p_reason_code, 'reason', v_reason)::text, true);
  -- the guard checks the state, the report and the rate; nothing is converted
  update public.lab_values set own_test_name = v_name, marker_code = null, value_original = p_value_original, unit_original = v_unit, value_normalised = v_number,
                               unit_normalised = case when v_number is null then null else v_unit end, ref_range_text = v_range, ref_low = p_ref_low, ref_high = p_ref_high,
                               verification_status = 'confirmed'
   where id = p_value_id
  returning version into v_version;
  perform set_config('app.change_reason', '', true);
  return v_version;
end
$$;
revoke all on function public.save_own_test(uuid, integer, text, text, text, text, numeric, numeric, text, text) from public, anon;
grant execute on function public.save_own_test(uuid, integer, text, text, text, text, numeric, numeric, text, text) to authenticated;

-- ---------- the names for Trends. chart_values keeps its pinned columns and returns these values with no marker; the client joins the two by id.
create function public.own_test_names(p_profile uuid)
returns table (id uuid, own_test_name text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_profile is null or not (select app.profile_records_live(p_profile)) then
    return;
  end if;
  return query
    select v.id, v.own_test_name from public.lab_values v
     where v.profile_id = p_profile and v.own_test_name is not null and v.verification_status in ('auto_accepted', 'confirmed')
     order by v.id;
end
$$;
revoke all on function public.own_test_names(uuid) from public, anon;
grant execute on function public.own_test_names(uuid) to authenticated;

reset lock_timeout;
