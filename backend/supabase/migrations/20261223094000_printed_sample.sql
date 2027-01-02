-- STORY-125, ADR-014 part 5: the sample the paper names at a row (blood, urine, stool, ...), as one fixed code, so that the same own name and unit in two samples are never one trend.
-- The app's own reading sends it with the value (packages/core/src/extraction/sample.ts). Forward-only and additive: one nullable column with no default (catalogue only), no backfill, no index, no
-- new UPDATE grant. Null: not known (a value from before, or from an installed app). As with wait_reason, the shape is checked here and not the list.
set lock_timeout = '5s';
alter table public.lab_values add column printed_sample text;
comment on column public.lab_values.printed_sample is 'The sample the report names at the row: a fixed code (none, blood, urine, unclear, ...). Null: not known.';
alter table public.lab_values add constraint lab_values_printed_sample_check check (coalesce(printed_sample, 'none') ~ '^[a-z][a-z_]{1,39}$') not valid;
alter table public.lab_values validate constraint lab_values_printed_sample_check;

-- ---------- a client's insert. The function of 20261223093000 with the shape of the code, and with the sample of a value that is typed in by hand.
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
  elsif new.own_test_name is not null then
    -- typed by hand: the sample is that of the rows the app read on the same page. Two samples there, or none read there in a report that has another sample than blood: unclear
    select case when count(distinct s) = 1 then min(s)
                when count(distinct s) > 1 or exists (select 1 from public.lab_values o where o.document_id = new.document_id and o.printed_sample not in ('none', 'blood')) then 'unclear' end
      into new.printed_sample
      from (select case v.printed_sample when 'none' then 'blood' else v.printed_sample end s from public.lab_values v
             where v.document_id = new.document_id and v.page_no = new.page_no and v.origin <> 'manual' and v.printed_sample is not null) t;
  end if;
  new.taken_on := (select d.doc_date from public.documents d where d.id = new.document_id);
  if new.value_normalised in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric) or new.ref_low in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     or new.ref_high in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
     -- the same data-sanity bound as the review guard (not a clinical range): below 1e15 and at most six decimals
     or abs(new.value_normalised) >= 1e15 or abs(new.ref_low) >= 1e15 or abs(new.ref_high) >= 1e15 or scale(new.value_normalised) > 6 or scale(new.ref_low) > 6 or scale(new.ref_high) > 6
     or new.raw_text ~ c_bad or new.value_original ~ c_bad or new.unit_original ~ c_bad or new.unit_normalised ~ c_bad or new.marker_code ~ c_bad or new.ref_range_text ~ c_bad or new.flag ~ c_bad
     or new.marker_code !~ '^[A-Za-z0-9_.-]{1,100}$'   -- the characters of a code, never words of a report; up to 100 of them, as the approved tests of STORY-108 and STORY-059 say for the upload and a direct write
     or char_length(new.printed_name) > 200 or char_length(new.printed_heading) > 200 or new.printed_name ~ c_bad or new.printed_heading ~ c_bad or new.wait_reason !~ '^[a-z][a-z_]{1,39}$' or new.printed_sample !~ '^[a-z][a-z_]{1,39}$'
     or (new.taken_on is not null and (new.taken_on < date '1900-01-01' or new.taken_on > current_date + 1)) then
    raise exception 'invalid_value' using errcode = 'P0001';
  end if;
  -- what the paper prints is cleaned and not refused: one soft hyphen must not stop an upload
  new.printed_name := app.without_unseen(new.printed_name);
  new.printed_heading := app.without_unseen(new.printed_heading);
  return new;
end
$$;
revoke all on function app.lab_values_client_checks() from public, anon, authenticated;

-- ---------- the names for Trends, now with the sample. A result type cannot be replaced, so the function is dropped and made again in the same transaction; it is not in use before this release.
drop function public.own_test_names(uuid);
create function public.own_test_names(p_profile uuid)
returns table (id uuid, own_test_name text, printed_sample text)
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
    select v.id, v.own_test_name, v.printed_sample from public.lab_values v
     where v.profile_id = p_profile and v.own_test_name is not null and v.verification_status in ('auto_accepted', 'confirmed')
     order by v.id;
end
$$;
revoke all on function public.own_test_names(uuid) from public, anon;
grant execute on function public.own_test_names(uuid) to authenticated;

-- ---------- a removal on request empties the two codes too: a sample (semen) or a reason (urea_no_range) still hints at what was erased (compliance, 1 Jan 2027). The function of 20261223091000 with two
-- columns more. A later column of lab_values that can say something of the value belongs here as well: STORY-125_erased_value.test.sql fails until it is here or on its list.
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
         wait_reason = null, printed_sample = null,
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
