-- STORY-113, ADR-012: the security conditions on the reason rule that the acceptance files do not cover. The service role writes no reason-protected column and no history;
-- a bulk change and an upsert need a reason like a single one; the reason of one change does not outlive it; no refusal quotes a value or a reason. Synthetic data only.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

select pg_temp.mk(1, 'd3'), pg_temp.mk(2, 'd3'), pg_temp.mk(3, 'd3');

-- ---------- condition 1: the service role
select is(has_column_privilege('service_role', 'public.lab_values', c, 'UPDATE'), false, 'STORY-113 the service role cannot write lab_values.' || c)
  from unnest(array['value_original', 'unit_original', 'value_normalised', 'unit_normalised', 'marker_code', 'flag', 'verification_status', 'version']) c;
select is(has_column_privilege('service_role', 'public.documents', c, 'UPDATE'), false, 'STORY-113 the service role cannot write documents.' || c)
  from unnest(array['doc_type', 'doc_date', 'lab_or_hospital', 'doctor', 'details_checked_at']) c;
select ok(has_column_privilege('service_role', 'public.lab_values', 'source_deleted', 'UPDATE') and has_column_privilege('service_role', 'public.documents', 'deleted_at', 'UPDATE')
          and has_column_privilege('service_role', 'public.documents', 'status', 'UPDATE'), 'STORY-113 and keeps the columns the server does write');
select is(has_table_privilege('service_role', 'public.change_history', p), false, 'STORY-113 the service role cannot ' || p || ' the history')
  from unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p;

-- ---------- a bulk change, an upsert
select is(pg_temp.call('a2', format($$update public.lab_values set value_original = '999', value_normalised = 999, verification_status = 'confirmed' where id in (%L, %L, %L)$$,
  pg_temp.vid(1), pg_temp.vid(2), pg_temp.vid(3))), 'reason_required', 'STORY-113 one request that changes several values in the charts is refused');
select isnt(pg_temp.call('a2', format($$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text)
    select id, document_id, profile_id, page_no, raw_text from public.lab_values where id = %L
    on conflict (id) do update set value_original = '999', value_normalised = 999$$, pg_temp.vid(1))), 'ok', 'STORY-113 an upsert does not change a value in the charts');
select is(pg_temp.val(1) || ' ' || pg_temp.val(2) || ' ' || pg_temp.val(3), 'confirmed|1820|1820 confirmed|1820|1820 confirmed|1820|1820', 'STORY-113 and nothing changed');
select is(pg_temp.entries(1), '0', 'STORY-113 and nothing was recorded');

-- ---------- condition 2: a value in the charts is not taken out by a direct write
select pg_temp.mk(4, 'd3', 'auto_accepted'), pg_temp.mk(5, 'd3', 'pending');
select is(pg_temp.patch(a, n, $$verification_status = 'rejected'$$), w, 'STORY-113 ' || a || ' cannot reject chart value ' || n)
  from (values ('a1', 3, 'invalid_transition'), ('a2', 3, 'invalid_transition'), ('a1', 4, 'reason_required'), ('a2', 4, 'reason_required')) as c(a, n, w);
select is(pg_temp.call('a2', format($$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text)
    select id, document_id, profile_id, page_no, raw_text from public.lab_values where id = %L
    on conflict (id) do update set verification_status = 'rejected'$$, pg_temp.vid(4))) <> 'ok', true, 'STORY-113 nor by an upsert');
set local role service_role;
select throws_ok(format($$update public.lab_values set verification_status = 'rejected' where id = %L$$, pg_temp.vid(4)), '42501', null, 'STORY-113 nor as the service role');
reset role;
select is(pg_temp.val(3) || ' ' || pg_temp.val(4), 'confirmed|1820|1820 auto_accepted|1820|1820', 'STORY-113 both stay in the charts');
select is(pg_temp.entries(3) || pg_temp.entries(4), '00', 'STORY-113 and nothing was recorded');
select is(pg_temp.patch('a2', 5, $$verification_status = 'rejected'$$), 'ok', 'STORY-113 a waiting value is still set aside with no reason');
select is(pg_temp.entries(5), '1', 'STORY-113 and that is recorded');

-- ---------- the reason of one change ends with it, also inside one transaction
select is(pg_temp.correct('a2', 1, 0, '182', 'read_wrong'), 'ok', 'STORY-113 (setup) a correction');
select is(coalesce(current_setting('app.change_reason', true), ''), '', 'STORY-113 no reason is left behind');
select set_config('app.change_reason', jsonb_build_object('table', 'lab_values', 'row', pg_temp.vid(2), 'action', 'correct_reading', 'code', 'read_wrong')::text, true);
select is(pg_temp.patch('a2', 3, $$value_original = '999', value_normalised = 999$$), 'reason_required', 'STORY-113 a reason bound to another row does not count');
select set_config('app.change_reason', jsonb_build_object('table', 'documents', 'row', pg_temp.vid(3), 'action', 'edit_report')::text, true);
select is(pg_temp.patch('a2', 3, $$value_original = '999', value_normalised = 999$$), 'reason_required', 'STORY-113 nor one for another table and action');
select set_config('app.change_reason', '', true);

-- ---------- no refusal quotes what was sent
select is(pg_temp.correct('a2', 2, 0, '182', 'CanaryCode'), 'invalid_reason', 'STORY-113 an unknown code is not quoted');
select is(pg_temp.correct('a2', 2, 0, '182', 'other', E'CanaryReason\u0007'), 'invalid_reason', 'STORY-113 a refused text is not quoted');
select is(pg_temp.call('a2', format($$select public.correct_reading(%L::uuid, 0, repeat('CanaryValue', 20), 'mg/dL', 182, 'mg/dL', 'CHOL', 'read_wrong')$$, pg_temp.vid(2))),
  'invalid_value', 'STORY-113 a refused value is not quoted');
select is(pg_temp.call('a2', format($$select public.correct_reading(%L::uuid, 0, %L, 'mg/dL', 182, 'mg/dL', 'CHOL', 'read_wrong')$$, pg_temp.vid(2), chr(160) || '182' || chr(160))),
  'ok', 'STORY-113 a printed number between no-break spaces is saved, with no cast error that would quote it');

select * from finish();
rollback;
