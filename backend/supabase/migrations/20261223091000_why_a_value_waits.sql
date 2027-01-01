-- STORY-125, ADR-014 part 2: what a page that checks a whole report needs to know of each value: the test's name as printed, the heading above it, and a fixed code for why the value waits.
-- The app's own reading sends them with the value. Forward-only and additive: three nullable columns with no default (catalogue only), no backfill, no index, no new UPDATE grant.
-- Values from before, and from an installed app that does not send them, stay null: nothing is known of why they wait, and a screen counts them as doubtful.
-- Name and heading are health data, like raw_text. The code is a word of packages/core/src/extraction/wait-reason.ts: its shape is checked here and not the list, so that a new reason in the
-- reader never makes an upload fail.
set lock_timeout = '5s';
alter table public.lab_values add column printed_name text, add column printed_heading text, add column wait_reason text;
comment on column public.lab_values.printed_name is 'The name of the test as the app read it on the report. Health data. Null: not known.';
comment on column public.lab_values.printed_heading is 'The heading the row stands under, as printed ("Urine routine"). Health data. Null: none, or not known.';
comment on column public.lab_values.wait_reason is 'Why the app did not take the value by itself: a fixed code. Null: it did, or the value is from before this column.';
alter table public.lab_values add constraint lab_values_reading_check check (
  coalesce(char_length(printed_name), 0) <= 200 and coalesce(char_length(printed_heading), 0) <= 200 and coalesce(wait_reason, 'none') ~ '^[a-z][a-z_]{1,39}$') not valid;
alter table public.lab_values validate constraint lab_values_reading_check;

-- ---------- a client's insert: refused with the fixed word before the table's check could quote the row. The function of 20261223090000 with one condition more.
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
     or char_length(new.printed_name) > 200 or char_length(new.printed_heading) > 200 or new.printed_name ~ c_bad or new.printed_heading ~ c_bad or new.wait_reason !~ '^[a-z][a-z_]{1,39}$'
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.lab_values_client_checks() from public, anon, authenticated;

-- ---------- a removal on request clears them too. The function of 20261223090000 with two columns more.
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
     set verification_status = 'rejected', value_original = null, unit_original = null, value_normalised = null, unit_normalised = null, marker_code = null, own_test_name = null, printed_name = null, printed_heading = null,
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

reset lock_timeout;
