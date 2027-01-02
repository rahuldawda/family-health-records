-- STORY-125, compliance review of 1 Jan 2027: after a removal on request nothing in the row hints at what was erased: not the own name, the printed name and heading, the reason or the sample. Every way a
-- value is emptied or deleted is tried: one value, a whole report, a value whose report was purged, the purge itself, a withdrawn consent, a deleted person. Synthetic data only; the names are invented.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

-- a value with every column filled that can be
create function pg_temp.full_row(n int, p_doc text, p_status text, p_own boolean default false) returns void language plpgsql as $f$
begin
  perform pg_temp.mk(n, p_doc, p_status);
  update public.lab_values set bbox = array[0.1, 0.2, 0.3, 0.02]::real[], raw_text = 'Canary row', value_original = '12', unit_original = 'zz/mL', value_normalised = 12, unit_normalised = 'zz/mL',
         ref_range_text = '1 - 20', ref_low = 1, ref_high = 20, flag = 'H', confidence = 0.5, taken_on = date '2026-01-10', source_summary = '{"lab": "Canary lab"}',
         marker_code = case when p_own then null else 'CHOL' end, own_test_name = case when p_own then 'Canary Index' end,
         printed_name = 'Canary Index', printed_heading = 'Canary panel', wait_reason = 'urea_no_range', printed_sample = 'semen'
   where id = pg_temp.vid(n);
end $f$;
-- the columns that hold something. All that may stay: ids, the page number, who set it aside and when, how it came in, and the counters
create function pg_temp.kept(n int) returns text language sql as $f$
  select coalesce(string_agg(k, ',' order by k), 'nothing') from public.lab_values v, jsonb_each_text(to_jsonb(v)) e (k, x)
   where v.id = pg_temp.vid(n) and x is not null and x <> ''
     and k not in ('id', 'document_id', 'profile_id', 'page_no', 'origin', 'verification_status', 'verified_by', 'verified_at', 'source_deleted', 'version') $f$;
create function pg_temp.erase(p_call text) returns text language plpgsql as $f$
declare r text;
begin set local role service_role; execute 'select ' || p_call into r; reset role; return r; end $f$;

select pg_temp.full_row(1, 'd3', 'pending'), pg_temp.full_row(2, 'd3', 'confirmed', true), pg_temp.full_row(3, 'd3', 'auto_accepted'), pg_temp.full_row(4, 'd3', 'rejected'), pg_temp.full_row(5, 'd3', 'confirmed', true);
select is(pg_temp.kept(2), 'bbox,confidence,flag,own_test_name,printed_heading,printed_name,printed_sample,raw_text,ref_high,ref_low,ref_range_text,source_summary,taken_on,unit_normalised,unit_original,value_normalised,value_original,wait_reason',
  '(setup) a value holds all of these; a new column of lab_values shows up here, and is then either emptied by app.erase_values or named as one that may stay');

-- ---------- one value
select is(pg_temp.erase(format('public.erase_reading(%L, %L, ''data_request'')', pg_temp.vid(n), pg_temp.id('c7'))) || ' ' || pg_temp.kept(n), '1 nothing', 'STORY-125 erase_reading leaves no name, heading, reason or sample: ' || l)
  from (values (1, 'a waiting value'), (2, 'an own test in the charts'), (3, 'a value the app took'), (4, 'one set aside as "not a test result"')) t (n, l);
select is(pg_temp.kept(5) like '%printed_sample%', true, 'STORY-125 the next value of the report is not touched');
-- a value typed in by hand takes its sample from the rows of its page: an erased one gives none
select is((select count(*) from public.lab_values where document_id = pg_temp.id('d3') and printed_sample = 'semen'), 1::bigint, 'STORY-125 an erased value no longer says the sample of its page');

-- ---------- a typed value, with its history entry
select is(pg_temp.call('a2', format('select public.add_reading(%L, %L, 1, null, %L, %L, %L, null, null, null, null, null)', pg_temp.vid(6), pg_temp.id('d3'), 'Canary Ratio', '3', 'zz/mL')), 'ok', '(setup) a typed value');
select is((select printed_sample from public.lab_values where id = pg_temp.vid(6)), 'semen', '(setup) with the sample of its page');
select is(pg_temp.erase(format('public.erase_reading(%L, %L, ''wrong_person'')', pg_temp.vid(6), pg_temp.id('c7'))) || ' ' || pg_temp.kept(6), '1 nothing', 'STORY-125 a typed value is emptied too');
select is((select count(*) from public.change_history where lab_value_id = pg_temp.vid(6) and (before is not null or after is not null)), 0::bigint, 'STORY-125 and its history entry');

-- ---------- a whole report
select pg_temp.full_row(10, 'd4', 'pending'), pg_temp.full_row(11, 'd4', 'confirmed', true), pg_temp.full_row(12, 'd4', 'rejected');
select is(pg_temp.erase(format('public.erase_report_readings(%L, %L, ''data_request'')', pg_temp.id('d4'), (select profile_id from public.documents where id = pg_temp.id('d4'))))::integer >= 3, true, 'STORY-125 (removal of a report)');
select is(pg_temp.kept(n), 'nothing', 'STORY-125 erase_report_readings leaves nothing in value ' || n) from generate_series(10, 12) n;

-- ---------- the purge of a report: what waits or was set aside goes with the row; a checked value stays whole, and can be erased afterwards
select pg_temp.full_row(20, 'd1', 'pending'), pg_temp.full_row(21, 'd1', 'rejected'), pg_temp.full_row(22, 'd1', 'confirmed', true);
update public.documents set deleted_at = now() - interval '31 days', deleted_by = pg_temp.id('a1') where id = pg_temp.id('d1');
select pg_temp.purge_job('d1');
select is((select string_agg(right(id::text, 2) || ':' || (document_id is null), ' ') from public.lab_values where id in (pg_temp.vid(20), pg_temp.vid(21), pg_temp.vid(22))), '22:true', 'STORY-125 the purge deletes waiting and set-aside rows, with everything they say');
select is(pg_temp.erase(format('public.erase_reading(%L, %L, ''data_request'')', pg_temp.vid(22), (select profile_id from public.lab_values where id = pg_temp.vid(22)))) || ' ' || pg_temp.kept(22), '1 nothing', 'STORY-125 a value of a purged report is emptied the same way');

-- ---------- a withdrawn consent: the owner and the one who added the person still see the row until the deletion, for Undo, as they see its value today; nobody else does, and Trends gets no name
select pg_temp.full_row(30, 'd7', 'confirmed', true);
select is(pg_temp.qa(a, format('select count(*) || %L || count(printed_name) from public.lab_values where id = %L', ':', pg_temp.vid(30))) || ' ' || pg_temp.qa(a, format('select count(*) from public.own_test_names(%L)', pg_temp.id('c8'))),
          case when a in ('a1', 'a2') then '1:1 0' else '0:0 0' end, 'STORY-125 consent withdrawn: ' || a || ' sees the new columns exactly where the value is seen, and no name for Trends')
  from unnest(array['a1', 'a2', 'a3', 'a4', 'a5']) a;

-- the deletion of the person takes the rows and the history with it
insert into public.change_history (profile_id, document_id, lab_value_id, action, before, after) values (pg_temp.id('c8'), pg_temp.id('d7'), pg_temp.vid(30), 'add_reading', '{}', '{"own_test_name": "Canary Index"}');
select is(pg_temp.erase(format('public.purge_profile(%L, now() + interval ''8 days'')', pg_temp.id('c8'))), 'true', '(setup) the person is deleted');
select is((select count(*) from public.lab_values where profile_id = pg_temp.id('c8')) + (select count(*) from public.change_history where profile_id = pg_temp.id('c8')), 0::bigint, 'STORY-125 a deleted person leaves no value and no history entry');

select is((select count(*) from public.lab_values v where v.raw_text = '' and v.origin <> 'manual' and (v.own_test_name is not null or v.printed_name is not null or v.printed_heading is not null or v.wait_reason is not null or v.printed_sample is not null)), 0::bigint,
  'STORY-125 no emptied row holds any of the five columns');
select * from finish();
rollback;
