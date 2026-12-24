-- STORY-112 AC7 (security RQ1): a removal on request can re-date a report that is already in the Trash (docs/ops/REMOVAL.md, blocks A and B). That is not a restore:
-- no `restore` entry in Activity and the values keep source_deleted until the purge. Synthetic data only.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

select pg_temp.mk(1, 'd3');
select pg_temp.owner_trash('d3', now() - interval '2 days');
create function pg_temp.logged(p_action text) returns text language sql as $f$
  select pg_temp.q(format('select count(*) from public.activity_log where document_id = %L and action = %L', pg_temp.id('d3'), p_action)) $f$;
create function pg_temp.gone() returns text language sql as $f$ select source_deleted::text from public.lab_values where id = pg_temp.vid(1) $f$;
select is(pg_temp.gone() || ':' || pg_temp.logged('delete'), 'true:1', '(setup) the report is in the Trash');

set local role service_role;
update public.documents set deleted_at = now() - interval '31 days' where id = pg_temp.id('d3');
reset role;
select ok((select deleted_at <= now() - interval '30 days' from public.documents where id = pg_temp.id('d3')), 'STORY-112 AC7 the report is now due for the purge');
select is(pg_temp.logged('restore'), '0', 'STORY-112 AC7 re-dating a trashed report writes no restore entry');
select is(pg_temp.logged('delete'), '1', 'STORY-112 AC7 and no second delete entry');
select is(pg_temp.gone(), 'true', 'STORY-112 AC7 its value still says the source was deleted');

-- leaving the Trash is still logged and still takes the label off
select pg_temp.owner_untrash('d3');
select is(pg_temp.gone() || ':' || pg_temp.logged('restore'), 'false:1', 'STORY-112 AC7 a restore is still logged once');

select * from finish();
rollback;
