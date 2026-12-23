-- v1.1 (OD-039): STORY-113 R3, R6, AC3 (direct rejection and direct Trash), AC10, AC12 for a report's entry, and security H1 for deletions. Cut unchanged in meaning from
-- STORY-113_change_history.test.sql at qa/corrections-tests@7da4b06d; only the set-up is its own.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql
\ir fixtures/corrections_v11.psql

select pg_temp.mk(3, 'd3', 'auto_accepted'), pg_temp.mk(6, 'd3', 'auto_accepted'), pg_temp.mk(7, 'd1'), pg_temp.mk(8, 'd1'), pg_temp.mk(11, 'd1', 'auto_accepted');
update public.documents set doc_type = 'lab_report', doc_date = '2026-01-15' where id = pg_temp.id('d3');
delete from public.activity_log;

-- ---------- H1 (security): a reason given for a deletion reaches nothing else in the same request
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.delete_reading(%L::uuid, 0, 'twice', null);
    update public.lab_values set verification_status = 'rejected' where id = %L$$, pg_temp.vid(7), pg_temp.vid(11)))), 'H1 the same after a deletion with a reason');
select is(pg_temp.val(11) || ' ' || pg_temp.entries(11), 'auto_accepted|1820|1820 0', 'H1 and the second value is unchanged');
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.delete_report(%L::uuid, 'twice', null);
    update public.documents set deleted_at = now() where id = %L$$, pg_temp.id('d5'), pg_temp.id('d2')))), 'H1 the reason of one report does not trash a second one');
select ok(pg_temp.refused_no_reason(pg_temp.call('a2', format($$select public.delete_report(%L::uuid, 'twice', null);
    update public.lab_values set value_original = '999', value_normalised = 999, verification_status = 'confirmed' where id = %L$$, pg_temp.id('d5'), pg_temp.vid(8)))), 'H1 nor does a report''s reason change a value');

-- ---------- AC3: no way around it
select ok(pg_temp.refused_no_reason(pg_temp.patch('a1', 6, $$verification_status = 'rejected'$$)), 'STORY-113 AC3 a direct rejection of a value in the charts is refused');
select ok(pg_temp.refused_no_reason(pg_temp.patch_trash('a1', 'd2')), 'STORY-113 AC3 a direct move to Trash is refused');
select is(pg_temp.q(format('select (deleted_at is null) from public.documents where id = %L', pg_temp.id('d2'))), 'true', 'STORY-113 AC3 and the report is not in Trash');

-- ---------- R3, R6: a report
select is(pg_temp.delrep('a2', 'd3', null), 'reason_required', 'STORY-113 R3 moving a report to Trash needs a reason');
select is(pg_temp.delrep('a2', 'd3', 'read_wrong'), 'invalid_reason', 'STORY-113 R3 a value code is not a report code');
select is(pg_temp.delrep('a2', 'd3', 'other', 'ab'), 'invalid_reason', 'STORY-113 R3 too short');
select is(pg_temp.delrep('a2', 'd3', 'other', 'CanaryReason two'), 'ok', 'STORY-113 R3 with a reason it moves');
select is(pg_temp.q(format('select (deleted_at is not null and deleted_by = %L) from public.documents where id = %L', pg_temp.id('a2'), pg_temp.id('d3'))), 'true', 'STORY-113 R3 the report is in Trash, by the caller');
select is(pg_temp.doc_entries('d3', 'delete_report'), '1', 'STORY-113 AC1 one entry for the report');
select is(pg_temp.q($$select count(*) from public.change_history where action = 'correct_reading' and reason_code is null and actor_account_id is null$$), '0', 'STORY-113 AC13 the "source deleted" mark writes no entry');
select is(pg_temp.q(format($$select reason from public.change_history where document_id = %L and action = 'delete_report'$$, pg_temp.id('d3'))), 'CanaryReason two', 'STORY-113 AC1 with the typed words');
select is(pg_temp.call('a1', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d3'))), 'ok', 'STORY-113 R6 restoring asks no reason');
select is(pg_temp.doc_entries('d3', 'restore_report'), '1', 'STORY-113 R6 and is recorded');

-- ---------- AC10: the reason is nowhere else
select is(pg_temp.q($$select count(*) from public.activity_log a where to_jsonb(a)::text ~* 'CanaryReason|1820'$$), '0', 'STORY-113 AC10 nothing of the reason or the value in Activity');

-- ---------- AC12: the report's own entry outlives it
select is(pg_temp.delrep('a1', 'd3', 'mistake'), 'ok', 'STORY-113 AC12 (setup) the report goes to Trash');
update public.documents set deleted_at = now() - interval '31 days' where id = pg_temp.id('d3');
create temp table n_before as select pg_temp.q('select count(*) from public.change_history') as n;
select is(pg_temp.purge_job('d3'), 'true', 'STORY-113 AC12 (setup) purged');
select is(pg_temp.q('select count(*) from public.change_history'), (select n from n_before), 'STORY-113 AC12, AC13 the purge removes no entry and writes none');
select matches(pg_temp.q(format($$select before::text from public.change_history where document_id = %L and action = 'delete_report' limit 1$$, pg_temp.id('d3'))), 'lab_report', 'STORY-113 AC12 the entry still holds the type');
select matches(pg_temp.q(format($$select before::text from public.change_history where document_id = %L and action = 'delete_report' limit 1$$, pg_temp.id('d3'))), '2026-01-15', 'STORY-113 AC12 and the date');

select * from finish();
rollback;
