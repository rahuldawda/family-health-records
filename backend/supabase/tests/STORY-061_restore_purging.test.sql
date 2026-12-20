-- STORY-061 and STORY-082 (security review of #44, L1 follow-up): a document the purge has claimed (status 'purging') cannot be restored by anyone. The restore guard refuses it with 42501 for every role, the
-- owner included, whether or not the 30 days are counted again; the row stays in the trash and stays `purging`; and a document that is `ready` and in the trash is restorable as before (control).
-- Contract: docs/testing/s4/S4-8.md "the claim". The restore is the UPDATE of STORY-061: `update public.documents set deleted_at = null where id = ...` as the signed-in account.
begin;
select plan(13);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- every document into the trash 2 days ago (so the 30-day rule is not what refuses), uploaded by: d1 M, d2 C, d3 C, d4 O, d5 C, d6 O2 (other family), f1 O, f2 C
update public.documents set deleted_at = now() - interval '2 days', deleted_by = pg_temp.id('a1');
create function pg_temp.mark_purging(p_doc text) returns void language plpgsql as $f$
begin perform set_config('request.jwt.claims', '', true); update public.documents set status = 'purging' where id = pg_temp.id(p_doc); end $f$;
create function pg_temp.status_of(p_doc text) returns text language sql as $f$ select status from public.documents where id = pg_temp.id(p_doc) $f$;
select pg_temp.mark_purging('d1'); select pg_temp.mark_purging('d2'); select pg_temp.mark_purging('d4');

-- ---------- a claimed row cannot be restored, by anyone who could restore it before
select is(pg_temp.as_upd('a1', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d4'))), '42501', 'STORY-061 the owner cannot restore a purging document of their own (42501)');
select is(pg_temp.as_upd('a1', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d1'))), '42501', 'STORY-061 the owner cannot restore a purging document of the member (42501)');
select is(pg_temp.as_upd('a2', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d2'))), '42501', 'STORY-061 the caregiver cannot restore their own purging upload (42501)');
select is(pg_temp.as_upd('a3', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d1'))), '42501', 'STORY-061 the member cannot restore their own purging upload (42501)');
select pg_temp.mark_purging('d6');
select is(pg_temp.as_upd('a5', format('update public.documents set deleted_at = null where id = %L', pg_temp.id('d6'))), '42501', 'STORY-061 the owner of the other family cannot restore their purging document (42501)');
select is(pg_temp.try_restore('a4', 'd4'), 'denied', 'STORY-061 the viewer is refused as before');
select is(pg_temp.try_restore('a1', 'd4') || pg_temp.try_restore('a2', 'd2') || pg_temp.try_restore('a3', 'd1'), 'denied' || 'denied' || 'denied', 'STORY-061 every attempt reports "denied": the document is still in the trash');
select is(pg_temp.status_of('d4') || ',' || pg_temp.status_of('d2') || ',' || pg_temp.status_of('d1') || ',' || pg_temp.status_of('d6'), 'purging,purging,purging,purging', 'STORY-082 the refused attempts left every row purging');
select is((select count(*)::int from public.documents where id in (pg_temp.id('d1'), pg_temp.id('d2'), pg_temp.id('d4'), pg_temp.id('d6')) and deleted_at is not null), 4, 'STORY-061 and in the trash');
select is((select count(*)::int from public.activity_log where action = 'restore'), 0, 'STORY-061 a refused restore writes no "restore" entry');

-- ---------- control: a ready document in the trash is restorable as before
select is(pg_temp.try_restore('a1', 'd3'), 'allowed', 'STORY-061 the owner restores a ready document in the trash (control)');
select is(pg_temp.try_restore('a2', 'f2'), 'allowed', 'STORY-061 the caregiver restores a ready own upload (control)');
select is(pg_temp.status_of('d3'), 'ready', 'STORY-061 a restored document is ready, with no deleted_at');
select * from finish();
rollback;
