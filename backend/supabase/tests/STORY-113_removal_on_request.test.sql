-- STORY-113, security CH1 and CH2: a removal on request (docs/ops/REMOVAL.md) with the server role's rights. One call empties the value, or every value of a report,
-- and erases every history entry of it, also after the report was purged. Only the server role may call either. Synthetic data only.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

-- d3 and d4 are documents of profile c7, d1 of another person
select pg_temp.mk(1, 'd3'), pg_temp.mk(2, 'd3'), pg_temp.mk(3, 'd3'), pg_temp.mk(4, 'd4'), pg_temp.mk(5, 'd4'), pg_temp.mk(7, 'd1');

-- the server role runs the call: 'ok:<count>' or the refusal
create function pg_temp.srv(q text) returns text language plpgsql as $f$
declare r text; m text;
begin set local role service_role; execute q into r; reset role; return 'ok:' || r;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.one(n int, p_value uuid default null, p_profile uuid default pg_temp.id('c7'), p_code text default 'data_request') returns text language sql as $f$
  select pg_temp.srv(format('select public.erase_reading(%L, %L, %L)', coalesce(p_value, pg_temp.vid(n)), p_profile, p_code)) $f$;
create function pg_temp.report(p_doc text, p_profile text default 'c7', p_code text default 'wrong_person') returns text language sql as $f$
  select pg_temp.srv(format('select public.erase_report_readings(%L, %L, %L)', pg_temp.id(p_doc), pg_temp.id(p_profile), p_code)) $f$;
-- entries of one value or report that still hold something
create function pg_temp.held(p_where text) returns text language sql as $f$
  select pg_temp.q('select count(*) from public.change_history where (before is not null or after is not null or reason is not null or reason_code is not null) and ' || p_where) $f$;
create function pg_temp.of(n int) returns text language sql as $f$ select format('lab_value_id = %L', pg_temp.vid(n)) $f$;
create function pg_temp.content(n int) returns text language sql as $f$
  select verification_status || ':' || concat(value_original, unit_original, value_normalised, unit_normalised, marker_code, flag, raw_text, taken_on) from public.lab_values where id = pg_temp.vid(n) $f$;

-- two corrections of value 1, one of each of the others
select is(pg_temp.correct('a2', 1, 0, '182', 'other', 'CanaryReason one'), 'ok', '(setup)');
select is(pg_temp.correct('a2', 1, 1, '128', 'other', 'CanaryReason two'), 'ok', '(setup)');
select is(pg_temp.correct('a2', n, 0, '182', 'other', 'CanaryReason'), 'ok', '(setup) ' || n) from unnest(array[2, 3, 4, 5]) n;
select is(pg_temp.correct('a3', 7, 0, '182', 'other', 'CanaryReason'), 'ok', '(setup) another person');

-- ---------- who may call them
select is(has_function_privilege(r, f, 'execute'), r = 'service_role', 'STORY-113 CH1 ' || r || ' and ' || f)
  from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['public.erase_reading(uuid,uuid,text)', 'public.erase_report_readings(uuid,uuid,text)']) f;
select is(has_function_privilege('service_role', 'app.erase_values(uuid[],uuid,uuid,text)', 'execute'), false, 'STORY-113 CH1 the shared part is not callable');

-- ---------- ids that do not belong together change nothing
select is(pg_temp.one(1, p_profile => pg_temp.id('c3')), 'not_found', 'STORY-113 CH1 a value of another person');
select is(pg_temp.one(1, p_value => gen_random_uuid()), 'not_found', 'STORY-113 CH1 a value that does not exist');
select is(pg_temp.report('d3', 'c3'), 'not_found', 'STORY-113 CH1 a report of another person');
select is(pg_temp.one(1, p_code => 'CanaryCode'), 'bad_request', 'STORY-113 CH1 an unknown code is not quoted');
select is(pg_temp.one(1, p_code => null), 'bad_request', 'STORY-113 CH1 no code');
select is(pg_temp.report('d3', 'c7', null), 'bad_request', 'STORY-113 CH1 no code for a report');
select is(pg_temp.val(1) || ' ' || pg_temp.held(pg_temp.of(1)), 'confirmed|128|128 2', 'STORY-113 CH1 and nothing changed');

-- ---------- one value
select is(pg_temp.one(1), 'ok:1', 'STORY-113 CH1 erase_reading with the server role');
select is(pg_temp.content(1), 'rejected:', 'STORY-113 CH1 the value is out of the charts and holds nothing');
select is(pg_temp.held(pg_temp.of(1)), '0', 'STORY-113 CH2 no entry of it holds a value or a reason');
select is(pg_temp.q('select count(*) || '' '' || count(*) filter (where erased_code = ''data_request'') from public.change_history where ' || pg_temp.of(1)), '2 2', 'STORY-113 CH2 both entries stay, marked erased');
select is(pg_temp.val(2) || ' ' || pg_temp.held(pg_temp.of(2)), 'confirmed|182|182 1', 'STORY-113 CH1 the other values of the report are untouched');
select is(pg_temp.one(1), 'ok:1', 'STORY-113 CH1 run again, it does the same');

-- ---------- a whole report
select is(pg_temp.report('d4'), 'ok:3', 'STORY-113 CH1 erase_report_readings returns the number of values');
select is(pg_temp.content(4) || pg_temp.content(5), 'rejected:rejected:', 'STORY-113 CH1 every value of the report is empty');
select is(pg_temp.held(format('document_id = %L', pg_temp.id('d4'))), '0', 'STORY-113 CH2 no entry of the report holds anything');
select is(pg_temp.held(pg_temp.of(3)) || ' ' || pg_temp.held(pg_temp.of(7)), '1 1', 'STORY-113 CH1 other reports keep theirs');

-- ---------- a report already purged: value 2 was rejected and its row went with the report, value 3 stays in the charts
update public.lab_values set verification_status = 'rejected' where id = pg_temp.vid(2);
update public.documents set deleted_at = now() - interval '31 days' where id = pg_temp.id('d3');
select is(pg_temp.purge_job('d3'), 'true', '(setup) the report is purged');
select is(pg_temp.q(format('select count(*) from public.lab_values where id = %L', pg_temp.vid(2))) || ' ' || pg_temp.held(pg_temp.of(2)), '0 1', 'STORY-113 CH2 (setup) the row is gone, the entry still holds the content');
select is(pg_temp.q(format('select source_deleted::text || (document_id is null)::text from public.lab_values where id = %L', pg_temp.vid(3))), 'truetrue', '(setup) value 3 is kept without its report');
select is(pg_temp.one(2), 'ok:0', 'STORY-113 CH2 erase_reading still works, and says no row was emptied');
select is(pg_temp.held(pg_temp.of(2)), '0', 'STORY-113 CH2 and the entry holds nothing');
select is(pg_temp.report('d3'), 'ok:1', 'STORY-113 CH2 the history still names the values that were changed');
select is(pg_temp.content(3) || ' ' || pg_temp.held(format('document_id = %L', pg_temp.id('d3'))), 'rejected: 0', 'STORY-113 CH2 and nothing of them is left');
select is(pg_temp.held(pg_temp.of(7)), '1', 'STORY-113 CH1 another person keeps theirs');

select * from finish();
rollback;
