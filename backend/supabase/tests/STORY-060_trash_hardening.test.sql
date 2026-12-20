-- STORY-060 / STORY-061, S4-8 team-lead addition (21 Dec 2026): trash and restore are limited to 30 an hour per account, because each writes an activity entry kept for 12 months.
-- Backend-written, not protected. Uses the shared fixtures. Run with `supabase test db`.
begin;
select plan(9);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- the counter of the owner (a1) is set to 28 of the 30 an hour
insert into public.rate_limit_hits (key_hash, window_start, hits)
values (sha256(convert_to('doc_trash:' || pg_temp.id('a1')::text, 'UTF8')), to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), 28);

select is(pg_temp.try_trash('a1', 'f1'), 'allowed', 'the 29th trash or restore of the hour (a trash) is allowed');
-- try_trash puts the document back with owner SQL, which is not counted (no signed-in caller)
select is(pg_temp.try_trash('a1', 'f1'), 'allowed', 'the 30th is allowed');
select is(pg_temp.as_upd('a1', format('update public.documents set deleted_at = now() where id = %L', pg_temp.id('d3'))), 'P0001', 'the 31st is refused with the fixed code (a P0001 error, no row data)');
select is(pg_temp.is_trashed('d3'), false, 'and the document is not in the trash');
select is((select count(*)::int from public.activity_log where action = 'delete' and document_id = pg_temp.id('d3')), 0, 'and no entry was written');

-- a restore is counted the same way: a1 is at the limit, so a restore of a trashed document is refused too
select pg_temp.owner_trash('d3', now() - interval '1 day', 'a1');
select is(pg_temp.as_upd('a1', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d3'))), 'P0001', 'a restore is refused at the limit as well');

-- another account has its own count; a refused attempt (a viewer) uses nothing
select is(pg_temp.try_trash('a2', 'f2'), 'allowed', 'another account is not affected');
select pg_temp.as_upd('a4', format('update public.documents set deleted_at = now() where id = %L', pg_temp.id('d5')));
select is((select coalesce(max(hits), 0)::int from public.rate_limit_hits where key_hash = sha256(convert_to('doc_trash:' || pg_temp.id('a4')::text, 'UTF8'))), 0, 'a refused attempt by a viewer is not counted');
select is(has_function_privilege('authenticated', 'app.documents_trash_guard()', 'EXECUTE'), false, 'the guard is not callable by clients');

select * from finish();
rollback;
