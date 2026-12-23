-- v1.1 (OD-039): STORY-115 AC12, a "source deleted" value can be deleted (report in Trash or purged).
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql
\ir fixtures/corrections_v11.psql

select pg_temp.mk(2, 'd3', 'auto_accepted'), pg_temp.mk(5, 'd4');
select pg_temp.owner_trash('d3', now());
select pg_temp.owner_trash('d4', now() - interval '31 days');
select is(pg_temp.purge_job('d4'), 'true', 'STORY-115 AC12 (setup) the second report is purged');
select is(pg_temp.del('a1', 2, 0, 'twice'), 'ok', 'STORY-115 AC12 a "source deleted" value can be deleted (report in Trash)');
select is(pg_temp.del('a1', 5, 0, 'twice'), 'ok', 'STORY-115 AC12 and when the report is purged');
select is(pg_temp.val(2) || ' ' || pg_temp.val(5), 'rejected|1820|1820 rejected|1820|1820', 'STORY-115 AC12 both are deleted');

select * from finish();
rollback;
