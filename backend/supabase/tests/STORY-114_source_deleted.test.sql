-- STORY-114 AC11; ADR-012 b3298526 section 2: a value in the charts whose report is in Trash or purged can still be corrected, through the function only. Deleting it (STORY-115 AC12) is v1.1.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

select pg_temp.mk(1, 'd3'), pg_temp.mk(2, 'd3', 'auto_accepted'), pg_temp.mk(3, 'd4'), pg_temp.mk(4, 'd4', 'auto_accepted'), pg_temp.mk(6, 'd3', 'pending');
select pg_temp.owner_trash('d3', now());
select pg_temp.owner_trash('d4', now() - interval '31 days');
select is(pg_temp.purge_job('d4'), 'true', 'STORY-114 AC11 (setup) the second report is purged');

select is(pg_temp.correct('a2', v.n, 0, '182', null), 'reason_required', 'STORY-114 AC11 ' || v.label || ': a reason is still required') from (values (1, 'report in Trash'), (3, 'report purged')) v (n, label);
select is(pg_temp.correct('a2', v.n, 0, '182', 'read_wrong'), 'ok', 'STORY-114 AC11 ' || v.label || ': the value can be corrected') from (values (1, 'report in Trash'), (3, 'report purged')) v (n, label);
select is(pg_temp.val(1), 'confirmed|182|182', 'STORY-114 AC11 report in Trash: stored');
select is(pg_temp.val(3), 'confirmed|182|182', 'STORY-114 AC11 report purged: stored');
select is(pg_temp.q(format('select source_deleted from public.lab_values where id = %L', pg_temp.vid(3))), 'true', 'STORY-114 AC11 and it stays "source deleted"');
select is(pg_temp.entries(1) || pg_temp.entries(3), '11', 'STORY-114 AC11 each with its entry');
select isnt(pg_temp.patch('a2', 2, $$value_original = '182', value_normalised = 182, verification_status = 'confirmed'$$), 'ok', 'ADR-012 2 a direct write stays refused when the report is in Trash');
select isnt(pg_temp.patch('a2', 4, $$value_original = '182', value_normalised = 182, verification_status = 'confirmed'$$), 'ok', 'ADR-012 2 and when it is purged');
select is(pg_temp.val(2) || ' ' || pg_temp.val(4), 'auto_accepted|1820|1820 auto_accepted|1820|1820', 'ADR-012 2 and nothing changed');
select isnt(pg_temp.correct('a1', 6, 0, '182', 'read_wrong'), 'ok', 'ADR-012 2 a pending value stays tied to its report');
select is(pg_temp.correct('a3', 3, 1, '190', 'read_wrong'), 'not_allowed', 'STORY-114 AC8 a member still cannot correct another person''s value');

select * from finish();
rollback;
